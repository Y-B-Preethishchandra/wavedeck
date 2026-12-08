import { useCallback, useEffect, useRef, useState } from 'react';
import { type Track } from '../../types/music';
import reviewHelpers from '../../utils/reviewHelpers.cjs';

/** Owns core playback state, queue state, restore flags, and atomic session mutators. */
export function useMusicPlaybackSessionState() {
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const currentTrackIdRef = useRef<string | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const [playbackQueue, setPlaybackQueue] = useState<Track[]>([]);
  const playbackQueueRef = useRef<Track[]>([]);
  const restoredPositionRef = useRef<number | null>(null);
  const restorePlayOnLoadRef = useRef(false);
  const [playback, setPlayback] = useState({ currentTime: 0, duration: 0, playing: false });
  const playbackCurrentTimeRef = useRef(0);
  const playbackDurationRef = useRef(0);
  const playbackPlayingRef = useRef(false);
  const lastNotifiedDurationRef = useRef(0);
  const lastRecordedPlayTrackRef = useRef<string | null>(null);
  const [abLoop, setAbLoop] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const abLoopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });

  useEffect(() => {
    playbackQueueRef.current = playbackQueue;
  }, [playbackQueue]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    playbackCurrentTimeRef.current = playback.currentTime;
    playbackDurationRef.current = playback.duration;
    playbackPlayingRef.current = playback.playing;
  }, [playback]);

  useEffect(() => {
    abLoopRef.current = abLoop;
  }, [abLoop]);

  const setPlaybackQueueSynced = useCallback((queue: Track[]) => {
    const availableQueue = reviewHelpers.filterAvailableTracks(queue) as Track[];
    playbackQueueRef.current = availableQueue;
    setPlaybackQueue(availableQueue);
  }, []);

  const reconcileQueueIds = useCallback((retainedIds: Set<string>) => {
    const reconciledQueue = playbackQueueRef.current.filter(
      (track) => retainedIds.has(track.id) && track.unavailable !== true,
    );
    playbackQueueRef.current = reconciledQueue;
    setPlaybackQueue(reconciledQueue);
  }, []);

  const resetSessionTrackState = useCallback(() => {
    restoredPositionRef.current = null;
    restorePlayOnLoadRef.current = false;
    currentTrackIdRef.current = null;
    currentTrackRef.current = null;
    playbackCurrentTimeRef.current = 0;
    playbackDurationRef.current = 0;
    playbackPlayingRef.current = false;
    abLoopRef.current = { a: null, b: null };
    setAbLoop({ a: null, b: null });
    setCurrentTrack(null);
    setPlayback({ currentTime: 0, duration: 0, playing: false });
  }, []);

  const applyRestoredSessionState = useCallback((savedTrack: Track, boundedPosition: number) => {
    currentTrackIdRef.current = savedTrack.id;
    currentTrackRef.current = savedTrack;
    restoredPositionRef.current = boundedPosition;
    restorePlayOnLoadRef.current = false;
    playbackCurrentTimeRef.current = boundedPosition;
    playbackDurationRef.current = savedTrack.duration ?? 0;
    playbackPlayingRef.current = false;
    lastRecordedPlayTrackRef.current = null;
    setCurrentTrack(savedTrack);
    setPlayback((status) => ({
      ...status,
      currentTime: boundedPosition,
      duration: savedTrack.duration ?? status.duration,
      playing: false,
    }));
  }, []);

  const clearExpiredRestorePosition = useCallback(() => {
    restoredPositionRef.current = null;
    restorePlayOnLoadRef.current = false;
  }, []);

  const markRestartSameTrack = useCallback(() => {
    restoredPositionRef.current = null;
    restorePlayOnLoadRef.current = false;
    playbackCurrentTimeRef.current = 0;
    playbackPlayingRef.current = true;
  }, []);

  const beginNewTrackLoad = useCallback(
    (
      track: Track,
      restore: {
        preserveRestore: boolean;
        restoredPosition: number | null;
        restorePlayOnLoad: boolean;
      },
    ) => {
      if (!restore.preserveRestore) {
        restoredPositionRef.current = restore.restoredPosition;
        restorePlayOnLoadRef.current = restore.restorePlayOnLoad;
      }
      currentTrackIdRef.current = track.id;
      currentTrackRef.current = track;
      lastNotifiedDurationRef.current = 0;
      lastRecordedPlayTrackRef.current = null;
      playbackCurrentTimeRef.current = 0;
      playbackDurationRef.current = 0;
      playbackPlayingRef.current = false;
      abLoopRef.current = { a: null, b: null };
      setAbLoop({ a: null, b: null });
      setPlayback({ currentTime: 0, duration: 0, playing: false });
      setCurrentTrack(track);
    },
    [],
  );

  const markPlaybackResumed = useCallback(() => {
    if (restoredPositionRef.current !== null) {
      restorePlayOnLoadRef.current = true;
    }
    playbackPlayingRef.current = true;
  }, []);

  const markPlaybackPaused = useCallback(() => {
    restorePlayOnLoadRef.current = false;
    playbackPlayingRef.current = false;
    setPlayback((status) => (status.playing ? { ...status, playing: false } : status));
  }, []);

  const applySeekPositionState = useCallback((clampedPosition: number) => {
    playbackCurrentTimeRef.current = clampedPosition;
    if (restoredPositionRef.current !== null) {
      restoredPositionRef.current = clampedPosition;
    }
    setPlayback((current) => ({ ...current, currentTime: clampedPosition }));
  }, []);

  const setPlaybackStatusSnapshot = useCallback(
    (status: { currentTime: number; duration: number; playing: boolean }) => {
      playbackCurrentTimeRef.current = status.currentTime;
      playbackDurationRef.current = status.duration;
      playbackPlayingRef.current = status.playing;
      setPlayback(status);
    },
    [],
  );

  const setPlaybackDurationState = useCallback((duration: number) => {
    playbackDurationRef.current = duration;
    setPlayback((current) => ({ ...current, duration }));
  }, []);

  const setPlaybackCurrentTimeState = useCallback((currentTime: number) => {
    playbackCurrentTimeRef.current = currentTime;
    setPlayback((current) => ({ ...current, currentTime }));
  }, []);

  const setPlaybackPlayingState = useCallback((playing: boolean) => {
    playbackPlayingRef.current = playing;
    setPlayback((status) => ({ ...status, playing }));
  }, []);

  const consumeRestoredPosition = useCallback(
    (restoredPosition: number, shouldStartPlaying: boolean) => {
      restoredPositionRef.current = null;
      restorePlayOnLoadRef.current = false;
      playbackCurrentTimeRef.current = restoredPosition;
      if (!shouldStartPlaying) {
        playbackPlayingRef.current = false;
        setPlayback((status) => ({ ...status, currentTime: restoredPosition, playing: false }));
      } else {
        setPlayback((status) => ({ ...status, currentTime: restoredPosition }));
      }
    },
    [],
  );

  const resetAbLoopState = useCallback(() => {
    abLoopRef.current = { a: null, b: null };
    setAbLoop({ a: null, b: null });
  }, []);

  const promoteTrackPlayingState = useCallback((nextTrack: Track) => {
    currentTrackIdRef.current = nextTrack.id;
    currentTrackRef.current = nextTrack;
    lastNotifiedDurationRef.current = nextTrack.duration ?? 0;
    lastRecordedPlayTrackRef.current = null;
    setCurrentTrack(nextTrack);
    playbackCurrentTimeRef.current = 0;
    playbackDurationRef.current = nextTrack.duration ?? 0;
    playbackPlayingRef.current = true;
    setPlayback({ currentTime: 0, duration: nextTrack.duration ?? 0, playing: true });
  }, []);

  const promoteCrossfadeCompleteState = useCallback((nextTrack: Track) => {
    abLoopRef.current = { a: null, b: null };
    setAbLoop({ a: null, b: null });
    promoteTrackPlayingState(nextTrack);
  }, [promoteTrackPlayingState]);

  const completePlaybackAtEnd = useCallback(() => {
    playbackCurrentTimeRef.current = playbackDurationRef.current;
    playbackPlayingRef.current = false;
    setPlayback((status) => ({ ...status, currentTime: status.duration, playing: false }));
  }, []);

  const markDismissStopped = useCallback(() => {
    restorePlayOnLoadRef.current = false;
    playbackPlayingRef.current = false;
    setPlayback((status) => ({ ...status, playing: false }));
  }, []);

  const getCurrentTrackId = useCallback(() => currentTrackIdRef.current, []);
  const getCurrentTrack = useCallback(() => currentTrackRef.current, []);
  const getPlaybackQueue = useCallback(() => playbackQueueRef.current, []);
  const getCurrentTime = useCallback(() => playbackCurrentTimeRef.current, []);
  const getDuration = useCallback(() => playbackDurationRef.current, []);
  const isPlaying = useCallback(() => playbackPlayingRef.current, []);
  const getRestoredPosition = useCallback(() => restoredPositionRef.current, []);
  const isRestorePlayPending = useCallback(() => restorePlayOnLoadRef.current, []);
  const getPlaybackSnapshot = useCallback(
    () => ({
      currentTime: playbackCurrentTimeRef.current,
      duration: playbackDurationRef.current,
      playing: playbackPlayingRef.current,
    }),
    [],
  );
  const getAbLoopSnapshot = useCallback(() => abLoopRef.current, []);
  const getLastNotifiedDuration = useCallback(() => lastNotifiedDurationRef.current, []);
  const getLastRecordedPlayTrack = useCallback(() => lastRecordedPlayTrackRef.current, []);
  const setLastNotifiedDuration = useCallback((duration: number) => {
    lastNotifiedDurationRef.current = duration;
  }, []);
  const setLastRecordedPlayTrack = useCallback((trackId: string | null) => {
    lastRecordedPlayTrackRef.current = trackId;
  }, []);

  return {
    currentTrack,
    setCurrentTrack,
    currentTrackIdRef,
    currentTrackRef,
    playbackQueue,
    playbackQueueRef,
    restoredPositionRef,
    restorePlayOnLoadRef,
    playback,
    setPlayback,
    playbackCurrentTimeRef,
    playbackDurationRef,
    playbackPlayingRef,
    abLoop,
    setAbLoop,
    setPlaybackQueueSynced,
    reconcileQueueIds,
    resetSessionTrackState,
    applyRestoredSessionState,
    clearExpiredRestorePosition,
    markRestartSameTrack,
    beginNewTrackLoad,
    markPlaybackResumed,
    markPlaybackPaused,
    applySeekPositionState,
    setPlaybackStatusSnapshot,
    setPlaybackDurationState,
    setPlaybackCurrentTimeState,
    setPlaybackPlayingState,
    consumeRestoredPosition,
    resetAbLoopState,
    promoteTrackPlayingState,
    promoteCrossfadeCompleteState,
    completePlaybackAtEnd,
    markDismissStopped,
    getCurrentTrackId,
    getCurrentTrack,
    getPlaybackQueue,
    getCurrentTime,
    getDuration,
    isPlaying,
    getRestoredPosition,
    isRestorePlayPending,
    getPlaybackSnapshot,
    getAbLoopSnapshot,
    getLastNotifiedDuration,
    getLastRecordedPlayTrack,
    setLastNotifiedDuration,
    setLastRecordedPlayTrack,
  };
}
