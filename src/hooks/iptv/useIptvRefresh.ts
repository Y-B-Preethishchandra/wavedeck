import AsyncStorage from '@react-native-async-storage/async-storage';
import { type MutableRefObject, useCallback, useEffect, useRef } from 'react';

import type { LoadedGuide, LoadedSource } from '../../constants/iptv';
import { restoreSavedIptvState } from '../../services/storage/iptvRestore';
import {
  GUIDES_KEY,
  mergeRefreshedMediaSources,
  type PlayerSettings,
  PLAYLISTS_KEY,
  type ProgrammeReminder,
  validateSerializedStorageSize,
} from '../../services/storage/iptvStorage';
import { writePersistentValue } from '../../services/storage/persistentStorage';
import { type GuideSource } from '../../utils/iptv/guide';
import type { PlaylistSource } from '../../utils/iptv/playlist';
import { serializePlaylistSources } from '../../utils/iptv/playlistProcessing';
import { loadGuide, loadPlaylist } from '../../utils/iptv/videoSource';

export function useIptvRefresh({
  restoreVersion,
  maxSerializedChars,
  sourcesRef,
  guideSourcesRef,
  favoriteChannelIdsRef,
  settingsRef,
  sourceWriteQueueRef,
  guideWriteQueueRef,
  refreshGenerationRef,
  isOffline,
  isOfflineRef,
  isLoading,
  setIsLoading,
  setSources,
  setLoadedSources,
  setGuideSources,
  setLoadedGuides,
  setFavoriteChannelIds,
  setReminders,
  remindersRef,
  onSettingsChange,
  updateSettings,
  setNotice,
  setError,
}: {
  restoreVersion: number;
  maxSerializedChars: number;
  sourcesRef: MutableRefObject<PlaylistSource[]>;
  guideSourcesRef: MutableRefObject<GuideSource[]>;
  favoriteChannelIdsRef: MutableRefObject<string[]>;
  settingsRef: MutableRefObject<PlayerSettings>;
  sourceWriteQueueRef: MutableRefObject<Promise<void>>;
  guideWriteQueueRef: MutableRefObject<Promise<void>>;
  refreshGenerationRef: MutableRefObject<number>;
  isOffline: boolean;
  isOfflineRef: MutableRefObject<boolean>;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  setSources: (sources: PlaylistSource[]) => void;
  setLoadedSources: React.Dispatch<React.SetStateAction<LoadedSource[]>>;
  setGuideSources: (guides: GuideSource[]) => void;
  setLoadedGuides: React.Dispatch<React.SetStateAction<LoadedGuide[]>>;
  setFavoriteChannelIds: (ids: string[]) => void;
  setReminders: (next: ProgrammeReminder[]) => void;
  remindersRef: MutableRefObject<ProgrammeReminder[]>;
  onSettingsChange: (settings: PlayerSettings) => void;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
}) {
  const pendingOnlineRefreshRef = useRef(false);
  const callbacksRef = useRef({
    setIsLoading,
    setSources,
    setLoadedSources,
    setGuideSources,
    setLoadedGuides,
    setFavoriteChannelIds,
    setReminders,
    onSettingsChange,
    updateSettings,
    setNotice,
    setError,
  });

  useEffect(() => {
    callbacksRef.current = {
      setIsLoading,
      setSources,
      setLoadedSources,
      setGuideSources,
      setLoadedGuides,
      setFavoriteChannelIds,
      setReminders,
      onSettingsChange,
      updateSettings,
      setNotice,
      setError,
    };
  }, [
    onSettingsChange,
    setError,
    setFavoriteChannelIds,
    setGuideSources,
    setIsLoading,
    setLoadedGuides,
    setLoadedSources,
    setNotice,
    setReminders,
    setSources,
    updateSettings,
  ]);

  const refreshAll = useCallback(
    async (
      playlistSnapshot: PlaylistSource[],
      guideSnapshot: GuideSource[],
      showLoading: boolean,
    ) => {
      if (isOfflineRef.current) {
        pendingOnlineRefreshRef.current = true;
        if (showLoading) {
          callbacksRef.current.setNotice(
            'You are offline. Showing saved playlists and guides; refresh will run when you reconnect.',
          );
        }
        return;
      }
      const refreshGeneration = ++refreshGenerationRef.current;
      if (showLoading) callbacksRef.current.setIsLoading(true);
      const failures: string[] = [];

      try {
        const [playlistResults, guideResults] = await Promise.all([
          Promise.allSettled(playlistSnapshot.map((source) => loadPlaylist(source, true))),
          Promise.allSettled(guideSnapshot.map((source) => loadGuide(source, true))),
        ]);
        if (refreshGeneration !== refreshGenerationRef.current) return;
        const refreshedPlaylists = new Map<string, LoadedSource>();
        const refreshedGuides = new Map<string, LoadedGuide>();

        const [playlistFallbacks, guideFallbacks] = await Promise.all([
          Promise.all(
            playlistSnapshot.map(async (source, index) => {
              if (
                playlistResults[index].status !== 'rejected' ||
                (source.contents === undefined && source.cachedContents === undefined)
              ) {
                return null;
              }
              try {
                return await loadPlaylist(source);
              } catch {
                return null;
              }
            }),
          ),
          Promise.all(
            guideSnapshot.map(async (source, index) => {
              if (
                guideResults[index].status !== 'rejected' ||
                (source.contents === undefined && source.cachedContents === undefined)
              ) {
                return null;
              }
              try {
                return await loadGuide(source);
              } catch {
                return null;
              }
            }),
          ),
        ]);
        if (refreshGeneration !== refreshGenerationRef.current) return;

        for (let index = 0; index < playlistResults.length; index += 1) {
          const result = playlistResults[index];
          const source = playlistSnapshot[index];
          if (result.status === 'fulfilled') {
            refreshedPlaylists.set(source.id, result.value);
          } else {
            failures.push(
              result.reason instanceof Error
                ? result.reason.message
                : `Could not refresh "${source.name}".`,
            );
            const fallback = playlistFallbacks[index];
            if (fallback) refreshedPlaylists.set(source.id, fallback);
          }
        }

        for (let index = 0; index < guideResults.length; index += 1) {
          const result = guideResults[index];
          const source = guideSnapshot[index];
          if (result.status === 'fulfilled') {
            refreshedGuides.set(source.id, result.value);
          } else {
            failures.push(
              result.reason instanceof Error
                ? result.reason.message
                : `Could not refresh "${source.name}".`,
            );
            const fallback = guideFallbacks[index];
            if (fallback) refreshedGuides.set(source.id, fallback);
          }
        }

        const refreshedPlaylistSources = new Map(
          Array.from(refreshedPlaylists.entries(), ([id, loaded]) => [id, loaded.source]),
        );
        const refreshedGuideSources = new Map(
          Array.from(refreshedGuides.entries(), ([id, loaded]) => [id, loaded.source]),
        );
        let sourcesPersisted = true;
        let guidesPersisted = true;
        try {
          const writeSources = sourceWriteQueueRef.current
            .catch(() => undefined)
            .then(async () => {
              if (refreshGeneration !== refreshGenerationRef.current) return;
              const liveSources = sourcesRef.current;
              const { nextSources, changed } = mergeRefreshedMediaSources(
                liveSources,
                playlistSnapshot,
                refreshedPlaylistSources,
              );
              if (!changed) return;
              const serialized = await serializePlaylistSources(nextSources);
              validateSerializedStorageSize(serialized, 'Saved playlists', maxSerializedChars);
              if (refreshGeneration !== refreshGenerationRef.current) return;
              await writePersistentValue(AsyncStorage, PLAYLISTS_KEY, serialized);
              if (refreshGeneration !== refreshGenerationRef.current) return;
              sourcesRef.current = nextSources;
              callbacksRef.current.setSources(nextSources);
            });
          sourceWriteQueueRef.current = writeSources.catch(() => undefined);
          await writeSources;
        } catch (saveError) {
          sourcesPersisted = false;
          failures.push(
            saveError instanceof Error
              ? `Could not save refreshed playlist data: ${saveError.message}`
              : 'Could not save refreshed playlist data.',
          );
        }

        try {
          const writeGuides = guideWriteQueueRef.current
            .catch(() => undefined)
            .then(async () => {
              if (refreshGeneration !== refreshGenerationRef.current) return;
              const liveGuides = guideSourcesRef.current;
              const { nextSources: nextGuides, changed } = mergeRefreshedMediaSources(
                liveGuides,
                guideSnapshot,
                refreshedGuideSources,
              );
              if (!changed) return;
              const serializedGuides = JSON.stringify(nextGuides);
              validateSerializedStorageSize(serializedGuides, 'Saved programme guides', maxSerializedChars);
              if (refreshGeneration !== refreshGenerationRef.current) return;
              await writePersistentValue(AsyncStorage, GUIDES_KEY, serializedGuides);
              if (refreshGeneration !== refreshGenerationRef.current) return;
              guideSourcesRef.current = nextGuides;
              callbacksRef.current.setGuideSources(nextGuides);
            });
          guideWriteQueueRef.current = writeGuides.catch(() => undefined);
          await writeGuides;
        } catch (saveError) {
          guidesPersisted = false;
          failures.push(
            saveError instanceof Error
              ? `Could not save refreshed guide data: ${saveError.message}`
              : 'Could not save refreshed guide data.',
          );
        }

        if (refreshGeneration !== refreshGenerationRef.current) return;
        if (
          (sourcesPersisted && refreshedPlaylists.size > 0) ||
          (guidesPersisted && refreshedGuides.size > 0)
        ) {
          callbacksRef.current.updateSettings({ lastRefreshedAt: Date.now() });
        }
        callbacksRef.current.setLoadedSources((current) =>
          sourcesRef.current.flatMap((source) => {
            const refreshed = sourcesPersisted ? refreshedPlaylists.get(source.id) : undefined;
            const previous = current.find((item) => item.source.id === source.id);
            const loaded = refreshed ?? previous;
            return loaded ? [{ ...loaded, source }] : [];
          }),
        );
        callbacksRef.current.setLoadedGuides((current) =>
          guideSourcesRef.current.flatMap((source) => {
            const refreshed = guidesPersisted ? refreshedGuides.get(source.id) : undefined;
            const previous = current.find((item) => item.source.id === source.id);
            const loaded = refreshed ?? previous;
            return loaded ? [{ ...loaded, source }] : [];
          }),
        );
        if (failures.length === 0) {
          pendingOnlineRefreshRef.current = false;
        } else if (isOfflineRef.current) {
          pendingOnlineRefreshRef.current = true;
        }
        callbacksRef.current.setError(failures.join(' '));
      } finally {
        if (showLoading) callbacksRef.current.setIsLoading(false);
      }
    },
    [
      guideSourcesRef,
      guideWriteQueueRef,
      isOfflineRef,
      maxSerializedChars,
      refreshGenerationRef,
      sourceWriteQueueRef,
      sourcesRef,
    ],
  );

  const refreshAllRef = useRef(refreshAll);
  useEffect(() => {
    refreshAllRef.current = refreshAll;
  }, [refreshAll]);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      try {
        const result = await restoreSavedIptvState(restoreVersion);
        if (cancelled) return;
        sourcesRef.current = result.restoredSources;
        guideSourcesRef.current = result.restoredGuides;
        favoriteChannelIdsRef.current = result.favoriteChannelIds;
        settingsRef.current = result.normalizedSettings;
        callbacksRef.current.setSources(result.restoredSources);
        callbacksRef.current.setGuideSources(result.restoredGuides);
        callbacksRef.current.setFavoriteChannelIds(result.favoriteChannelIds);
        if (result.upcomingReminders) {
          remindersRef.current = result.upcomingReminders;
          callbacksRef.current.setReminders(result.upcomingReminders);
        }
        callbacksRef.current.onSettingsChange(result.normalizedSettings);
        callbacksRef.current.setLoadedSources(result.cachedPlaylists);
        callbacksRef.current.setLoadedGuides(result.cachedGuides);
        callbacksRef.current.setError(result.cacheFailures.join(' '));
        callbacksRef.current.setIsLoading(false);
        if (
          result.shouldAutoRefresh &&
          (result.restoredSources.length > 0 || result.restoredGuides.length > 0)
        ) {
          if (isOfflineRef.current) {
            pendingOnlineRefreshRef.current = true;
          } else {
            void refreshAllRef.current(result.restoredSources, result.restoredGuides, false);
          }
        }
      } catch (restoreError) {
        if (!cancelled) {
          callbacksRef.current.setError(
            restoreError instanceof Error
              ? `Could not restore saved data: ${restoreError.message}`
              : 'Could not restore saved data.',
          );
          callbacksRef.current.setIsLoading(false);
        }
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [
    favoriteChannelIdsRef,
    guideSourcesRef,
    isOfflineRef,
    remindersRef,
    restoreVersion,
    settingsRef,
    sourcesRef,
  ]);

  useEffect(() => {
    if (isOffline || isLoading || !pendingOnlineRefreshRef.current) return;
    pendingOnlineRefreshRef.current = false;
    if (sourcesRef.current.length > 0 || guideSourcesRef.current.length > 0) {
      void refreshAll(sourcesRef.current, guideSourcesRef.current, false);
    }
  }, [guideSourcesRef, isLoading, isOffline, refreshAll, sourcesRef]);

  return { refreshAll };
}
