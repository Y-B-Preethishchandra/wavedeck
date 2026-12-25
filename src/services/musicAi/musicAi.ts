import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { loadWebAudio } from '../storage/webAudioLibrary';
import { readBlobAsArrayBuffer } from '../../utils/platformCompat';
import { analyzeAudio } from './musicAiInference';
import { createGeneratedPlaylists } from './musicAiRecommendations';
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
let musicStorageQueue: Promise<void> = Promise.resolve();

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

export async function processPendingMusicAiTracks(
  maximumTracks = 1,
  options?: { waitForCurrent?: boolean },
): Promise<MusicAiProcessingResult> {
  if (processingPromise) {
    if (!options?.waitForCurrent) return processingPromise;
    while (processingPromise) {
      await processingPromise.catch(() => undefined);
    }
  }
  const currentRun = processPendingMusicAiTracksInternal(maximumTracks).finally(() => {
    if (processingPromise === currentRun) {
      processingPromise = null;
    }
  });
  processingPromise = currentRun;
  return currentRun;
}

async function processPendingMusicAiTracksInternal(
  maximumTracks: number,
): Promise<MusicAiProcessingResult> {
  if (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY) !== 'true') {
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
    if (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY) !== 'true') break;

    try {
      let input: string | ArrayBuffer = track.uri;
      if (Platform.OS === 'web') {
        const audio = await loadWebAudio(track.id);
        if (!audio) throw new Error('The saved browser audio file is unavailable.');
        input = await readBlobAsArrayBuffer(audio);
      }
      const analysis = await analyzeAudio(input);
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
      track.aiTags = [];
      delete track.aiProfile;
      track.aiError = error instanceof Error ? error.message : String(error);
      failedCount += 1;
    }
    if (await AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY) !== 'true') break;
    track.aiAnalysisVersion = MUSIC_AI_ANALYSIS_VERSION;
    track.aiAnalyzedAt = Date.now();
    processedCount += 1;
  }

  if (processedCount === 0) {
    return {
      tracks: parsedLibrary,
      playlists: parsedPlaylists,
      processedCount,
      failedCount,
    };
  }

  return withMusicStorageLock(async () => {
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
    const playlists = createGeneratedPlaylists(mergedTracks, latestParsedPlaylists);
    await AsyncStorage.setItem(MUSIC_LIBRARY_KEY, JSON.stringify(mergedTracks));
    await AsyncStorage.setItem(MUSIC_PLAYLISTS_KEY, JSON.stringify(playlists));
    return { tracks: mergedTracks, playlists, processedCount, failedCount };
  });
}
