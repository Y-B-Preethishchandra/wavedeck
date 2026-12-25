import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { AudioManager, type AudioContext, type AudioTagHandle } from 'react-native-audio-api';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import { errorMessage, shuffleTracks } from '../../utils/music/musicUtils';
import { recordTrackSkipStat, saveTrackResumePosition } from '../../utils/music/playbackHelpers';
import {
  nextAvailableQueueIndex,
  resumeAndPlayWithAudioContext,
} from '../../utils/music/playbackState';
import reviewHelpers from '../../utils/reviewHelpers.cjs';
import { type useMusicCrossfade } from './useMusicCrossfade';
import { type useMusicListeningTracker } from './useMusicListeningTracker';

interface UseMusicTransportControlsParams {
  setNotice: (message: string) => void;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  tracksRef: React.RefObject<Track[]>;
  audioContext: AudioContext | null;
  getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null;
  getActiveHandle: () => AudioTagHandle | null;
  setActiveSlotHandle: (slot: 'a' | 'b') => void;
  getPlayerVolume: () => number;
  getPlaybackSpeed: () => number;
  getReplayGainEnabled: () => boolean;
  isShuffling: boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  sortedTracks: () => Track[];
  onPauseIptvIfPlaying: () => void;
  updateNotification: (
    state: 'playing' | 'paused',
    elapsedTime?: number,
    trackOverride?: Track | null,
    durationOverride?: number,
  ) => void;
  isNotificationActive: () => boolean;
  crossfade: ReturnType<typeof useMusicCrossfade>;
  listening: ReturnType<typeof useMusicListeningTracker>;
  playbackPlayingState: boolean;
  getCurrentTrack: () => Track | null;
  getPlaybackQueue: () => Track[];
  getCurrentTime: () => number;
  getDuration: () => number;
  isPlaying: () => boolean;
  isRestorePlayPending: () => boolean;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  markRestartSameTrack: () => void;
  beginNewTrackLoad: (
    track: Track,
    restore: {
      preserveRestore: boolean;
      restoredPosition: number | null;
      restorePlayOnLoad: boolean;
    },
  ) => void;
  markPlaybackResumed: () => void;
  markPlaybackPaused: () => void;
  applySeekPositionState: (clampedPosition: number) => void;
}

/** Provides play, skip, toggle, resume/pause, and seek actions for the music player. */
export function useMusicTransportControls({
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
  isShuffling,
  isRepeating,
  isRepeatAll,
  sortedTracks: getSortedTracks,
  onPauseIptvIfPlaying,
  updateNotification,
  isNotificationActive,
  crossfade,
  listening,
  playbackPlayingState,
  getCurrentTrack,
  getPlaybackQueue,
  getCurrentTime,
  getDuration,
  isPlaying,
  isRestorePlayPending,
  setPlaybackQueueSynced,
  markRestartSameTrack,
  beginNewTrackLoad,
  markPlaybackResumed,
  markPlaybackPaused,
  applySeekPositionState,
}: UseMusicTransportControlsParams) {
  const playCommandGenerationRef = useRef(0);

  const playTrack = useCallback(
    (
      track: Track,
      queue?: Track[],
      {
        preserveRestore = false,
        initialPositionSec,
      }: { preserveRestore?: boolean; initialPositionSec?: number } = {},
    ) => {
      if (track.unavailable === true) {
        setNotice('This track is unavailable. Restore source access or rescan the folder.');
        return;
      }
      listening.flushPendingListeningSeconds();
      const activeTrack = getCurrentTrack();
      const currentTime = getCurrentTime();
      if (activeTrack?.rememberPosition && currentTime > 0 && activeTrack.id !== track.id) {
        saveTrackResumePosition(updateLibrary, activeTrack.id, currentTime);
      }
      onPauseIptvIfPlaying();
      crossfade.cancelPendingCrossfade();
      if (queue) {
        const availableTracks = queue.filter((item) => item.id !== track.id);
        setPlaybackQueueSynced(
          isShuffling
            ? [track, ...shuffleTracks(availableTracks)]
            : queue.some((item) => item.id === track.id)
              ? queue
              : [track, ...queue],
        );
      }
      if (activeTrack?.id === track.id) {
        const currentSlot = crossfade.getActiveAudioSlotSnapshot();
        const activeHandle = getSlotHandle(currentSlot);
        const inactiveHandle = getSlotHandle(currentSlot === 'a' ? 'b' : 'a');
        const commandGeneration = ++playCommandGenerationRef.current;
        setActiveSlotHandle(currentSlot);
        markRestartSameTrack();
        try {
          inactiveHandle?.pause();
          inactiveHandle?.setVolume(0);
          if (Platform.OS === 'android') {
            AudioManager.observeAudioInterruptions(true);
          }
          void resumeAndPlayWithAudioContext({
            audioContext,
            isResumablePlatform: Platform.OS !== 'web',
            shouldCancel: () =>
              commandGeneration !== playCommandGenerationRef.current ||
              getCurrentTrack()?.id !== track.id,
            startPlayback: () => {
              const targetHandle =
                getSlotHandle(crossfade.getActiveAudioSlotSnapshot()) ?? activeHandle;
              targetHandle?.setPlaybackRate(getPlaybackSpeed());
              targetHandle?.setVolume(
                effectiveTrackVolume(getPlayerVolume(), track, getReplayGainEnabled()),
              );
              targetHandle?.seekToTime(0);
              targetHandle?.play();
              updateNotification('playing', 0, track);
            },
          }).catch((error: unknown) => {
            setNotice(`Could not restart this song: ${errorMessage(error)}`);
          });
        } catch (error) {
          setNotice(`Could not restart this song: ${errorMessage(error)}`);
        }
        return;
      }

      let restoredPosition: number | null = null;
      let restorePlayOnLoad = false;
      if (initialPositionSec !== undefined) {
        restoredPosition = Math.max(0, initialPositionSec);
        restorePlayOnLoad = true;
      } else if (!preserveRestore) {
        if (
          track.rememberPosition &&
          typeof track.resumePosition === 'number' &&
          track.resumePosition > 1 &&
          (!track.duration || track.resumePosition < track.duration - 2)
        ) {
          restoredPosition = track.resumePosition;
          restorePlayOnLoad = true;
        }
      }

      playCommandGenerationRef.current += 1;
      crossfade.selectSlot('a');
      setActiveSlotHandle('a');
      if (Platform.OS === 'android') {
        AudioManager.observeAudioInterruptions(true);
      }
      if (Platform.OS !== 'web' && audioContext && audioContext.state !== 'closed') {
        void audioContext.resume().catch(() => undefined);
      }
      try {
        getSlotHandle('b')?.pause();
        getSlotHandle('b')?.setVolume(0);
        getSlotHandle('a')?.setVolume(
          effectiveTrackVolume(getPlayerVolume(), track, getReplayGainEnabled()),
        );
      } catch {
        // Slot cleanup is best-effort.
      }
      listening.resetListeningCursor();
      beginNewTrackLoad(track, { preserveRestore, restoredPosition, restorePlayOnLoad });
      setNotice('');
    },
    [
      audioContext,
      beginNewTrackLoad,
      crossfade,
      getCurrentTime,
      getCurrentTrack,
      getPlaybackSpeed,
      getPlayerVolume,
      getReplayGainEnabled,
      getSlotHandle,
      isShuffling,
      listening,
      markRestartSameTrack,
      onPauseIptvIfPlaying,
      setActiveSlotHandle,
      setNotice,
      setPlaybackQueueSynced,
      updateLibrary,
      updateNotification,
    ],
  );

  const moveTrack = useCallback(
    (direction: 1 | -1, recordSkip = true) => {
      const queue = getPlaybackQueue();
      if (queue.length === 0) return;
      const activeTrack = getCurrentTrack();
      const nextIndex = nextAvailableQueueIndex(queue, activeTrack?.id, direction, isRepeatAll);
      if (nextIndex < 0) return;
      if (recordSkip && activeTrack && !isRepeating) {
        recordTrackSkipStat(updateLibrary, activeTrack.id, setNotice);
      }
      playTrack(queue[nextIndex]);
    },
    [getCurrentTrack, getPlaybackQueue, isRepeatAll, isRepeating, playTrack, setNotice, updateLibrary],
  );

  const resumeActivePlayback = useCallback(
    (activeTrack: Track | null) => {
      if (!activeTrack) return;
      onPauseIptvIfPlaying();
      const commandGeneration = ++playCommandGenerationRef.current;
      const targetTrackId = activeTrack.id;
      if (Platform.OS === 'android') {
        AudioManager.observeAudioInterruptions(true);
      }
      markPlaybackResumed();
      void resumeAndPlayWithAudioContext({
        audioContext,
        isResumablePlatform: Platform.OS !== 'web',
        shouldCancel: () =>
          commandGeneration !== playCommandGenerationRef.current ||
          getCurrentTrack()?.id !== targetTrackId,
        startPlayback: () => {
          const handle = getActiveHandle();
          handle?.setPlaybackRate(getPlaybackSpeed());
          if (!crossfade.hasActiveCrossfadeTimer()) {
            handle?.setVolume(
              effectiveTrackVolume(getPlayerVolume(), activeTrack, getReplayGainEnabled()),
            );
          }
          handle?.play();
          updateNotification('playing', getCurrentTime(), activeTrack);
        },
      }).catch((error: unknown) => {
        if (commandGeneration === playCommandGenerationRef.current) {
          markPlaybackPaused();
        }
        setNotice(`Could not start audio playback: ${errorMessage(error)}`);
      });
    },
    [
      audioContext,
      crossfade,
      getActiveHandle,
      getCurrentTime,
      getCurrentTrack,
      getPlaybackSpeed,
      getPlayerVolume,
      getReplayGainEnabled,
      markPlaybackPaused,
      markPlaybackResumed,
      onPauseIptvIfPlaying,
      setNotice,
      updateNotification,
    ],
  );

  const pauseActivePlayback = useCallback(() => {
    playCommandGenerationRef.current += 1;
    if (crossfade.isCrossfadeBusy()) {
      crossfade.cancelPendingCrossfade();
    } else {
      crossfade.pauseInactiveSlot();
    }
    markPlaybackPaused();
    try {
      getActiveHandle()?.pause();
    } catch {
      // Pausing active playback is best-effort if the handle rejects it.
    }
    updateNotification('paused', getCurrentTime());
  }, [crossfade, getActiveHandle, getCurrentTime, markPlaybackPaused, updateNotification]);

  const togglePlayback = useCallback(() => {
    const activeTrack = getCurrentTrack();
    if (!activeTrack) {
      const sorted = getSortedTracks();
      const existingQueue = getPlaybackQueue();
      const rawQueue =
        isShuffling && existingQueue.length > 0
          ? existingQueue
          : sorted.length > 0
            ? sorted
            : tracksRef.current;
      const queue = reviewHelpers.filterAvailableTracks(rawQueue) as Track[];
      if (queue[0]) playTrack(queue[0], queue);
      return;
    }
    if (playbackPlayingState || isRestorePlayPending()) {
      pauseActivePlayback();
    } else {
      resumeActivePlayback(activeTrack);
    }
  }, [
    getCurrentTrack,
    getPlaybackQueue,
    getSortedTracks,
    isRestorePlayPending,
    isShuffling,
    pauseActivePlayback,
    playTrack,
    playbackPlayingState,
    resumeActivePlayback,
    tracksRef,
  ]);

  const seekTo = useCallback(
    (position: number) => {
      try {
        const duration = getDuration();
        const clampedPosition = Number.isFinite(position)
          ? Math.max(0, duration > 0 ? Math.min(position, duration) : position)
          : 0;
        listening.flushPendingListeningSeconds();
        if (crossfade.isCrossfadeBusy()) {
          crossfade.cancelPendingCrossfade();
          getActiveHandle()?.setVolume(
            effectiveTrackVolume(getPlayerVolume(), getCurrentTrack(), getReplayGainEnabled()),
          );
        }
        applySeekPositionState(clampedPosition);
        getActiveHandle()?.seekToTime(clampedPosition);
        if (isNotificationActive()) {
          updateNotification(isPlaying() ? 'playing' : 'paused', clampedPosition);
        }
      } catch (error) {
        setNotice(`Could not change playback position: ${errorMessage(error)}`);
      }
    },
    [
      applySeekPositionState,
      crossfade,
      getActiveHandle,
      getCurrentTrack,
      getDuration,
      getPlayerVolume,
      getReplayGainEnabled,
      isNotificationActive,
      isPlaying,
      listening,
      setNotice,
      updateNotification,
    ],
  );

  return {
    playTrack,
    moveTrack,
    resumeActivePlayback,
    pauseActivePlayback,
    togglePlayback,
    seekTo,
  };
}
