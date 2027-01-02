import { useCallback } from 'react';
import { Platform } from 'react-native';
import { AudioManager, type AudioContext, type AudioTagHandle } from 'react-native-audio-api';
import { computeSmartCrossfadeParams } from '../../services/musicAi/musicAiRecommendations';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import { errorMessage } from '../../utils/music/musicUtils';
import {
  formatUnavailableReason,
  markTrackUnavailable,
  stopAndMuteSlots,
} from '../../utils/music/playbackHelpers';
import {
  resolveErrorFallbackQueue,
  resumeAndPlayWithAudioContext,
} from '../../utils/music/playbackState';
import reviewHelpers from '../../utils/reviewHelpers.cjs';
import { type useMusicCrossfade } from './useMusicCrossfade';
import { type useMusicListeningTracker } from './useMusicListeningTracker';

interface UseMusicAudioLoadAndErrorParams {
  setNotice: (message: string) => void;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  tracksRef: React.RefObject<Track[]>;
  audioContext: AudioContext | null;
  getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null;
  getActiveHandle: () => AudioTagHandle | null;
  connectSlotToAudioGraph: (params: {
    element: AudioTagHandle;
    slot: 'a' | 'b';
    isActiveSlot: boolean;
    activeTrack: Track | null;
    incomingTrack: Track | null;
    replayGainEnabled: boolean;
    eqSettings: EqualizerSettings;
  }) => void;
  getEqualizerSettings: () => EqualizerSettings;
  getPlayerVolume: () => number;
  getPlaybackSpeed: () => number;
  getReplayGainEnabled: () => boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  hideNotification: (opts?: { reportError?: boolean }) => void;
  updateNotification: (
    state: 'playing' | 'paused',
    elapsedTime?: number,
    trackOverride?: Track | null,
    durationOverride?: number,
  ) => void;
  crossfade: ReturnType<typeof useMusicCrossfade>;
  listening: ReturnType<typeof useMusicListeningTracker>;
  playTrack: (
    track: Track,
    queue?: Track[],
    opts?: { preserveRestore?: boolean },
  ) => void;
  clearCurrentPlayback: (hideNotificationControls?: boolean) => void;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  getCurrentTrackId: () => string | null;
  getCurrentTrack: () => Track | null;
  getPlaybackQueue: () => Track[];
  getRestoredPosition: () => number | null;
  isRestorePlayPending: () => boolean;
  getPlaybackSnapshot: () => { currentTime: number; duration: number; playing: boolean };
  setPlaybackPlayingState: (playing: boolean) => void;
  consumeRestoredPosition: (restoredPosition: number, shouldStartPlaying: boolean) => void;
}

/** Handles audio slot load/graph wiring and playback error recovery/fallback. */
export function useMusicAudioLoadAndError({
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
  playTrack,
  clearCurrentPlayback,
  setPlaybackQueueSynced,
  getCurrentTrackId,
  getCurrentTrack,
  getPlaybackQueue,
  getRestoredPosition,
  isRestorePlayPending,
  getPlaybackSnapshot,
  setPlaybackPlayingState,
  consumeRestoredPosition,
}: UseMusicAudioLoadAndErrorParams) {
  const onAudioLoad = useCallback(
    (trackId: string, slot: 'a' | 'b') => {
      const isActiveSlot = slot === crossfade.getActiveAudioSlotSnapshot();
      if (isActiveSlot && getCurrentTrackId() !== trackId) return;
      if (!isActiveSlot && !crossfade.isSlotPreloadingTrack(trackId)) return;
      const element = getSlotHandle(slot);
      if (!element) {
        setNotice('The audio player did not initialize correctly.');
        return;
      }
      if (!isActiveSlot) {
        crossfade.markIncomingSlotLoaded(trackId);
      }
      const restoredPositionValue = isActiveSlot ? getRestoredPosition() : null;
      let shouldStartPlayback = true;
      if (isActiveSlot && restoredPositionValue !== null) {
        const shouldAutoPlay = isRestorePlayPending();
        consumeRestoredPosition(restoredPositionValue, shouldAutoPlay);
        try {
          element.seekToTime(restoredPositionValue);
        } catch {
          // Restored playback position is best-effort.
        }
        if (!shouldAutoPlay) {
          shouldStartPlayback = false;
          try {
            element.pause();
          } catch {
            // Paused restoration is best-effort if the platform handle rejects it.
          }
          updateNotification('paused', restoredPositionValue, getCurrentTrack());
        }
      }

      try {
        const speed = getPlaybackSpeed();
        const volume = getPlayerVolume();
        const replayGain = getReplayGainEnabled();
        if (Platform.OS === 'web') {
          element.setPlaybackRate(speed);
          if (audioContext) {
            try {
              connectSlotToAudioGraph({
                element,
                slot,
                isActiveSlot,
                activeTrack: getCurrentTrack(),
                incomingTrack: crossfade.getIncomingTrackSnapshot(),
                replayGainEnabled: replayGain,
                eqSettings: getEqualizerSettings(),
              });
              if (audioContext.state === 'suspended') {
                void audioContext.resume().catch(() => undefined);
              }
            } catch {
              // Graceful fallback to raw <audio> element playback on restricted/legacy browsers.
            }
          }
          const targetTrack = isActiveSlot
            ? getCurrentTrack()
            : crossfade.getIncomingTrackSnapshot();
          element.setVolume(
            crossfade.isCrossfadeIncomingActive()
              ? 0
              : effectiveTrackVolume(volume, targetTrack, replayGain, Boolean(audioContext)),
          );
          if (isActiveSlot && shouldStartPlayback) {
            element.play();
            updateNotification(
              'playing',
              getPlaybackSnapshot().currentTime,
              getCurrentTrack(),
            );
          } else if (!isActiveSlot && crossfade.isCrossfadeIncomingActive()) {
            const { incomingStartSec } = computeSmartCrossfadeParams(
              getCurrentTrack(),
              targetTrack,
              1,
            );
            if (incomingStartSec > 0) {
              try {
                element.seekToTime(incomingStartSec);
              } catch {
                // Intro trim seek is best-effort.
              }
            }
            element.setVolume(0);
            element.play();
          }
          return;
        }
        if (!audioContext) {
          throw new Error('The audio processing context is unavailable.');
        }

        const wireNativeSlotGraph = (
          activeSpeed: number,
          activeVolume: number,
          activeReplayGain: boolean,
          activeEq: EqualizerSettings,
        ) => {
          element.setPlaybackRate(activeSpeed);
          element.setVolume(isActiveSlot ? activeVolume : 0);
          try {
            connectSlotToAudioGraph({
              element,
              slot,
              isActiveSlot,
              activeTrack: getCurrentTrack(),
              incomingTrack: crossfade.getIncomingTrackSnapshot(),
              replayGainEnabled: activeReplayGain,
              eqSettings: activeEq,
            });
          } catch (eqError) {
            setNotice(`Could not apply the equalizer: ${errorMessage(eqError)}`);
          }
        };

        const shouldStartNow = isActiveSlot
          ? shouldStartPlayback && getCurrentTrackId() === trackId
          : crossfade.isCrossfadeIncomingActive();

        if (!shouldStartNow) {
          wireNativeSlotGraph(speed, volume, replayGain, getEqualizerSettings());
          return;
        }

        element.setPlaybackRate(speed);
        element.setVolume(isActiveSlot ? volume : 0);

        void (async () => {
          if (isActiveSlot && (!shouldStartPlayback || getCurrentTrackId() !== trackId)) return;
          if (!isActiveSlot && !crossfade.isCrossfadeIncomingActive()) return;
          try {
            if (Platform.OS === 'android') {
              AudioManager.observeAudioInterruptions(true);
            }
            if (isActiveSlot) {
              updateNotification(
                'playing',
                getPlaybackSnapshot().currentTime,
                getCurrentTrack(),
              );
            }
            await resumeAndPlayWithAudioContext({
              audioContext,
              isResumablePlatform: true,
              shouldCancel: () =>
                (isActiveSlot && getCurrentTrackId() !== trackId) ||
                (!isActiveSlot && !crossfade.isCrossfadeIncomingActive()),
              startPlayback: () => {
                // Wire the MediaElementAudioSourceNode and EQ graph only after AudioContext
                // has started its native driver so cold-launch playback matches warm slots.
                wireNativeSlotGraph(
                  getPlaybackSpeed(),
                  getPlayerVolume(),
                  getReplayGainEnabled(),
                  getEqualizerSettings(),
                );
                if (isActiveSlot) {
                  element.play();
                  updateNotification(
                    'playing',
                    getPlaybackSnapshot().currentTime,
                    getCurrentTrack(),
                  );
                } else if (crossfade.isCrossfadeIncomingActive()) {
                  const { incomingStartSec } = computeSmartCrossfadeParams(
                    getCurrentTrack(),
                    crossfade.getIncomingTrackSnapshot(),
                    1,
                  );
                  if (incomingStartSec > 0) {
                    try {
                      element.seekToTime(incomingStartSec);
                    } catch {
                      // Intro trim seek is best-effort.
                    }
                  }
                  element.setVolume(0);
                  element.play();
                }
              },
            });
          } catch (error) {
            if (isActiveSlot && getCurrentTrackId() === trackId) {
              updateNotification('paused', getPlaybackSnapshot().currentTime, getCurrentTrack());
            }
            setNotice(`Could not start audio playback: ${errorMessage(error)}`);
          }
        })();
      } catch (error) {
        setNotice(`Could not apply the equalizer: ${errorMessage(error)}`);
      }
    },
    [
      audioContext,
      connectSlotToAudioGraph,
      consumeRestoredPosition,
      crossfade,
      getCurrentTrack,
      getCurrentTrackId,
      getEqualizerSettings,
      getPlaybackSnapshot,
      getPlaybackSpeed,
      getPlayerVolume,
      getReplayGainEnabled,
      getRestoredPosition,
      getSlotHandle,
      isRestorePlayPending,
      setNotice,
      updateNotification,
    ],
  );

  const onAudioError = useCallback(
    (trackId: string, error: Error) => {
      if (getCurrentTrackId() !== trackId) return;
      setPlaybackPlayingState(false);
      const unavailableTrack = tracksRef.current.find((track) => track.id === trackId);
      const classifiedReason = (
        unavailableTrack?.unavailableReason ?? reviewHelpers.classifyAudioError(error)
      ) as 'missing' | 'permission' | 'unsupported' | 'network' | 'unknown';

      listening.flushPendingListeningSeconds();
      crossfade.cancelPendingCrossfade();
      if (classifiedReason === 'network' || classifiedReason === 'unknown') {
        try {
          crossfade.pauseInactiveSlot();
          getActiveHandle()?.pause();
        } catch {
          // Recoverable error transport pause is best-effort.
        }
        setNotice(
          classifiedReason === 'network'
            ? 'Playback stopped because the audio stream timed out or lost connectivity. Tap play to retry.'
            : `Playback stopped unexpectedly (${errorMessage(error)}). Tap play to retry.`,
        );
        updateNotification('paused', getPlaybackSnapshot().currentTime, getCurrentTrack());
        return;
      }

      markTrackUnavailable(updateLibrary, trackId, classifiedReason);
      stopAndMuteSlots(getSlotHandle);

      const { remainingQueue, nextTrack } = resolveErrorFallbackQueue(
        getPlaybackQueue(),
        trackId,
        isRepeating,
        isRepeatAll,
      );
      setPlaybackQueueSynced(remainingQueue);
      const reason = formatUnavailableReason(classifiedReason);
      if (nextTrack) {
        setNotice(`Skipped unavailable track: ${reason}`);
        playTrack(nextTrack, remainingQueue);
        return;
      }
      clearCurrentPlayback(false);
      setNotice(`Could not play this track: ${reason}`);
      hideNotification();
    },
    [
      clearCurrentPlayback,
      crossfade,
      getActiveHandle,
      getCurrentTrack,
      getCurrentTrackId,
      getPlaybackQueue,
      getPlaybackSnapshot,
      getSlotHandle,
      hideNotification,
      isRepeatAll,
      isRepeating,
      listening,
      playTrack,
      setNotice,
      setPlaybackPlayingState,
      setPlaybackQueueSynced,
      tracksRef,
      updateLibrary,
      updateNotification,
    ],
  );

  return { onAudioLoad, onAudioError };
}
