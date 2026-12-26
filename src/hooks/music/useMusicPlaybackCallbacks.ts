import { useCallback, useRef } from 'react';
import { type AudioTagHandle } from 'react-native-audio-api';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import { monotonicWallTime, normalizeAbLoopBounds } from '../../utils/music/musicUtils';
import {
  applySafeTrackVolume,
  recordTrackCompletion,
  recordTrackPlayStart,
  saveTrackResumePosition,
} from '../../utils/music/playbackHelpers';
import {
  nextAvailableQueueIndex,
  shouldDeferZeroStatusDuringRestore,
} from '../../utils/music/playbackState';
import { type useMusicCrossfade } from './useMusicCrossfade';
import { type useMusicListeningTracker } from './useMusicListeningTracker';

interface UseMusicPlaybackCallbacksParams {
  setNotice: (message: string) => void;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null;
  getActiveHandle: () => AudioTagHandle | null;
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
  onRecordPlayHistory: (trackId: string) => void;
  isRepeating: boolean;
  isRepeatAll: boolean;
  gaplessPlayback: boolean;
  crossfadeSeconds: number;
  stopAfterCurrentTrackRef: React.RefObject<boolean>;
  setStopAfterCurrentTrack: (value: boolean) => void;
  hideNotification: (opts?: { reportError?: boolean }) => void;
  updateNotification: (
    state: 'playing' | 'paused',
    elapsedTime?: number,
    trackOverride?: Track | null,
    durationOverride?: number,
  ) => void;
  isNotificationActive: () => boolean;
  isVolumeRampActive: () => boolean;
  crossfade: ReturnType<typeof useMusicCrossfade>;
  listening: ReturnType<typeof useMusicListeningTracker>;
  playTrack: (
    track: Track,
    queue?: Track[],
    opts?: { preserveRestore?: boolean },
  ) => void;
  getCurrentTrackId: () => string | null;
  getCurrentTrack: () => Track | null;
  getPlaybackQueue: () => Track[];
  getRestoredPosition: () => number | null;
  getPlaybackSnapshot: () => { currentTime: number; duration: number; playing: boolean };
  getAbLoopSnapshot: () => { a: number | null; b: number | null };
  getLastNotifiedDuration: () => number;
  getLastRecordedPlayTrack: () => string | null;
  setLastNotifiedDuration: (duration: number) => void;
  setLastRecordedPlayTrack: (trackId: string | null) => void;
  setPlaybackStatusSnapshot: (status: {
    currentTime: number;
    duration: number;
    playing: boolean;
  }) => void;
  setPlaybackDurationState: (duration: number) => void;
  setPlaybackCurrentTimeState: (currentTime: number) => void;
  setPlaybackPlayingState: (playing: boolean) => void;
  resetAbLoopState: () => void;
  promoteGaplessTrackState: (nextTrack: Track) => void;
  completePlaybackAtEnd: () => void;
}

/** Handles runtime audio status updates, play/pause transitions, and end-of-track transitions. */
export function useMusicPlaybackCallbacks({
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
  isVolumeRampActive,
  crossfade,
  listening,
  playTrack,
  getCurrentTrackId,
  getCurrentTrack,
  getPlaybackQueue,
  getRestoredPosition,
  getPlaybackSnapshot,
  getAbLoopSnapshot,
  getLastNotifiedDuration,
  getLastRecordedPlayTrack,
  setLastNotifiedDuration,
  setLastRecordedPlayTrack,
  setPlaybackStatusSnapshot,
  setPlaybackDurationState,
  setPlaybackCurrentTimeState,
  setPlaybackPlayingState,
  resetAbLoopState,
  promoteGaplessTrackState,
  completePlaybackAtEnd,
}: UseMusicPlaybackCallbacksParams) {
  const lastAbLoopSeekAtRef = useRef(0);

  const onAudioStatus = useCallback(
    (
      trackId: string,
      status: { currentTime: number; duration: number; playing: boolean },
    ) => {
      if (getCurrentTrackId() !== trackId) return;
      const snapshot = getPlaybackSnapshot();
      if (shouldDeferZeroStatusDuringRestore(getRestoredPosition(), status)) {
        if (status.duration > 0 && snapshot.duration !== status.duration) {
          setPlaybackDurationState(status.duration);
        }
        return;
      }
      if (
        snapshot.currentTime !== status.currentTime ||
        snapshot.duration !== status.duration ||
        snapshot.playing !== status.playing
      ) {
        setPlaybackStatusSnapshot(status);
      }
      if (
        status.playing &&
        status.duration > 0 &&
        isNotificationActive() &&
        Math.abs(status.duration - getLastNotifiedDuration()) >= 1
      ) {
        setLastNotifiedDuration(status.duration);
        updateNotification('playing', status.currentTime, getCurrentTrack(), status.duration);
      }
      if (!status.playing) {
        if (crossfade.isCrossfadeBusy()) {
          crossfade.cancelPendingCrossfade();
        } else {
          crossfade.pauseInactiveSlot();
        }
        applySafeTrackVolume(
          getActiveHandle(),
          getPlayerVolume(),
          getCurrentTrack(),
          getReplayGainEnabled(),
        );
      }
      if (status.playing && status.duration > 0) {
        const abSnapshot = getAbLoopSnapshot();
        const abBounds = normalizeAbLoopBounds(abSnapshot.a, abSnapshot.b, status.duration);
        if (
          abBounds &&
          status.currentTime >= abBounds.b &&
          monotonicWallTime() - lastAbLoopSeekAtRef.current >= 350
        ) {
          lastAbLoopSeekAtRef.current = monotonicWallTime();
          try {
            listening.flushPendingListeningSeconds();
            setPlaybackCurrentTimeState(abBounds.a);
            listening.syncListeningCursorAfterAbSeek(abBounds.a);
            getActiveHandle()?.seekToTime(abBounds.a);
            updateNotification('playing', abBounds.a, getCurrentTrack(), status.duration);
          } catch {
            // A-B loop seek is best-effort.
          }
          return;
        }
        listening.recordListeningStep(trackId, status.currentTime, status.duration);

        const activeOutroTrim = Math.min(
          4,
          Math.max(0, getCurrentTrack()?.aiProfile?.outroSilenceSec ?? 0),
        );
        const triggerWindowSec =
          crossfadeSeconds > 0
            ? Math.min(status.duration * 0.5, crossfadeSeconds + activeOutroTrim)
            : 0;
        if (
          crossfadeSeconds > 0 &&
          !crossfade.isCrossfadeTriggered() &&
          status.duration - status.currentTime <= triggerWindowSec &&
          !isRepeating &&
          !stopAfterCurrentTrackRef.current &&
          !abBounds
        ) {
          crossfade.startCrossfadeToNextTrack({
            trackId,
            queue: getPlaybackQueue(),
            isRepeatAll,
            crossfadeSeconds,
            getCurrentTrackId,
          });
        }
      }
    },
    [
      crossfade,
      crossfadeSeconds,
      getAbLoopSnapshot,
      getActiveHandle,
      getCurrentTrack,
      getCurrentTrackId,
      getLastNotifiedDuration,
      getPlaybackQueue,
      getPlaybackSnapshot,
      getPlayerVolume,
      getReplayGainEnabled,
      getRestoredPosition,
      isNotificationActive,
      isRepeatAll,
      isRepeating,
      listening,
      setLastNotifiedDuration,
      setPlaybackCurrentTimeState,
      setPlaybackDurationState,
      setPlaybackStatusSnapshot,
      stopAfterCurrentTrackRef,
      updateNotification,
    ],
  );

  const onAudioPlay = useCallback(
    (trackId: string) => {
      if (getCurrentTrackId() !== trackId) return;
      if (!crossfade.hasActiveCrossfadeTimer() && !isVolumeRampActive()) {
        applySafeTrackVolume(
          getActiveHandle(),
          getPlayerVolume(),
          getCurrentTrack(),
          getReplayGainEnabled(),
          getWebGraphConnected(),
        );
      }
      setPlaybackPlayingState(true);
      if (getLastRecordedPlayTrack() !== trackId) {
        setLastRecordedPlayTrack(trackId);
        recordTrackPlayStart(updateLibrary, trackId, setNotice);
        onRecordPlayHistory(trackId);
      }
      updateNotification('playing', getPlaybackSnapshot().currentTime, getCurrentTrack());
    },
    [
      crossfade,
      getActiveHandle,
      getCurrentTrack,
      getCurrentTrackId,
      getLastRecordedPlayTrack,
      getPlaybackSnapshot,
      getPlayerVolume,
      getReplayGainEnabled,
      getWebGraphConnected,
      isVolumeRampActive,
      onRecordPlayHistory,
      setLastRecordedPlayTrack,
      setNotice,
      setPlaybackPlayingState,
      updateLibrary,
      updateNotification,
    ],
  );

  const onAudioPause = useCallback(
    (trackId: string) => {
      if (getCurrentTrackId() !== trackId) return;
      listening.flushPendingListeningSeconds();
      const snapshot = getPlaybackSnapshot();
      const activeTrack = getCurrentTrack();
      if (activeTrack?.rememberPosition && snapshot.currentTime > 0) {
        saveTrackResumePosition(updateLibrary, trackId, snapshot.currentTime);
      }
      listening.pauseListeningCursor();
      setPlaybackPlayingState(false);
      if (isNotificationActive()) {
        updateNotification('paused', snapshot.currentTime, activeTrack);
      }
    },
    [
      getCurrentTrack,
      getCurrentTrackId,
      getPlaybackSnapshot,
      isNotificationActive,
      listening,
      setPlaybackPlayingState,
      updateLibrary,
      updateNotification,
    ],
  );

  const onAudioEnded = useCallback(
    (trackId: string) => {
      if (getCurrentTrackId() !== trackId) return;
      if (isRepeating) return;
      const currentSlot = crossfade.getActiveAudioSlotSnapshot();
      const nextIncomingTrack = crossfade.getIncomingTrackSnapshot();
      const wasCrossfadeInProgress =
        crossfade.isCrossfadeTriggered() || crossfade.isCrossfadeIncomingActive();
      listening.flushPendingListeningSeconds();
      recordTrackCompletion(updateLibrary, trackId, setNotice);
      crossfade.clearFlagsOnEnd();
      listening.resetListeningCursor();
      setPlaybackPlayingState(false);
      if (stopAfterCurrentTrackRef.current) {
        crossfade.pauseInactiveSlot();
        applySafeTrackVolume(
          getActiveHandle(),
          getPlayerVolume(),
          getCurrentTrack(),
          getReplayGainEnabled(),
        );
        setStopAfterCurrentTrack(false);
        completePlaybackAtEnd();
        setNotice('Playback stopped after the current song.');
        hideNotification({ reportError: true });
        return;
      }
      resetAbLoopState();
      if (wasCrossfadeInProgress && nextIncomingTrack && nextIncomingTrack.unavailable !== true) {
        const incomingSlot = currentSlot === 'a' ? 'b' : 'a';
        const incomingHandle = getSlotHandle(incomingSlot);
        const outgoingHandle = getSlotHandle(currentSlot);
        try {
          outgoingHandle?.pause();
          outgoingHandle?.setVolume(0);
        } catch {
          // Outgoing slot cleanup is best-effort.
        }
        promoteGaplessTrackState(nextIncomingTrack);
        crossfade.promoteIncomingSlot(incomingSlot);
        syncPreampGain(nextIncomingTrack, getReplayGainEnabled(), getEqualizerSettings());
        incomingHandle?.setVolume(
          effectiveTrackVolume(
            getPlayerVolume(),
            nextIncomingTrack,
            getReplayGainEnabled(),
            getWebGraphConnected(),
          ),
        );
        incomingHandle?.setPlaybackRate(getPlaybackSpeed());
        incomingHandle?.play();
        setLastRecordedPlayTrack(nextIncomingTrack.id);
        recordTrackPlayStart(updateLibrary, nextIncomingTrack.id, setNotice);
        onRecordPlayHistory(nextIncomingTrack.id);
        updateNotification('playing', 0, nextIncomingTrack, nextIncomingTrack.duration ?? 0);
        return;
      }
      crossfade.pauseInactiveSlot();
      applySafeTrackVolume(
        getActiveHandle(),
        getPlayerVolume(),
        getCurrentTrack(),
        getReplayGainEnabled(),
      );
      if (gaplessPlayback && nextIncomingTrack && nextIncomingTrack.unavailable !== true) {
        const incomingSlot = currentSlot === 'a' ? 'b' : 'a';
        const incomingHandle = getSlotHandle(incomingSlot);
        promoteGaplessTrackState(nextIncomingTrack);
        crossfade.promoteIncomingSlot(incomingSlot);
        syncPreampGain(nextIncomingTrack, getReplayGainEnabled(), getEqualizerSettings());
        try {
          incomingHandle?.seekToTime(0);
        } catch {
          // Rewinding the preloaded gapless slot is best-effort.
        }
        incomingHandle?.setVolume(
          effectiveTrackVolume(
            getPlayerVolume(),
            nextIncomingTrack,
            getReplayGainEnabled(),
            getWebGraphConnected(),
          ),
        );
        incomingHandle?.setPlaybackRate(getPlaybackSpeed());
        incomingHandle?.play();
        setLastRecordedPlayTrack(nextIncomingTrack.id);
        recordTrackPlayStart(updateLibrary, nextIncomingTrack.id, setNotice);
        onRecordPlayHistory(nextIncomingTrack.id);
        updateNotification('playing', 0, nextIncomingTrack, nextIncomingTrack.duration ?? 0);
        return;
      }
      const queue = getPlaybackQueue();
      const nextIndex = nextAvailableQueueIndex(queue, trackId, 1, isRepeatAll);
      if (nextIndex >= 0) {
        playTrack(queue[nextIndex]);
      } else {
        completePlaybackAtEnd();
        hideNotification({ reportError: true });
      }
    },
    [
      completePlaybackAtEnd,
      crossfade,
      gaplessPlayback,
      getActiveHandle,
      getCurrentTrack,
      getCurrentTrackId,
      getEqualizerSettings,
      getPlaybackQueue,
      getPlaybackSpeed,
      getPlayerVolume,
      getReplayGainEnabled,
      getSlotHandle,
      getWebGraphConnected,
      hideNotification,
      isRepeatAll,
      isRepeating,
      listening,
      onRecordPlayHistory,
      playTrack,
      promoteGaplessTrackState,
      resetAbLoopState,
      setLastRecordedPlayTrack,
      setNotice,
      setPlaybackPlayingState,
      setStopAfterCurrentTrack,
      stopAfterCurrentTrackRef,
      syncPreampGain,
      updateLibrary,
      updateNotification,
    ],
  );

  return {
    onAudioStatus,
    onAudioPlay,
    onAudioPause,
    onAudioEnded,
  };
}
