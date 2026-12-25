import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  MUSIC_AI_AUTO_EQ_KEY,
  MUSIC_AI_ENABLED_KEY,
  MUSIC_LIBRARY_KEY,
  MUSIC_PLAYLISTS_KEY,
  processPendingMusicAiTracks,
  withMusicStorageLock,
} from '../../services/musicAi/musicAi';
import {
  registerMusicAiBackgroundTask,
  unregisterMusicAiBackgroundTask,
} from '../../services/musicAi/musicAiBackground';
import { MUSIC_AI_ANALYSIS_VERSION } from '../../types/musicAi';
import { type Playlist, type Track } from '../../types/music';
import { errorMessage, isPlaylist, isTrack } from '../../utils/music/musicUtils';

interface UseMusicAiSyncParams {
  tracks: Track[];
  tracksRef: React.RefObject<Track[]>;
  playlistsRef: React.RefObject<Playlist[]>;
  isLoading: boolean;
  playlistsReady: boolean;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  updatePlaylists: (updater: (currentPlaylists: Playlist[]) => Playlist[]) => Promise<void>;
  replaceTracksState: (updatedTracks: Track[]) => void;
  replacePlaylistsState: (updatedPlaylists: Playlist[]) => void;
  savePlaylists: (nextPlaylists: Playlist[]) => Promise<void>;
  syncActiveTrackSnapshots: (updatedTracks: Track[]) => void;
  onForegroundTransition: () => void;
  onBackgroundTransition: () => void;
  setNotice: (message: string) => void;
}

export function useMusicAiSync({
  tracks,
  tracksRef,
  playlistsRef,
  isLoading,
  playlistsReady,
  updateLibrary,
  updatePlaylists,
  replaceTracksState,
  replacePlaylistsState,
  savePlaylists,
  syncActiveTrackSnapshots,
  onForegroundTransition,
  onBackgroundTransition,
  setNotice,
}: UseMusicAiSyncParams) {
  const [aiEnabled, setAiEnabled] = useState(false);
  const [autoEqEnabled, setAutoEqEnabled] = useState(false);
  const [aiSettingsReady, setAiSettingsReady] = useState(false);
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [isAiReanalyzingAll, setIsAiReanalyzingAll] = useState(false);
  const aiAnalysisEffectRunRef = useRef(0);
  const playlistsReadyRef = useRef(playlistsReady);

  useEffect(() => {
    playlistsReadyRef.current = playlistsReady;
  }, [playlistsReady]);

  const callbacksRef = useRef({
    syncActiveTrackSnapshots,
    onForegroundTransition,
    onBackgroundTransition,
  });

  useEffect(() => {
    callbacksRef.current = {
      syncActiveTrackSnapshots,
      onForegroundTransition,
      onBackgroundTransition,
    };
  });

  const aiAnalyzedCount = tracks.filter(
    (track) =>
      track.unavailable !== true &&
      track.aiAnalyzedAt !== undefined &&
      !track.aiError,
  ).length;
  const aiFailedCount = tracks.filter(
    (track) => track.unavailable !== true && track.aiError !== undefined,
  ).length;
  const pendingAiTrackIds = tracks
    .filter(
      (track) =>
        track.unavailable !== true &&
        track.aiAnalysisVersion !== MUSIC_AI_ANALYSIS_VERSION &&
        !track.aiError,
    )
    .map((track) => track.id)
    .join('|');

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(MUSIC_AI_ENABLED_KEY),
      AsyncStorage.getItem(MUSIC_AI_AUTO_EQ_KEY),
    ])
      .then(([saved, savedAutoEq]) => {
        if (active) {
          setAiEnabled(saved === 'true');
          setAutoEqEnabled(savedAutoEq === 'true');
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load AI feature setting: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setAiSettingsReady(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  const applyMusicAiResult = useCallback(
    async (result: Awaited<ReturnType<typeof processPendingMusicAiTracks>>) => {
      if (result.processedCount === 0) return;
      const updatesById = new Map(result.tracks.map((track) => [track.id, track]));
      await updateLibrary((currentTracks) =>
        currentTracks.map((track) => {
          const analyzedTrack = updatesById.get(track.id);
          if (!analyzedTrack || analyzedTrack.aiAnalyzedAt === undefined) return track;
          const updatedTrack: Track = {
            ...track,
            aiTags: analyzedTrack.aiTags ?? [],
            ...(analyzedTrack.aiProfile ? { aiProfile: analyzedTrack.aiProfile } : {}),
            ...(track.bpm === undefined && analyzedTrack.bpm !== undefined
              ? { bpm: analyzedTrack.bpm }
              : {}),
            ...(track.rememberPosition === undefined &&
            analyzedTrack.rememberPosition !== undefined
              ? { rememberPosition: analyzedTrack.rememberPosition }
              : {}),
            aiAnalyzedAt: analyzedTrack.aiAnalyzedAt,
            aiAnalysisVersion: analyzedTrack.aiAnalysisVersion,
          };
          if (analyzedTrack.aiError) updatedTrack.aiError = analyzedTrack.aiError;
          else delete updatedTrack.aiError;
          return updatedTrack;
        }),
      );
      await updatePlaylists((currentPlaylists) => [
        ...currentPlaylists.filter((playlist) => !playlist.generatedByAi),
        ...result.playlists.filter((playlist) => playlist.generatedByAi),
      ]);
      if (result.failedCount > 0) {
        const firstFailure = result.tracks
          .find((track) => track.aiError)
          ?.aiError?.split('\n', 1)[0];
        setNotice(
          `AI analysis could not read ${result.failedCount} audio ${
            result.failedCount === 1 ? 'file' : 'files'
          }. ${firstFailure ? `Details: ${firstFailure}. ` : ''}Other songs will continue to be analyzed.`,
        );
      }
    },
    [setNotice, updateLibrary, updatePlaylists],
  );

  useEffect(() => {
    if (!aiSettingsReady || Platform.OS === 'web') return;
    const updateBackgroundSchedule =
      aiEnabled && pendingAiTrackIds
        ? registerMusicAiBackgroundTask
        : unregisterMusicAiBackgroundTask;
    void updateBackgroundSchedule().catch((error: unknown) => {
      setNotice(`Could not update AI background scheduling: ${errorMessage(error)}`);
    });
  }, [aiEnabled, aiSettingsReady, pendingAiTrackIds, setNotice]);

  useEffect(() => {
    if (
      !aiEnabled ||
      !aiSettingsReady ||
      isLoading ||
      !playlistsReady
    ) {
      return;
    }
    if (!pendingAiTrackIds || isAiReanalyzingAll) return;

    let active = true;
    let cancelIdle: (() => void) | undefined;
    const runVersion = ++aiAnalysisEffectRunRef.current;

    const startNextTrack = () => {
      if (!active) return;
      setIsAiAnalyzing(true);
      void processPendingMusicAiTracks(1)
        .then(async (result) => {
          if (!active || !result) return;
          await applyMusicAiResult(result);
        })
        .catch((error: unknown) => {
          if (active) setNotice(`Could not analyze music: ${errorMessage(error)}`);
        })
        .finally(() => {
          if (aiAnalysisEffectRunRef.current === runVersion) {
            setIsAiAnalyzing(false);
          }
        });
    };

    if (Platform.OS === 'web') {
      const globalWin = globalThis as typeof globalThis & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof globalWin.requestIdleCallback === 'function') {
        const idleId = globalWin.requestIdleCallback(startNextTrack, { timeout: 600 });
        cancelIdle = () => globalWin.cancelIdleCallback?.(idleId);
      } else {
        const timerId = setTimeout(startNextTrack, 120);
        cancelIdle = () => clearTimeout(timerId);
      }
    } else {
      void Promise.resolve().then(startNextTrack);
    }

    return () => {
      active = false;
      cancelIdle?.();
    };
  }, [
    aiEnabled,
    aiSettingsReady,
    applyMusicAiResult,
    isAiReanalyzingAll,
    isLoading,
    pendingAiTrackIds,
    playlistsReady,
    setNotice,
  ]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        callbacksRef.current.onBackgroundTransition();
        return;
      }
      if (state !== 'active') return;
      callbacksRef.current.onForegroundTransition();
      void withMusicStorageLock(async () => {
        const [savedLibrary, savedPlaylists] = await Promise.all([
          AsyncStorage.getItem(MUSIC_LIBRARY_KEY),
          AsyncStorage.getItem(MUSIC_PLAYLISTS_KEY),
        ]);
        let parsedLibrary: unknown = [];
        let parsedPlaylists: unknown = [];
        try {
          parsedLibrary = savedLibrary ? JSON.parse(savedLibrary) : [];
          parsedPlaylists = savedPlaylists ? JSON.parse(savedPlaylists) : [];
        } catch {
          throw new Error('Saved music data is malformed.');
        }
        if (!Array.isArray(parsedLibrary)) {
          throw new Error('The saved music library could not be refreshed.');
        }
        if (!Array.isArray(parsedPlaylists)) {
          throw new Error('The saved playlists could not be refreshed.');
        }
        const validSavedTracks = parsedLibrary.filter(isTrack);
        const validSavedPlaylists = parsedPlaylists.filter(isPlaylist);
        if (!active) return;

        const savedTracksById = new Map(validSavedTracks.map((track) => [track.id, track]));
        const currentTracks = tracksRef.current;
        let tracksChanged = false;
        const nextTracks = currentTracks.map((track) => {
          const savedTrack = savedTracksById.get(track.id);
          if (
            !savedTrack ||
            savedTrack.aiAnalyzedAt === undefined ||
            (track.aiAnalyzedAt !== undefined &&
              track.aiAnalyzedAt >= savedTrack.aiAnalyzedAt &&
              track.aiAnalysisVersion === savedTrack.aiAnalysisVersion)
          ) {
            return track;
          }
          tracksChanged = true;
          const refreshedTrack: Track = {
            ...track,
            aiTags: savedTrack.aiTags ?? [],
            ...(savedTrack.aiProfile ? { aiProfile: savedTrack.aiProfile } : {}),
            ...(track.bpm === undefined && savedTrack.bpm !== undefined
              ? { bpm: savedTrack.bpm }
              : {}),
            ...(track.rememberPosition === undefined &&
            savedTrack.rememberPosition !== undefined
              ? { rememberPosition: savedTrack.rememberPosition }
              : {}),
            aiAnalyzedAt: savedTrack.aiAnalyzedAt,
            aiAnalysisVersion: savedTrack.aiAnalysisVersion,
          };
          if (savedTrack.aiError) refreshedTrack.aiError = savedTrack.aiError;
          else delete refreshedTrack.aiError;
          return refreshedTrack;
        });
        if (tracksChanged) {
          replaceTracksState(nextTracks);
          callbacksRef.current.syncActiveTrackSnapshots(nextTracks);
        }
        if (!playlistsReadyRef.current) return;
        const nextAiPlaylists = validSavedPlaylists.filter((playlist) => playlist.generatedByAi);
        const currentPlaylists = playlistsRef.current;
        const currentAiPlaylists = currentPlaylists.filter((playlist) => playlist.generatedByAi);
        const aiPlaylistsChanged =
          nextAiPlaylists.length !== currentAiPlaylists.length ||
          nextAiPlaylists.some((playlist, index) => {
            const currentAi = currentAiPlaylists[index];
            return (
              !currentAi ||
              currentAi.id !== playlist.id ||
              currentAi.updatedAt !== playlist.updatedAt ||
              currentAi.name !== playlist.name ||
              currentAi.trackIds.length !== playlist.trackIds.length ||
              currentAi.trackIds.some((id, idIndex) => id !== playlist.trackIds[idIndex])
            );
          });
        if (!aiPlaylistsChanged) return;
        const updatedPlaylists = [
          ...currentPlaylists.filter((playlist) => !playlist.generatedByAi),
          ...nextAiPlaylists,
        ];
        await savePlaylists(updatedPlaylists);
        replacePlaylistsState(updatedPlaylists);
      }).catch((error: unknown) => {
        if (active) {
          setNotice(`Could not refresh background music analysis: ${errorMessage(error)}`);
        }
      });
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [
    playlistsRef,
    replacePlaylistsState,
    replaceTracksState,
    savePlaylists,
    setNotice,
    tracksRef,
  ]);

  const toggleAiFeatures = useCallback(async () => {
    if (!aiSettingsReady) return;
    const enabled = !aiEnabled;
    try {
      await AsyncStorage.setItem(MUSIC_AI_ENABLED_KEY, enabled ? 'true' : 'false');
      setAiEnabled(enabled);
      if (!enabled) setIsAiAnalyzing(false);
      setNotice(enabled ? 'On-device music analysis enabled.' : 'AI music analysis disabled.');
    } catch (error) {
      setNotice(`Could not save AI feature setting: ${errorMessage(error)}`);
    }
  }, [aiEnabled, aiSettingsReady, setNotice]);

  const toggleAutoEqEnabled = useCallback(async () => {
    const next = !autoEqEnabled;
    try {
      await AsyncStorage.setItem(MUSIC_AI_AUTO_EQ_KEY, next ? 'true' : 'false');
      setAutoEqEnabled(next);
      setNotice(next ? 'AI Auto-EQ enabled for analyzed songs.' : 'AI Auto-EQ disabled.');
    } catch (error) {
      setNotice(`Could not save AI Auto-EQ setting: ${errorMessage(error)}`);
    }
  }, [autoEqEnabled, setNotice]);

  const retryFailedAiAnalysis = useCallback(async () => {
    if (!aiEnabled || aiFailedCount === 0) return;
    try {
      await updateLibrary((currentTracks) =>
        currentTracks.map((track) => {
          if (!track.aiError) return track;
          const updatedTrack = { ...track };
          delete updatedTrack.aiError;
          delete updatedTrack.aiTags;
          delete updatedTrack.aiAnalyzedAt;
          delete updatedTrack.aiAnalysisVersion;
          return updatedTrack;
        }),
      );
      setNotice(
        `Retrying AI analysis for ${aiFailedCount} ${
          aiFailedCount === 1 ? 'song' : 'songs'
        }.`,
      );
    } catch (error) {
      setNotice(`Could not retry AI analysis: ${errorMessage(error)}`);
    }
  }, [aiEnabled, aiFailedCount, setNotice, updateLibrary]);

  const reanalyzeAllTracks = useCallback(async () => {
    if (!aiEnabled || isAiAnalyzing || isAiReanalyzingAll || tracks.length === 0) return;
    setIsAiReanalyzingAll(true);
    setIsAiAnalyzing(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const tracksToReanalyze = await updateLibrary((currentTracks) =>
        currentTracks.map((track) => {
          const updatedTrack = { ...track };
          delete updatedTrack.aiError;
          delete updatedTrack.aiTags;
          delete updatedTrack.aiAnalyzedAt;
          delete updatedTrack.aiAnalysisVersion;
          return updatedTrack;
        }),
      );
      const result = await processPendingMusicAiTracks(tracksToReanalyze.length, {
        waitForCurrent: true,
      });
      await applyMusicAiResult(result);
      const { processedCount, failedCount } = result;
      const firstFailure = result.tracks.find((track) => track.aiError)?.aiError;
      setNotice(
        `AI analysis retriggered for ${processedCount} ${
          processedCount === 1 ? 'song' : 'songs'
        }${failedCount > 0 ? `; ${failedCount} could not be read${firstFailure ? `: ${firstFailure}` : ''}` : ''}.`,
      );
    } catch (error) {
      setNotice(`Could not reanalyze songs: ${errorMessage(error)}`);
    } finally {
      setIsAiAnalyzing(false);
      setIsAiReanalyzingAll(false);
    }
  }, [
    aiEnabled,
    applyMusicAiResult,
    isAiAnalyzing,
    isAiReanalyzingAll,
    setNotice,
    tracks.length,
    updateLibrary,
  ]);

  return {
    aiEnabled,
    setAiEnabled,
    autoEqEnabled,
    setAutoEqEnabled,
    aiSettingsReady,
    isAiAnalyzing,
    isAiReanalyzingAll,
    aiAnalyzedCount,
    aiFailedCount,
    toggleAiFeatures,
    toggleAutoEqEnabled,
    retryFailedAiAnalysis,
    reanalyzeAllTracks,
  };
}
