import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef } from 'react';
import { LISTENING_FLUSH_INTERVAL_SECONDS } from '../../constants/music';
import { MUSIC_LIBRARY_KEY, withMusicStorageLock } from '../../services/musicAi/musicAi';
import { type Track } from '../../types/music';
import { errorMessage, isTrack, monotonicWallTime } from '../../utils/music/musicUtils';

interface UseMusicListeningTrackerParams {
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  setNotice: (message: string) => void;
}

export function useMusicListeningTracker({
  updateLibrary,
  setNotice,
}: UseMusicListeningTrackerParams) {
  const listeningTrackRef = useRef<string | null>(null);
  const lastListeningPositionRef = useRef(0);
  const lastListeningWallTimeRef = useRef(0);
  const pendingListeningSecondsRef = useRef(new Map<string, number>());

  const resetListeningCursor = useCallback(() => {
    listeningTrackRef.current = null;
    lastListeningPositionRef.current = 0;
    lastListeningWallTimeRef.current = 0;
  }, []);

  const pauseListeningCursor = useCallback(() => {
    listeningTrackRef.current = null;
    lastListeningWallTimeRef.current = 0;
  }, []);

  const syncListeningCursorAfterAbSeek = useCallback((position: number) => {
    lastListeningPositionRef.current = position;
    lastListeningWallTimeRef.current = monotonicWallTime();
  }, []);

  const flushPendingListeningSeconds = useCallback(() => {
    if (pendingListeningSecondsRef.current.size === 0) return;
    const pendingEntries = [...pendingListeningSecondsRef.current.entries()]
      .map(([trackId, seconds]) => [trackId, Math.floor(seconds)] as const)
      .filter(([, seconds]) => seconds > 0);
    if (pendingEntries.length === 0) return;
    pendingListeningSecondsRef.current.clear();
    void updateLibrary((currentTracks) =>
      currentTracks.map((track) => {
        const pending = pendingEntries.find(([trackId]) => trackId === track.id)?.[1] ?? 0;
        if (pending <= 0) return track;
        const date = new Date();
        const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const dailyListening = {
          ...(track.dailyListening ?? {}),
          [day]: ((track.dailyListening ?? {})[day] ?? 0) + pending,
        };
        return {
          ...track,
          listeningSeconds: (track.listeningSeconds ?? 0) + pending,
          dailyListening,
        };
      }),
    ).catch((error: unknown) => {
      setNotice(`Could not save listening statistics: ${errorMessage(error)}`);
    });
  }, [setNotice, updateLibrary]);

  const recordListeningStep = useCallback(
    (trackId: string, currentTime: number, duration: number) => {
      if (listeningTrackRef.current !== trackId) {
        listeningTrackRef.current = trackId;
        lastListeningPositionRef.current = currentTime;
        lastListeningWallTimeRef.current = monotonicWallTime();
      } else {
        const wallElapsed = (monotonicWallTime() - lastListeningWallTimeRef.current) / 1000;
        const positionElapsed = currentTime - lastListeningPositionRef.current;
        if (
          positionElapsed > 0 &&
          positionElapsed <= 5 &&
          wallElapsed > 0 &&
          wallElapsed <= 5
        ) {
          const elapsedSeconds = Math.min(positionElapsed, wallElapsed);
          pendingListeningSecondsRef.current.set(
            trackId,
            (pendingListeningSecondsRef.current.get(trackId) ?? 0) + elapsedSeconds,
          );
        }
        lastListeningPositionRef.current = currentTime;
        lastListeningWallTimeRef.current = monotonicWallTime();
      }

      const pendingSeconds = pendingListeningSecondsRef.current.get(trackId) ?? 0;
      if (pendingSeconds >= LISTENING_FLUSH_INTERVAL_SECONDS) {
        const secondsToPersist = Math.floor(pendingSeconds);
        pendingListeningSecondsRef.current.set(trackId, pendingSeconds - secondsToPersist);
        void updateLibrary((currentTracks) =>
          currentTracks.map((track) => {
            if (track.id !== trackId) return track;
            const date = new Date();
            const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            const dailyListening = {
              ...(track.dailyListening ?? {}),
              [day]: ((track.dailyListening ?? {})[day] ?? 0) + secondsToPersist,
            };
            return {
              ...track,
              duration,
              listeningSeconds: (track.listeningSeconds ?? 0) + secondsToPersist,
              dailyListening,
            };
          }),
        ).catch((error: unknown) => {
          setNotice(`Could not save listening statistics: ${errorMessage(error)}`);
        });
      }
    },
    [setNotice, updateLibrary],
  );

  useEffect(
    () => () => {
      if (pendingListeningSecondsRef.current.size === 0) return;
      const pendingById = new Map(pendingListeningSecondsRef.current.entries());
      pendingListeningSecondsRef.current.clear();
      const date = new Date();
      const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      void withMusicStorageLock(async () => {
        const saved = await AsyncStorage.getItem(MUSIC_LIBRARY_KEY);
        const parsed: unknown = saved ? JSON.parse(saved) : [];
        if (!Array.isArray(parsed)) return;
        let changed = false;
        const nextTracks = parsed.map((item) => {
          if (!isTrack(item)) return item;
          const seconds = Math.floor(pendingById.get(item.id) ?? 0);
          if (seconds <= 0) return item;
          changed = true;
          const dailyListening = {
            ...(item.dailyListening ?? {}),
            [day]: ((item.dailyListening ?? {})[day] ?? 0) + seconds,
          };
          return {
            ...item,
            listeningSeconds: (item.listeningSeconds ?? 0) + seconds,
            dailyListening,
          };
        });
        if (!changed) return;
        await AsyncStorage.setItem(MUSIC_LIBRARY_KEY, JSON.stringify(nextTracks));
      }).catch(() => undefined);
    },
    [],
  );

  return {
    resetListeningCursor,
    pauseListeningCursor,
    syncListeningCursorAfterAbSeek,
    flushPendingListeningSeconds,
    recordListeningStep,
  };
}
