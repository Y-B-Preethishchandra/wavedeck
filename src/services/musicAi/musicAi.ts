import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { loadWebAudio } from '../storage/webAudioLibrary';
import { readBlobAsArrayBuffer } from '../../utils/platformCompat';
import { analyzeAudio } from './musicAiInference';
import {
  clearTrackAiAnalysisFields,
  createGeneratedPlaylists,
  createGeneratedPlaylistsAsync,
} from './musicAiRecommendations';
import { yieldToUiTurn } from '../iptvAi/iptvAiBatchRunner';
import {
  MUSIC_AI_ANALYSIS_VERSION,
  type MusicAiProfile,
  type MusicAiTag,
} from '../../types/musicAi';

export const MUSIC_LIBRARY_KEY = 'soundroom.library.v1';
export const MUSIC_PLAYLISTS_KEY = 'soundroom.playlists.v1';
export const MUSIC_AI_ENABLED_KEY = 'soundroom.ai-enabled.v1';
export const MUSIC_AI_AUTO_EQ_KEY = 'soundroom.ai-auto-eq.v1';

export type MusicAiTrack = {
  id: string;
  uri: string;
  unavailable?: boolean;
  bpm?: number;
  favorite?: boolean;
  rememberPosition?: boolean;
  playCount?: number;
  completedCount?: number;
  skippedCount?: number;
  listeningSeconds?: number;
  lastPlayedAt?: number;
  genre?: string;
  artist?: string;
  aiTags?: MusicAiTag[];
  aiProfile?: MusicAiProfile;
  aiAnalyzedAt?: number;
  aiAnalysisVersion?: number;
  aiError?: string;
};

export type MusicAiPlaylist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
  generatedByAi?: boolean;
};

export type MusicAiProcessingResult = {
  tracks: MusicAiTrack[];
  playlists: MusicAiPlaylist[];
  processedCount: number;
  failedCount: number;
};

let processingPromise: Promise<MusicAiProcessingResult> | null = null;
let activeRunController: AbortController | null = null;
let activeQueueGeneration = 0;
let musicStorageQueue: Promise<void> = Promise.resolve();

export { clearTrackAiAnalysisFields };

/**
 * Immediately aborts any in-flight AI analysis batch and invalidates pending
 * storage writes so a subsequent reanalyze starts cleanly from an empty queue.
 */
export function cancelPendingMusicAiProcessing(): void {
  activeQueueGeneration += 1;
  activeRunController?.abort();
  activeRunController = null;
  processingPromise = null;
}

export function withMusicStorageLock<T>(operation: () => Promise<T>): Promise<T> {
  const pendingOperation = musicStorageQueue
    .catch(() => undefined)
    .then(operation);
  musicStorageQueue = pendingOperation.then(
    () => undefined,
    () => undefined,
  );
  return pendingOperation;
}

function isMusicAiTrack(value: unknown): value is MusicAiTrack {
  if (typeof value !== 'object' || value === null) return false;
  const track = value as Partial<MusicAiTrack>;
  return typeof track.id === 'string' && typeof track.uri === 'string';
}

function isMusicAiPlaylist(value: unknown): value is MusicAiPlaylist {
  if (typeof value !== 'object' || value === null) return false;
  const playlist = value as Partial<MusicAiPlaylist>;
  return (
    typeof playlist.id === 'string' &&
    typeof playlist.name === 'string' &&
    Array.isArray(playlist.trackIds) &&
    playlist.trackIds.every((id) => typeof id === 'string') &&
    typeof playlist.createdAt === 'number' &&
    typeof playlist.updatedAt === 'number'
  );
}

export { createGeneratedPlaylists };

export async function rebuildGeneratedMusicPlaylists(
  signal?: AbortSignal,
): Promise<MusicAiPlaylist[]> {
  if (signal?.aborted) return [];
  return withMusicStorageLock(async () => {
    const [latestLibrary, latestSavedPlaylists] = await Promise.all([
      AsyncStorage.getItem(MUSIC_LIBRARY_KEY),
      AsyncStorage.getItem(MUSIC_PLAYLISTS_KEY),
    ]);
    const parsedLibrary: unknown = latestLibrary ? JSON.parse(latestLibrary) : [];
    const parsedPlaylists: unknown = latestSavedPlaylists
      ? JSON.parse(latestSavedPlaylists)
      : [];
    if (!Array.isArray(parsedLibrary) || !parsedLibrary.every(isMusicAiTrack)) {
      throw new Error('The saved music library changed to an unreadable format.');
    }
    if (!Array.isArray(parsedPlaylists) || !parsedPlaylists.every(isMusicAiPlaylist)) {
      throw new Error('The saved playlists changed to an unreadable format.');
    }
    const generated = await createGeneratedPlaylistsAsync(parsedLibrary, parsedPlaylists, {
      signal,
    });
    if (generated.aborted) return parsedPlaylists;
    const playlists = generated.playlists as MusicAiPlaylist[];
    await AsyncStorage.setItem(MUSIC_PLAYLISTS_KEY, JSON.stringify(playlists));
    return playlists;
  });
}

export type ProcessPendingMusicAiOptions = {
  waitForCurrent?: boolean;
  signal?: AbortSignal;
  cooldownMs?: number;
  skipPlaylistRebuild?: boolean;
};

export async function processPendingMusicAiTracks(
  maximumTracks = 1,
  options?: ProcessPendingMusicAiOptions,
): Promise<MusicAiProcessingResult> {
  if (options?.signal?.aborted) {
    return { tracks: [], playlists: [], processedCount: 0, failedCount: 0 };
  }
  if (processingPromise) {
    if (!options?.waitForCurrent) return processingPromise;
    while (processingPromise) {
      await processingPromise.catch(() => undefined);
      if (options?.signal?.aborted) {
        return { tracks: [], playlists: [], processedCount: 0, failedCount: 0 };
      }
    }
  }
  const runGeneration = activeQueueGeneration;
  const internalController = new AbortController();
  const externalSignal = options?.signal;
  const forwardAbort = () => internalController.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      internalController.abort();
      return { tracks: [], playlists: [], processedCount: 0, failedCount: 0 };
    }
    externalSignal.addEventListener('abort', forwardAbort, { once: true });
  }
  activeRunController = internalController;

  const currentRun = processPendingMusicAiTracksInternal(maximumTracks, {
    ...options,
    signal: internalController.signal,
    runGeneration,
  }).finally(() => {
    externalSignal?.removeEventListener('abort', forwardAbort);
    if (activeRunController === internalController) {
      activeRunController = null;
    }
    if (processingPromise === currentRun) {
      processingPromise = null;
    }
  });
  processingPromise = currentRun;
  return currentRun;
}

async function waitAnalysisCooldown(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    await yieldToUiTurn(true);
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timerId !== undefined) clearTimeout(timerId);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    timerId = setTimeout(finish, ms);
    if (signal) {
      if (signal.aborted) {
        finish();
        return;
      }
      signal.addEventListener('abort', finish, { once: true });
    }
  });
}

async function processPendingMusicAiTracksInternal(
  maximumTracks: number,
  options?: ProcessPendingMusicAiOptions & { runGeneration?: number },
): Promise<MusicAiProcessingResult> {
  const signal = options?.signal;
  const runGeneration = options?.runGeneration ?? activeQueueGeneration;
  const isCanceled = () =>
    Boolean(signal?.aborted) || runGeneration !== activeQueueGeneration;
  const cooldownMs = Math.max(0, options?.cooldownMs ?? (maximumTracks > 1 ? 35 : 0));
  if (isCanceled() || (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY)) !== 'true') {
    return { tracks: [], playlists: [], processedCount: 0, failedCount: 0 };
  }

  const savedLibrary = await AsyncStorage.getItem(MUSIC_LIBRARY_KEY);
  const parsedLibrary: unknown = savedLibrary ? JSON.parse(savedLibrary) : [];
  if (!Array.isArray(parsedLibrary) || !parsedLibrary.every(isMusicAiTrack)) {
    throw new Error('The saved music library could not be read for AI analysis.');
  }

  const savedPlaylists = await AsyncStorage.getItem(MUSIC_PLAYLISTS_KEY);
  const parsedPlaylists: unknown = savedPlaylists ? JSON.parse(savedPlaylists) : [];
  if (!Array.isArray(parsedPlaylists) || !parsedPlaylists.every(isMusicAiPlaylist)) {
    throw new Error('The saved playlists could not be read for AI recommendations.');
  }

  const tracks = [...parsedLibrary];
  let processedCount = 0;
  let failedCount = 0;
  for (let index = 0; index < tracks.length && processedCount < maximumTracks; index += 1) {
    if (isCanceled()) break;
    const track = tracks[index];
    if (
      !track ||
      track.unavailable === true ||
      (track.aiAnalysisVersion === MUSIC_AI_ANALYSIS_VERSION &&
        track.aiAnalyzedAt !== undefined) ||
      track.aiError
    ) {
      continue;
    }
    if (processedCount > 0 && maximumTracks > 1) {
      await waitAnalysisCooldown(cooldownMs, signal);
      if (isCanceled()) break;
    }
    if (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY) !== 'true') break;

    try {
      let input: string | ArrayBuffer = track.uri;
      if (Platform.OS === 'web') {
        const audio = await loadWebAudio(track.id);
        if (!audio) throw new Error('The saved browser audio file is unavailable.');
        input = await readBlobAsArrayBuffer(audio);
      }
      if (isCanceled()) break;
      const analysis = await analyzeAudio(input);
      if (isCanceled()) break;
      track.aiTags = analysis.tags;
      track.aiProfile = analysis.profile;
      if (track.bpm === undefined && analysis.profile.detectedBpm !== undefined) {
        track.bpm = analysis.profile.detectedBpm;
      }
      if (track.rememberPosition === undefined && analysis.profile.isSpokenWord === true) {
        track.rememberPosition = true;
      }
      delete track.aiError;
    } catch (error) {
      if (isCanceled()) break;
      track.aiTags = [];
      delete track.aiProfile;
      track.aiError = error instanceof Error ? error.message : String(error);
      failedCount += 1;
    }
    if (isCanceled() || (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY)) !== 'true') break;
    track.aiAnalysisVersion = MUSIC_AI_ANALYSIS_VERSION;
    track.aiAnalyzedAt = Date.now();
    processedCount += 1;
  }

  if (isCanceled() || processedCount === 0) {
    return {
      tracks: parsedLibrary,
      playlists: parsedPlaylists,
      processedCount: isCanceled() ? 0 : processedCount,
      failedCount: isCanceled() ? 0 : failedCount,
    };
  }

  return withMusicStorageLock(async () => {
    if (isCanceled()) {
      return {
        tracks: parsedLibrary,
        playlists: parsedPlaylists,
        processedCount: 0,
        failedCount: 0,
      };
    }
    const latestLibrary = await AsyncStorage.getItem(MUSIC_LIBRARY_KEY);
    const latestParsedLibrary: unknown = latestLibrary ? JSON.parse(latestLibrary) : [];
    if (!Array.isArray(latestParsedLibrary) || !latestParsedLibrary.every(isMusicAiTrack)) {
      throw new Error('The saved music library changed to an unreadable format.');
    }
    const analyzedById = new Map(tracks.map((track) => [track.id, track]));
    const mergedTracks = latestParsedLibrary.map((track) => {
      const analyzedTrack = analyzedById.get(track.id);
      if (!analyzedTrack || analyzedTrack.aiAnalyzedAt === undefined) return track;
      const mergedTrack: MusicAiTrack = {
        ...track,
        aiTags: analyzedTrack.aiTags ?? [],
        ...(analyzedTrack.aiProfile ? { aiProfile: analyzedTrack.aiProfile } : {}),
        ...(track.bpm === undefined && analyzedTrack.bpm !== undefined
          ? { bpm: analyzedTrack.bpm }
          : {}),
        ...(track.rememberPosition === undefined && analyzedTrack.rememberPosition !== undefined
          ? { rememberPosition: analyzedTrack.rememberPosition }
          : {}),
        aiAnalyzedAt: analyzedTrack.aiAnalyzedAt,
        aiAnalysisVersion: analyzedTrack.aiAnalysisVersion,
      };
      if (analyzedTrack.aiError) {
        mergedTrack.aiError = analyzedTrack.aiError;
      } else {
        delete mergedTrack.aiError;
      }
      return mergedTrack;
    });

    const latestSavedPlaylists = await AsyncStorage.getItem(MUSIC_PLAYLISTS_KEY);
    const latestParsedPlaylists: unknown = latestSavedPlaylists
      ? JSON.parse(latestSavedPlaylists)
      : [];
    if (
      !Array.isArray(latestParsedPlaylists) ||
      !latestParsedPlaylists.every(isMusicAiPlaylist)
    ) {
      throw new Error('The saved playlists changed to an unreadable format.');
    }
    let playlists: MusicAiPlaylist[] = latestParsedPlaylists;
    if (!options?.skipPlaylistRebuild) {
      const generated = await createGeneratedPlaylistsAsync(
        mergedTracks,
        latestParsedPlaylists,
        { signal },
      );
      if (!generated.aborted) {
        playlists = generated.playlists as MusicAiPlaylist[];
        await AsyncStorage.setItem(MUSIC_PLAYLISTS_KEY, JSON.stringify(playlists));
      }
    }
    await AsyncStorage.setItem(MUSIC_LIBRARY_KEY, JSON.stringify(mergedTracks));
    return { tracks: mergedTracks, playlists, processedCount, failedCount };
  });
}
