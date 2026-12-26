import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { type AudioContext, type AudioTagHandle } from 'react-native-audio-api';
import { computeSmartCrossfadeParams } from '../../services/musicAi/musicAiRecommendations';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import {
  nextAvailableQueueIndex,
  resumeAndPlayWithAudioContext,
} from '../../utils/music/playbackState';
import reviewHelpers from '../../utils/reviewHelpers.cjs';

interface UseMusicCrossfadeParams {
  audioContext: AudioContext | null;
  getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null;
  getActiveHandle: () => AudioTagHandle | null;
  setActiveSlotHandle: (slot: 'a' | 'b') => void;
  getCurrentTrack: () => Track | null;
  getPlayerVolume: () => number;
  getReplayGainEnabled: () => boolean;
  getWebGraphConnected: () => boolean;
  getCrossfadeCurve: () => 'linear' | 'equalPower';
  getPlaybackSpeed: () => number;
  getEqualizerSettings: () => EqualizerSettings;
  syncPreampGain: (
    track: Track | null | undefined,
    replayGainEnabled: boolean,
    settings: EqualizerSettings,
  ) => void;
  flushPendingListeningSeconds: () => void;
  resetListeningCursor: () => void;
  onCrossfadeComplete: (params: {
    nextTrack: Track;
    incomingHandle: AudioTagHandle | null;
  }) => void;
}

export function useMusicCrossfade({
  audioContext,
  getSlotHandle,
  getActiveHandle,
  setActiveSlotHandle,
  getCurrentTrack,
  getPlayerVolume,
  getReplayGainEnabled,
  getWebGraphConnected,
  getCrossfadeCurve,
  getPlaybackSpeed,
  getEqualizerSettings,
  syncPreampGain,
  flushPendingListeningSeconds,
  resetListeningCursor,
  onCrossfadeComplete,
}: UseMusicCrossfadeParams) {
  const [activeAudioSlot, setActiveAudioSlot] = useState<'a' | 'b'>('a');
  const activeAudioSlotRef = useRef<'a' | 'b'>('a');
  const [incomingTrack, setIncomingTrack] = useState<Track | null>(null);
  const [preloadResetVersion, setPreloadResetVersion] = useState(0);
  const incomingTrackRef = useRef<Track | null>(null);
  const incomingSlotLoadedTrackIdRef = useRef<string | null>(null);
  const crossfadeTriggeredRef = useRef(false);
  const crossfadeIncomingRef = useRef(false);
  const crossfadeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const callbacksRef = useRef({
    getSlotHandle,
    getActiveHandle,
    setActiveSlotHandle,
    getCurrentTrack,
    getPlayerVolume,
    getReplayGainEnabled,
    getWebGraphConnected,
    getCrossfadeCurve,
    getPlaybackSpeed,
    getEqualizerSettings,
    syncPreampGain,
    flushPendingListeningSeconds,
    resetListeningCursor,
    onCrossfadeComplete,
  });

  useEffect(() => {
    callbacksRef.current = {
      getSlotHandle,
      getActiveHandle,
      setActiveSlotHandle,
      getCurrentTrack,
      getPlayerVolume,
      getReplayGainEnabled,
      getWebGraphConnected,
      getCrossfadeCurve,
      getPlaybackSpeed,
      getEqualizerSettings,
      syncPreampGain,
      flushPendingListeningSeconds,
      resetListeningCursor,
      onCrossfadeComplete,
    };
  });

  useEffect(() => {
    activeAudioSlotRef.current = activeAudioSlot;
  }, [activeAudioSlot]);

  useEffect(() => {
    incomingTrackRef.current = incomingTrack;
    if (!incomingTrack || incomingSlotLoadedTrackIdRef.current !== incomingTrack.id) {
      incomingSlotLoadedTrackIdRef.current = null;
    }
  }, [incomingTrack]);

  const selectSlot = useCallback((slot: 'a' | 'b') => {
    activeAudioSlotRef.current = slot;
    setActiveAudioSlot(slot);
    callbacksRef.current.setActiveSlotHandle(slot);
  }, []);

  const pauseInactiveSlot = useCallback(() => {
    try {
      const inactiveSlot =
        activeAudioSlotRef.current === 'a'
          ? callbacksRef.current.getSlotHandle('b')
          : callbacksRef.current.getSlotHandle('a');
      inactiveSlot?.pause();
      inactiveSlot?.setVolume(0);
    } catch {
      // Inactive slot cleanup is best-effort.
    }
  }, []);

  const cancelPendingCrossfade = useCallback(() => {
    if (crossfadeIntervalRef.current !== null) {
      clearInterval(crossfadeIntervalRef.current);
      crossfadeIntervalRef.current = null;
    }
    crossfadeTriggeredRef.current = false;
    crossfadeIncomingRef.current = false;
    incomingSlotLoadedTrackIdRef.current = null;
    incomingTrackRef.current = null;
    pauseInactiveSlot();
    setIncomingTrack(null);
    setPreloadResetVersion((version) => version + 1);
  }, [pauseInactiveSlot]);

  const isCrossfadeBusy = useCallback(
    () =>
      crossfadeIntervalRef.current !== null ||
      crossfadeIncomingRef.current ||
      crossfadeTriggeredRef.current,
    [],
  );

  const resetActiveCrossfade = useCallback(() => {
    if (isCrossfadeBusy()) {
      cancelPendingCrossfade();
      try {
        callbacksRef.current.getActiveHandle()?.setVolume(
          effectiveTrackVolume(
            callbacksRef.current.getPlayerVolume(),
            callbacksRef.current.getCurrentTrack(),
            callbacksRef.current.getReplayGainEnabled(),
          ),
        );
      } catch {
        // Active-slot volume restoration is best-effort.
      }
    }
  }, [cancelPendingCrossfade, isCrossfadeBusy]);

  const clearFlagsOnEnd = useCallback(() => {
    crossfadeTriggeredRef.current = false;
    crossfadeIncomingRef.current = false;
    if (crossfadeIntervalRef.current !== null) {
      clearInterval(crossfadeIntervalRef.current);
      crossfadeIntervalRef.current = null;
    }
  }, []);

  const markIncomingSlotLoaded = useCallback((trackId: string) => {
    incomingSlotLoadedTrackIdRef.current = trackId;
  }, []);

  const promoteIncomingSlot = useCallback(
    (incomingSlot: 'a' | 'b') => {
      activeAudioSlotRef.current = incomingSlot;
      setActiveAudioSlot(incomingSlot);
      callbacksRef.current.setActiveSlotHandle(incomingSlot);
      incomingTrackRef.current = null;
      incomingSlotLoadedTrackIdRef.current = null;
      setIncomingTrack(null);
    },
    [],
  );

  const isSlotPreloadingTrack = useCallback(
    (trackId: string) => incomingTrackRef.current?.id === trackId,
    [],
  );

  const getIncomingTrackSnapshot = useCallback(() => incomingTrackRef.current, []);
  const getActiveAudioSlotSnapshot = useCallback(() => activeAudioSlotRef.current, []);
  const isCrossfadeIncomingActive = useCallback(() => crossfadeIncomingRef.current, []);
  const isCrossfadeTriggered = useCallback(() => crossfadeTriggeredRef.current, []);
  const hasActiveCrossfadeTimer = useCallback(() => crossfadeIntervalRef.current !== null, []);

  const updateIncomingTrackFromSnapshot = useCallback((updatedById: Map<string, Track>) => {
    const incoming = incomingTrackRef.current;
    if (!incoming) return;
    const updatedIncoming = updatedById.get(incoming.id);
    if (updatedIncoming && updatedIncoming !== incoming) {
      incomingTrackRef.current = updatedIncoming;
      setIncomingTrack(updatedIncoming);
    }
  }, []);

  const startCrossfadeToNextTrack = useCallback(
    ({
      trackId,
      queue,
      isRepeatAll,
      crossfadeSeconds,
      getCurrentTrackId,
    }: {
      trackId: string;
      queue: Track[];
      isRepeatAll: boolean;
      crossfadeSeconds: number;
      getCurrentTrackId: () => string | null;
    }) => {
      const nextIndex = nextAvailableQueueIndex(queue, trackId, 1, isRepeatAll);
      const nextTrack = nextIndex >= 0 ? queue[nextIndex] : undefined;
      if (!nextTrack || nextTrack.unavailable === true) {
        try {
          callbacksRef.current.getActiveHandle()?.setVolume(
            effectiveTrackVolume(
              callbacksRef.current.getPlayerVolume(),
              callbacksRef.current.getCurrentTrack(),
              callbacksRef.current.getReplayGainEnabled(),
            ),
          );
        } catch {
          // Volume restoration is best-effort.
        }
        return;
      }

      incomingTrackRef.current = nextTrack;
      setIncomingTrack(nextTrack);
      crossfadeTriggeredRef.current = true;
      crossfadeIncomingRef.current = true;

      const initialIncomingSlot = activeAudioSlotRef.current === 'a' ? 'b' : 'a';
      const initialIncomingHandle = callbacksRef.current.getSlotHandle(initialIncomingSlot);
      const { effectiveDurationSec, incomingStartSec } = computeSmartCrossfadeParams(
        callbacksRef.current.getCurrentTrack(),
        nextTrack,
        crossfadeSeconds,
      );
      if (
        incomingSlotLoadedTrackIdRef.current === nextTrack.id &&
        initialIncomingHandle
      ) {
        void resumeAndPlayWithAudioContext({
          audioContext,
          isResumablePlatform: Platform.OS !== 'web',
          shouldCancel: () =>
            !crossfadeTriggeredRef.current ||
            !crossfadeIncomingRef.current ||
            getCurrentTrackId() !== trackId ||
            incomingTrackRef.current?.id !== nextTrack.id,
          startPlayback: () => {
            initialIncomingHandle.setPlaybackRate(callbacksRef.current.getPlaybackSpeed());
            initialIncomingHandle.setVolume(0);
            initialIncomingHandle.seekToTime(incomingStartSec);
            initialIncomingHandle.play();
          },
        }).catch(() => undefined);
      }

      if (crossfadeIntervalRef.current !== null) {
        clearInterval(crossfadeIntervalRef.current);
      }

      let elapsedMs = 0;
      const durationMs = effectiveDurationSec * 1000;
      crossfadeIntervalRef.current = setInterval(() => {
        if (
          !crossfadeIncomingRef.current ||
          getCurrentTrackId() !== trackId ||
          incomingTrackRef.current?.id !== nextTrack.id
        ) {
          cancelPendingCrossfade();
          if (getCurrentTrackId() === trackId) {
            try {
              callbacksRef.current.getActiveHandle()?.setVolume(
                effectiveTrackVolume(
                  callbacksRef.current.getPlayerVolume(),
                  callbacksRef.current.getCurrentTrack(),
                  callbacksRef.current.getReplayGainEnabled(),
                  callbacksRef.current.getWebGraphConnected(),
                ),
              );
            } catch {
              // Active-slot volume restoration is best-effort.
            }
          }
          return;
        }

        elapsedMs += 100;
        const gains = reviewHelpers.crossfadeGains(
          elapsedMs,
          durationMs,
          callbacksRef.current.getCrossfadeCurve(),
        );
        const currentSlot = activeAudioSlotRef.current;
        const liveVolume = callbacksRef.current.getPlayerVolume();
        const replayGainEnabled = callbacksRef.current.getReplayGainEnabled();
        const webGraph = callbacksRef.current.getWebGraphConnected();

        try {
          callbacksRef.current.getActiveHandle()?.setVolume(
            effectiveTrackVolume(
              liveVolume,
              callbacksRef.current.getCurrentTrack(),
              replayGainEnabled,
              webGraph,
            ) * gains.outgoing,
          );
          const incomingSlotHandle =
            currentSlot === 'a'
              ? callbacksRef.current.getSlotHandle('b')
              : callbacksRef.current.getSlotHandle('a');
          incomingSlotHandle?.setVolume(
            effectiveTrackVolume(liveVolume, nextTrack, replayGainEnabled, webGraph) *
              gains.incoming,
          );
        } catch {
          // Volume fading is best-effort if the platform handle rejects it.
        }

        if (elapsedMs >= durationMs) {
          if (crossfadeIntervalRef.current !== null) {
            clearInterval(crossfadeIntervalRef.current);
            crossfadeIntervalRef.current = null;
          }
          try {
            callbacksRef.current.getActiveHandle()?.setVolume(0);
            const incomingSlotHandle =
              currentSlot === 'a'
                ? callbacksRef.current.getSlotHandle('b')
                : callbacksRef.current.getSlotHandle('a');
            incomingSlotHandle?.setVolume(
              effectiveTrackVolume(liveVolume, nextTrack, replayGainEnabled, webGraph),
            );
          } catch {
            // Volume fading is best-effort if the platform handle rejects it.
          }

          const incomingSlot = currentSlot === 'a' ? 'b' : 'a';
          const incomingHandle = callbacksRef.current.getSlotHandle(incomingSlot);
          const outgoingHandle = callbacksRef.current.getSlotHandle(currentSlot);
          callbacksRef.current.flushPendingListeningSeconds();
          crossfadeIncomingRef.current = false;
          crossfadeTriggeredRef.current = false;
          incomingSlotLoadedTrackIdRef.current = null;
          callbacksRef.current.resetListeningCursor();
          activeAudioSlotRef.current = incomingSlot;
          setActiveSlotHandle(incomingSlot);
          setActiveAudioSlot(incomingSlot);
          incomingTrackRef.current = null;
          callbacksRef.current.syncPreampGain(
            nextTrack,
            replayGainEnabled,
            callbacksRef.current.getEqualizerSettings(),
          );
          setIncomingTrack(null);
          callbacksRef.current.onCrossfadeComplete({ nextTrack, incomingHandle });
          outgoingHandle?.pause();
        }
      }, 100);
    },
    [audioContext, cancelPendingCrossfade, setActiveSlotHandle],
  );

  return {
    activeAudioSlot,
    activeAudioSlotRef,
    incomingTrack,
    setIncomingTrack,
    preloadResetVersion,
    incomingTrackRef,
    incomingSlotLoadedTrackIdRef,
    crossfadeTriggeredRef,
    crossfadeIncomingRef,
    crossfadeIntervalRef,
    selectSlot,
    pauseInactiveSlot,
    cancelPendingCrossfade,
    isCrossfadeBusy,
    resetActiveCrossfade,
    clearFlagsOnEnd,
    markIncomingSlotLoaded,
    promoteIncomingSlot,
    isSlotPreloadingTrack,
    getIncomingTrackSnapshot,
    getActiveAudioSlotSnapshot,
    isCrossfadeIncomingActive,
    isCrossfadeTriggered,
    hasActiveCrossfadeTimer,
    updateIncomingTrackFromSnapshot,
    startCrossfadeToNextTrack,
  };
}
