import { useCallback, useEffect, useRef } from 'react';
import { type AudioContext, type AudioTagHandle } from 'react-native-audio-api';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import { saveTrackResumePosition, stopAndMuteSlots } from '../../utils/music/playbackHelpers';
import { nextAvailableQueueIndex } from '../../utils/music/playbackState';
import { useMusicAudioLoadAndError } from './useMusicAudioLoadAndError';
import { useMusicCrossfade } from './useMusicCrossfade';
import { useMusicListeningTracker } from './useMusicListeningTracker';
import { useMusicPlaybackCallbacks } from './useMusicPlaybackCallbacks';
import { useMusicPlaybackSessionState } from './useMusicPlaybackSessionState';
import { useMusicTransportControls } from './useMusicTransportControls';

interface UseMusicPlaybackEngineParams {
  setNotice: (message: string) => void;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  tracksRef: React.RefObject<Track[]>;
  audioContext: AudioContext | null;
  getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null;
  getActiveHandle: () => AudioTagHandle | null;
  setActiveSlotHandle: (slot: 'a' | 'b') => void;
  disconnectSlotSources: () => void;
  connectSlotToAudioGraph: (params: {
    element: AudioTagHandle;
    slot: 'a' | 'b';
    isActiveSlot: boolean;
    activeTrack: Track | null;
    incomingTrack: Track | null;
    replayGainEnabled: boolean;
    eqSettings: EqualizerSettings;
  }) => void;
  syncPreampGain: (
    track: Track | null | undefined,
    replayGainEnabled: boolean,
    settings: EqualizerSettings,
  ) => void;
  getEqualizerSettings: () => EqualizerSettings;
  getPlayerVolume: () => number;
  getPlaybackSpeed: () => number;
  getReplayGainEnabled: () => boolean;
  getWebGraphConnected: () => boolean;
  getCrossfadeCurve: () => 'linear' | 'equalPower';
  getFadeOnPlayPause: () => boolean;
  onRecordPlayHistory: (trackId: string) => void;
  onSaveQueueUndoSnapshot?: (label: string) => void;
  isShuffling: boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  gaplessPlayback: boolean;
  crossfadeSeconds: number;
  stopAfterCurrentTrack: boolean;
  stopAfterCurrentTrackRef: React.RefObject<boolean>;
  setStopAfterCurrentTrack: (value: boolean) => void;
  sortedTracks: () => Track[];
  onClosePlayer: () => void;
  onPauseIptvIfPlaying: () => void;
  hideNotification: (opts?: { reportError?: boolean }) => void;
  updateNotification: (
    state: 'playing' | 'paused',
    elapsedTime?: number,
    trackOverride?: Track | null,
    durationOverride?: number,
  ) => void;
  isNotificationActive: () => boolean;
  resetInterruption: () => void;
  onPersistSessionNow: () => void;
}

export function useMusicPlaybackEngine(params: UseMusicPlaybackEngineParams) {
  const {
    setNotice,
    updateLibrary,
    tracksRef,
    audioContext,
    getSlotHandle,
    getActiveHandle,
    setActiveSlotHandle,
    disconnectSlotSources,
    connectSlotToAudioGraph,
    syncPreampGain,
    getEqualizerSettings,
    getPlayerVolume,
    getPlaybackSpeed,
    getReplayGainEnabled,
    getWebGraphConnected,
    getCrossfadeCurve,
    getFadeOnPlayPause,
    onRecordPlayHistory,
    onSaveQueueUndoSnapshot,
    isShuffling,
    isRepeating,
    isRepeatAll,
    gaplessPlayback,
    crossfadeSeconds,
    stopAfterCurrentTrack,
    stopAfterCurrentTrackRef,
    setStopAfterCurrentTrack,
    sortedTracks,
    onClosePlayer,
    onPauseIptvIfPlaying,
    hideNotification,
    updateNotification,
    isNotificationActive,
    resetInterruption,
    onPersistSessionNow,
  } = params;

  const session = useMusicPlaybackSessionState();
  const seekHoldIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const seekHoldActiveRef = useRef(false);
  const seekHoldPositionRef = useRef(0);

  const listening = useMusicListeningTracker({ updateLibrary, setNotice });

  const handleCrossfadeComplete = useCallback(
    ({ nextTrack, incomingHandle }: { nextTrack: Track; incomingHandle: AudioTagHandle | null }) => {
      session.promoteCrossfadeCompleteState(nextTrack);
      onRecordPlayHistory(nextTrack.id);
      incomingHandle?.setPlaybackRate(getPlaybackSpeed());
      incomingHandle?.play();
      updateNotification('playing', 0, nextTrack, nextTrack.duration ?? 0);
    },
    [getPlaybackSpeed, onRecordPlayHistory, session, updateNotification],
  );

  const crossfade = useMusicCrossfade({
    audioContext,
    getSlotHandle,
    getActiveHandle,
    setActiveSlotHandle,
    getCurrentTrack: session.getCurrentTrack,
    getPlayerVolume,
    getReplayGainEnabled,
    getWebGraphConnected,
    getCrossfadeCurve,
    getPlaybackSpeed,
    getEqualizerSettings,
    syncPreampGain,
    flushPendingListeningSeconds: listening.flushPendingListeningSeconds,
    resetListeningCursor: listening.resetListeningCursor,
    onCrossfadeComplete: handleCrossfadeComplete,
  });

  const { setIncomingTrack, preloadResetVersion } = crossfade;
  const { currentTrack: sessionCurrentTrack, playbackQueue: sessionPlaybackQueue } = session;

  useEffect(() => {
    setActiveSlotHandle(crossfade.activeAudioSlot);
  }, [
    crossfade.activeAudioSlot,
    sessionCurrentTrack?.id,
    crossfade.incomingTrack?.id,
    setActiveSlotHandle,
  ]);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    if (!gaplessPlayback && crossfadeSeconds === 0) {
      timeout = setTimeout(() => setIncomingTrack(null), 0);
    } else if (
      isRepeating ||
      stopAfterCurrentTrack ||
      stopAfterCurrentTrackRef.current ||
      !sessionCurrentTrack
    ) {
      timeout = setTimeout(() => setIncomingTrack(null), 0);
    } else {
      const nextIndex = nextAvailableQueueIndex(
        sessionPlaybackQueue,
        sessionCurrentTrack.id,
        1,
        isRepeatAll,
      );
      const nextTrack = nextIndex >= 0 ? sessionPlaybackQueue[nextIndex] : undefined;
      timeout = setTimeout(
        () => setIncomingTrack(nextTrack?.unavailable !== true ? nextTrack ?? null : null),
        0,
      );
    }
    return () => {
      if (timeout !== null) clearTimeout(timeout);
    };
  }, [
    crossfadeSeconds,
    gaplessPlayback,
    isRepeatAll,
    isRepeating,
    preloadResetVersion,
    sessionCurrentTrack,
    sessionPlaybackQueue,
    setIncomingTrack,
    stopAfterCurrentTrack,
    stopAfterCurrentTrackRef,
  ]);

  const syncActiveTrackSnapshots = useCallback(
    (updatedTracks: Track[]) => {
      const byId = new Map(updatedTracks.map((track) => [track.id, track]));
      let queueChanged = false;
      const nextQueue = session.getPlaybackQueue().map((queuedTrack) => {
        const updated = byId.get(queuedTrack.id);
        if (!updated || updated === queuedTrack) return queuedTrack;
        queueChanged = true;
        return updated;
      });
      if (queueChanged) {
        session.setPlaybackQueueSynced(nextQueue);
      }
      const activeTrack = session.getCurrentTrack();
      if (activeTrack) {
        const updatedActive = byId.get(activeTrack.id);
        if (updatedActive && updatedActive !== activeTrack) {
          const snapshot = session.getPlaybackSnapshot();
          session.setCurrentTrack(updatedActive);
          if (isNotificationActive()) {
            updateNotification(
              snapshot.playing ? 'playing' : 'paused',
              snapshot.currentTime,
              updatedActive,
            );
          }
        }
      }
      crossfade.updateIncomingTrackFromSnapshot(byId);
    },
    [crossfade, isNotificationActive, session, updateNotification],
  );

  const clearSeekHold = useCallback(() => {
    seekHoldActiveRef.current = false;
    if (seekHoldIntervalRef.current !== null) {
      clearInterval(seekHoldIntervalRef.current);
      seekHoldIntervalRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      if (seekHoldIntervalRef.current !== null) {
        clearInterval(seekHoldIntervalRef.current);
      }
    },
    [],
  );

  const clearCurrentPlayback = useCallback(
    (hideNotificationControls = true) => {
      clearSeekHold();
      crossfade.cancelPendingCrossfade();
      resetInterruption();
      stopAndMuteSlots(getSlotHandle);
      disconnectSlotSources();
      listening.resetListeningCursor();
      session.resetSessionTrackState();
      setStopAfterCurrentTrack(false);
      if (hideNotificationControls) {
        hideNotification({ reportError: true });
      }
    },
    [
      clearSeekHold,
      crossfade,
      disconnectSlotSources,
      getSlotHandle,
      hideNotification,
      listening,
      resetInterruption,
      session,
      setStopAfterCurrentTrack,
    ],
  );

  const applyRestoredTrackSession = useCallback(
    (savedTrack: Track, boundedPosition: number) => {
      crossfade.selectSlot('a');
      listening.resetListeningCursor();
      crossfade.clearFlagsOnEnd();
      session.applyRestoredSessionState(savedTrack, boundedPosition);
    },
    [crossfade, listening, session],
  );

  const transport = useMusicTransportControls({
    setNotice,
    updateLibrary,
    tracksRef,
    audioContext,
    getSlotHandle,
    getActiveHandle,
    setActiveSlotHandle,
    getPlayerVolume,
    getPlaybackSpeed,
    getReplayGainEnabled,
    getWebGraphConnected,
    getFadeOnPlayPause,
    onSaveQueueUndoSnapshot,
    isShuffling,
    isRepeating,
    isRepeatAll,
    sortedTracks,
    onPauseIptvIfPlaying,
    updateNotification,
    isNotificationActive,
    crossfade,
    listening,
    playbackPlayingState: session.playback.playing,
    getCurrentTrack: session.getCurrentTrack,
    getPlaybackQueue: session.getPlaybackQueue,
    getCurrentTime: session.getCurrentTime,
    getDuration: session.getDuration,
    isPlaying: session.isPlaying,
    isRestorePlayPending: session.isRestorePlayPending,
    setPlaybackQueueSynced: session.setPlaybackQueueSynced,
    markRestartSameTrack: session.markRestartSameTrack,
    beginNewTrackLoad: session.beginNewTrackLoad,
    markPlaybackResumed: session.markPlaybackResumed,
    markPlaybackPaused: session.markPlaybackPaused,
    applySeekPositionState: session.applySeekPositionState,
  });

  const lifecycle = useMusicAudioLoadAndError({
    setNotice,
    updateLibrary,
    tracksRef,
    audioContext,
    getSlotHandle,
    getActiveHandle,
    connectSlotToAudioGraph,
    getEqualizerSettings,
    getPlayerVolume,
    getPlaybackSpeed,
    getReplayGainEnabled,
    isRepeating,
    isRepeatAll,
    hideNotification,
    updateNotification,
    crossfade,
    listening,
    playTrack: transport.playTrack,
    clearCurrentPlayback,
    setPlaybackQueueSynced: session.setPlaybackQueueSynced,
    getCurrentTrackId: session.getCurrentTrackId,
    getCurrentTrack: session.getCurrentTrack,
    getPlaybackQueue: session.getPlaybackQueue,
    getRestoredPosition: session.getRestoredPosition,
    isRestorePlayPending: session.isRestorePlayPending,
    getPlaybackSnapshot: session.getPlaybackSnapshot,
    setPlaybackPlayingState: session.setPlaybackPlayingState,
    consumeRestoredPosition: session.consumeRestoredPosition,
  });

  const callbacks = useMusicPlaybackCallbacks({
    setNotice,
    updateLibrary,
    getSlotHandle,
    getActiveHandle,
    syncPreampGain,
    getEqualizerSettings,
    getPlayerVolume,
    getPlaybackSpeed,
    getReplayGainEnabled,
    getWebGraphConnected,
    onRecordPlayHistory,
    isRepeating,
    isRepeatAll,
    gaplessPlayback,
    crossfadeSeconds,
    stopAfterCurrentTrackRef,
    setStopAfterCurrentTrack,
    hideNotification,
    updateNotification,
    isNotificationActive,
    isVolumeRampActive: transport.isVolumeRampActive,
    crossfade,
    listening,
    playTrack: transport.playTrack,
    getCurrentTrackId: session.getCurrentTrackId,
    getCurrentTrack: session.getCurrentTrack,
    getPlaybackQueue: session.getPlaybackQueue,
    getRestoredPosition: session.getRestoredPosition,
    getPlaybackSnapshot: session.getPlaybackSnapshot,
    getAbLoopSnapshot: session.getAbLoopSnapshot,
    getLastNotifiedDuration: session.getLastNotifiedDuration,
    getLastRecordedPlayTrack: session.getLastRecordedPlayTrack,
    setLastNotifiedDuration: session.setLastNotifiedDuration,
    setLastRecordedPlayTrack: session.setLastRecordedPlayTrack,
    setPlaybackStatusSnapshot: session.setPlaybackStatusSnapshot,
    setPlaybackDurationState: session.setPlaybackDurationState,
    setPlaybackCurrentTimeState: session.setPlaybackCurrentTimeState,
    setPlaybackPlayingState: session.setPlaybackPlayingState,
    resetAbLoopState: session.resetAbLoopState,
    promoteGaplessTrackState: session.promoteTrackPlayingState,
    completePlaybackAtEnd: session.completePlaybackAtEnd,
  });

  const stopPlayback = useCallback(() => {
    listening.flushPendingListeningSeconds();
    const activeTrack = session.getCurrentTrack();
    const currentTime = session.getCurrentTime();
    if (activeTrack?.rememberPosition && currentTime > 0) {
      saveTrackResumePosition(updateLibrary, activeTrack.id, currentTime);
    }
    clearCurrentPlayback(true);
    onClosePlayer();
    onPersistSessionNow();
    setNotice('Playback stopped.');
  }, [clearCurrentPlayback, listening, onClosePlayer, onPersistSessionNow, session, setNotice, updateLibrary]);

  const handleSkipPressIn = useCallback(() => {
    seekHoldActiveRef.current = false;
  }, []);

  const handleSkipPress = useCallback(
    (direction: 1 | -1) => {
      if (seekHoldActiveRef.current) {
        seekHoldActiveRef.current = false;
        return;
      }
      transport.moveTrack(direction);
    },
    [transport],
  );

  const stopSeeking = useCallback(() => {
    clearSeekHold();
  }, [clearSeekHold]);

  const startSeeking = useCallback(
    (direction: 1 | -1) => {
      stopSeeking();
      seekHoldActiveRef.current = true;
      seekHoldPositionRef.current = session.getCurrentTime();
      const seekByStep = () => {
        const duration = session.getDuration();
        if (duration <= 0) return;
        seekHoldPositionRef.current = Math.max(
          0,
          Math.min(seekHoldPositionRef.current + direction * 5, duration),
        );
        transport.seekTo(seekHoldPositionRef.current);
      };
      seekByStep();
      seekHoldIntervalRef.current = setInterval(seekByStep, 500);
    },
    [session, stopSeeking, transport],
  );

  const handleSleepTimerExpirePlayback = useCallback(() => {
    listening.flushPendingListeningSeconds();
    crossfade.cancelPendingCrossfade();
    try {
      crossfade.pauseInactiveSlot();
      const activeHandle = getActiveHandle();
      activeHandle?.pause();
      activeHandle?.setVolume(
        effectiveTrackVolume(
          getPlayerVolume(),
          session.getCurrentTrack(),
          getReplayGainEnabled(),
          getWebGraphConnected(),
        ),
      );
    } catch {
      // Sleep timer transport cleanup is best-effort.
    }
    session.setPlaybackPlayingState(false);
    hideNotification({ reportError: true });
  }, [
    crossfade,
    getActiveHandle,
    getPlayerVolume,
    getReplayGainEnabled,
    getWebGraphConnected,
    hideNotification,
    listening,
    session,
  ]);

  const handleNotificationDismissPlayback = useCallback(() => {
    listening.flushPendingListeningSeconds();
    crossfade.cancelPendingCrossfade();
    try {
      crossfade.pauseInactiveSlot();
      getActiveHandle()?.pause();
    } catch {
      // Notification dismiss cleanup is best-effort.
    }
    listening.resetListeningCursor();
    session.markDismissStopped();
    onPersistSessionNow();
    hideNotification({ reportError: true });
  }, [crossfade, getActiveHandle, hideNotification, listening, onPersistSessionNow, session]);

  const pauseForBackgroundTransition = useCallback(() => {
    listening.flushPendingListeningSeconds();
    onPersistSessionNow();
    listening.pauseListeningCursor();
  }, [listening, onPersistSessionNow]);

  return {
    currentTrack: session.currentTrack,
    setCurrentTrack: session.setCurrentTrack,
    currentTrackIdRef: session.currentTrackIdRef,
    currentTrackRef: session.currentTrackRef,
    playbackQueue: session.playbackQueue,
    playbackQueueRef: session.playbackQueueRef,
    restoredPositionRef: session.restoredPositionRef,
    restorePlayOnLoadRef: session.restorePlayOnLoadRef,
    playback: session.playback,
    setPlayback: session.setPlayback,
    playbackCurrentTimeRef: session.playbackCurrentTimeRef,
    playbackDurationRef: session.playbackDurationRef,
    playbackPlayingRef: session.playbackPlayingRef,
    seekHoldActiveRef,
    handleSkipPress,
    handleSkipPressIn,
    abLoop: session.abLoop,
    setAbLoop: session.setAbLoop,
    activeAudioSlot: crossfade.activeAudioSlot,
    incomingTrack: crossfade.incomingTrack,
    incomingTrackRef: crossfade.incomingTrackRef,
    cancelPendingCrossfade: crossfade.cancelPendingCrossfade,
    resetActiveCrossfade: crossfade.resetActiveCrossfade,
    flushPendingListeningSeconds: listening.flushPendingListeningSeconds,
    setPlaybackQueueSynced: session.setPlaybackQueueSynced,
    reconcileQueueIds: session.reconcileQueueIds,
    syncActiveTrackSnapshots,
    clearCurrentPlayback,
    applyRestoredTrackSession,
    clearExpiredRestorePosition: session.clearExpiredRestorePosition,
    playTrack: transport.playTrack,
    moveTrack: transport.moveTrack,
    resumeActivePlayback: transport.resumeActivePlayback,
    pauseActivePlayback: transport.pauseActivePlayback,
    stopPlayback,
    togglePlayback: transport.togglePlayback,
    seekTo: transport.seekTo,
    startSeeking,
    stopSeeking,
    onAudioStatus: callbacks.onAudioStatus,
    onAudioLoad: lifecycle.onAudioLoad,
    onAudioError: lifecycle.onAudioError,
    onAudioPlay: callbacks.onAudioPlay,
    onAudioPause: callbacks.onAudioPause,
    onAudioEnded: callbacks.onAudioEnded,
    handleSleepTimerExpirePlayback,
    handleNotificationDismissPlayback,
    pauseForBackgroundTransition,
  };
}
