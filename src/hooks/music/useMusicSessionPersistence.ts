import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PLAYBACK_SESSION_KEY } from '../../constants/music';
import { type Track } from '../../types/music';
import { errorMessage } from '../../utils/music/musicUtils';
import {
  PLAYBACK_SESSION_VERSION,
  resolveSessionRestore,
} from '../../utils/music/playbackState';

interface UseMusicSessionPersistenceParams {
  isLoading: boolean;
  isShuffling: boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  currentTrack: Track | null;
  playbackPlaying: boolean;
  playbackQueue: Track[];
  playbackQueueRef: React.RefObject<Track[]>;
  currentTrackRef: React.RefObject<Track | null>;
  playbackCurrentTimeRef: React.RefObject<number>;
  tracksRef: React.RefObject<Track[]>;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  applyRestoredTrackSession: (track: Track, boundedPosition: number) => void;
  clearExpiredRestorePosition: () => void;
  setIsShuffling: (value: boolean) => void;
  setIsRepeating: (value: boolean) => void;
  setIsRepeatAll: (value: boolean) => void;
  setNotice: (message: string) => void;
}

export function useMusicSessionPersistence({
  isLoading,
  isShuffling,
  isRepeating,
  isRepeatAll,
  currentTrack,
  playbackPlaying,
  playbackQueue,
  playbackQueueRef,
  currentTrackRef,
  playbackCurrentTimeRef,
  tracksRef,
  setPlaybackQueueSynced,
  applyRestoredTrackSession,
  clearExpiredRestorePosition,
  setIsShuffling,
  setIsRepeating,
  setIsRepeatAll,
  setNotice,
}: UseMusicSessionPersistenceParams) {
  const [sessionRestored, setSessionRestored] = useState(false);
  const sessionRestoredRef = useRef(false);
  const callbacksRef = useRef({
    setPlaybackQueueSynced,
    applyRestoredTrackSession,
    clearExpiredRestorePosition,
    setIsShuffling,
    setIsRepeating,
    setIsRepeatAll,
    setNotice,
  });

  useEffect(() => {
    callbacksRef.current = {
      setPlaybackQueueSynced,
      applyRestoredTrackSession,
      clearExpiredRestorePosition,
      setIsShuffling,
      setIsRepeating,
      setIsRepeatAll,
      setNotice,
    };
  });

  const persistPlaybackSession = useCallback(() => {
    if (isLoading || !sessionRestoredRef.current) return;
    void AsyncStorage.setItem(
      PLAYBACK_SESSION_KEY,
      JSON.stringify({
        version: PLAYBACK_SESSION_VERSION,
        queueTrackIds: playbackQueueRef.current.map((track) => track.id),
        currentTrackId: currentTrackRef.current?.id ?? null,
        shuffle: isShuffling,
        repeat: isRepeating,
        repeatAll: isRepeatAll,
        position: playbackCurrentTimeRef.current,
      }),
    ).catch((error: unknown) => {
      callbacksRef.current.setNotice(
        `Could not save playback session: ${errorMessage(error)}`,
      );
    });
  }, [
    currentTrackRef,
    isLoading,
    isRepeatAll,
    isRepeating,
    isShuffling,
    playbackCurrentTimeRef,
    playbackQueueRef,
  ]);

  useEffect(() => {
    if (isLoading || !sessionRestored) return;
    const timeout = setTimeout(() => {
      persistPlaybackSession();
    }, 250);
    return () => clearTimeout(timeout);
  }, [currentTrack?.id, isLoading, persistPlaybackSession, playbackPlaying, playbackQueue, sessionRestored]);

  useEffect(() => {
    if (isLoading || !sessionRestored || !playbackPlaying) return;
    const interval = setInterval(() => {
      persistPlaybackSession();
    }, 10_000);
    return () => clearInterval(interval);
  }, [isLoading, persistPlaybackSession, playbackPlaying, sessionRestored]);

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    let restoreTimeout: ReturnType<typeof setTimeout> | null = null;
    void AsyncStorage.getItem(PLAYBACK_SESSION_KEY)
      .then((saved) => {
        if (!saved || !active) return;
        const parsed: unknown = JSON.parse(saved);
        const resolvedSession = resolveSessionRestore(
          parsed,
          tracksRef.current,
          PLAYBACK_SESSION_VERSION,
        );
        if (!resolvedSession) return;
        if (resolvedSession.queue.length > 0) {
          callbacksRef.current.setPlaybackQueueSynced(resolvedSession.queue);
        }
        if (resolvedSession.currentTrack) {
          callbacksRef.current.applyRestoredTrackSession(
            resolvedSession.currentTrack,
            resolvedSession.position,
          );
          if (restoreTimeout) clearTimeout(restoreTimeout);
          restoreTimeout = setTimeout(() => {
            callbacksRef.current.clearExpiredRestorePosition();
          }, 15_000);
        }
        callbacksRef.current.setIsShuffling(resolvedSession.shuffle);
        callbacksRef.current.setIsRepeating(resolvedSession.repeat);
        callbacksRef.current.setIsRepeatAll(resolvedSession.repeatAll);
      })
      .catch((error: unknown) => {
        if (active) {
          callbacksRef.current.setNotice(
            `Could not restore playback session: ${errorMessage(error)}`,
          );
        }
      })
      .finally(() => {
        if (active) {
          sessionRestoredRef.current = true;
          setSessionRestored(true);
        }
      });
    return () => {
      active = false;
      if (restoreTimeout) clearTimeout(restoreTimeout);
    };
  }, [isLoading, tracksRef]);

  return { persistPlaybackSession };
}
