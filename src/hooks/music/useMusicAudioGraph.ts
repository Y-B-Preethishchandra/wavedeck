import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  AudioContext,
  AudioManager,
  type AnalyserNode,
  type AudioTagHandle,
  type BiquadFilterNode,
  type GainNode,
  type MediaElementAudioSourceNode,
} from 'react-native-audio-api';
import { EQUALIZER_BANDS } from '../../components/music/equalizer/EqualizerSheet';
import { DEFAULT_EQUALIZER } from '../../constants/music';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import {
  computeCombinedPreampGain,
  effectiveTrackVolume,
} from '../../utils/music/importHelpers';
import { errorMessage, replayGainToLinear } from '../../utils/music/musicUtils';
import { shouldCreateMediaElementSource } from '../../utils/music/playbackState';

type SlotFileSource = { routedThroughMediaElement?: boolean } | null;
type MaybeInternalAudioTagHandle = AudioTagHandle & {
  getFileSourceNode?: () => SlotFileSource;
};

interface UseMusicAudioGraphParams {
  setNotice: (message: string) => void;
}

export function useMusicAudioGraph({ setNotice }: UseMusicAudioGraphParams) {
  const [audioContext] = useState<AudioContext | null>(() =>
    Platform.OS === 'web' ? null : new AudioContext({ latencyHint: 'playback' }),
  );
  const audioRef = useRef<AudioTagHandle>(null);
  const audioRefA = useRef<AudioTagHandle>(null);
  const audioRefB = useRef<AudioTagHandle>(null);

  const equalizerSourceA = useRef<MediaElementAudioSourceNode | null>(null);
  const equalizerSourceB = useRef<MediaElementAudioSourceNode | null>(null);
  const equalizerElementA = useRef<AudioTagHandle | null>(null);
  const equalizerElementB = useRef<AudioTagHandle | null>(null);
  const equalizerFileSourceA = useRef<SlotFileSource>(null);
  const equalizerFileSourceB = useRef<SlotFileSource>(null);
  const equalizerPreampGainRef = useRef<GainNode | null>(null);
  const equalizerFilters = useRef<BiquadFilterNode[]>([]);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const analyserDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const [equalizerSettings, setEqualizerSettings] =
    useState<EqualizerSettings>(DEFAULT_EQUALIZER);
  const equalizerSettingsRef = useRef<EqualizerSettings>(DEFAULT_EQUALIZER);

  const syncPreampGain = useCallback(
    (
      track: Track | null | undefined,
      replayGainEnabled: boolean,
      settings: EqualizerSettings = equalizerSettingsRef.current,
    ) => {
      if (equalizerPreampGainRef.current) {
        equalizerPreampGainRef.current.gain.value = computeCombinedPreampGain(
          track,
          replayGainEnabled,
          settings,
        );
      }
    },
    [],
  );

  const setLinearPreampGain = useCallback((track: Track | null | undefined, replayGainEnabled: boolean) => {
    if (equalizerPreampGainRef.current) {
      equalizerPreampGainRef.current.gain.value = replayGainEnabled
        ? replayGainToLinear(track?.replayGainDb)
        : 1;
    }
  }, []);

  const applyEqualizerSettings = useCallback(
    (
      settings: EqualizerSettings,
      activeTrack: Track | null,
      replayGainEnabled: boolean,
    ) => {
      try {
        equalizerFilters.current.forEach((filter, index) => {
          filter.gain.value = settings.enabled ? settings.bands[index] : 0;
        });
        syncPreampGain(activeTrack, replayGainEnabled, settings);
        equalizerSettingsRef.current = settings;
        setEqualizerSettings(settings);
      } catch (error) {
        setNotice(`Could not update equalizer output: ${errorMessage(error)}`);
      }
    },
    [setNotice, syncPreampGain],
  );

  const setActiveSlotHandle = useCallback((slot: 'a' | 'b') => {
    audioRef.current = slot === 'a' ? audioRefA.current : audioRefB.current;
  }, []);

  const getSlotHandle = useCallback((slot: 'a' | 'b') => {
    return slot === 'a' ? audioRefA.current : audioRefB.current;
  }, []);

  const getActiveHandle = useCallback(() => audioRef.current, []);

  const disconnectSlotSources = useCallback(() => {
    try {
      equalizerSourceA.current?.disconnect();
    } catch {
      // Node may already be detached when AudioHost unmounts.
    }
    try {
      equalizerSourceB.current?.disconnect();
    } catch {
      // Node may already be detached when AudioHost unmounts.
    }
    equalizerSourceA.current = null;
    equalizerSourceB.current = null;
    equalizerElementA.current = null;
    equalizerElementB.current = null;
    equalizerFileSourceA.current = null;
    equalizerFileSourceB.current = null;
  }, []);

  const connectSlotToAudioGraph = useCallback(
    ({
      element,
      slot,
      isActiveSlot,
      activeTrack,
      incomingTrack,
      replayGainEnabled,
      eqSettings,
    }: {
      element: AudioTagHandle;
      slot: 'a' | 'b';
      isActiveSlot: boolean;
      activeTrack: Track | null;
      incomingTrack: Track | null;
      replayGainEnabled: boolean;
      eqSettings: EqualizerSettings;
    }) => {
      if (!audioContext) {
        throw new Error('The audio processing context is unavailable.');
      }
      if (Platform.OS === 'ios') {
        try {
          AudioManager.setSystemOptions({
            ios: {
              category: 'playback',
              mode: 'default',
              options: ['allowBluetoothA2DP', 'allowAirPlay'],
            },
          });
        } catch (error) {
          setNotice(`Could not configure Bluetooth audio playback: ${errorMessage(error)}`);
        }
      }

      const slotSourceRef = slot === 'a' ? equalizerSourceA : equalizerSourceB;
      const slotElementRef = slot === 'a' ? equalizerElementA : equalizerElementB;
      const slotFileSourceRef = slot === 'a' ? equalizerFileSourceA : equalizerFileSourceB;
      const otherSourceRef = slot === 'a' ? equalizerSourceB : equalizerSourceA;
      const currentFileSource =
        (element as MaybeInternalAudioTagHandle).getFileSourceNode?.() ?? null;
      let newlyCreatedSource: MediaElementAudioSourceNode | null = null;
      let nextPreamp: GainNode | null = null;
      const nextFilters: BiquadFilterNode[] = [];
      try {
        if (
          shouldCreateMediaElementSource(
            slotSourceRef.current,
            slotElementRef.current,
            slotFileSourceRef.current,
            element,
            currentFileSource,
          )
        ) {
          slotSourceRef.current?.disconnect();
          newlyCreatedSource = audioContext.createMediaElementSource(element);
          slotSourceRef.current = newlyCreatedSource;
          slotElementRef.current = element;
          slotFileSourceRef.current =
            (element as MaybeInternalAudioTagHandle).getFileSourceNode?.() ?? currentFileSource;
        } else if (slotSourceRef.current) {
          slotSourceRef.current.disconnect();
        }
        const activeSource = slotSourceRef.current;
        if (!activeSource) {
          throw new Error('Could not bind audio element source node.');
        }

        if (!isActiveSlot) {
          if (equalizerPreampGainRef.current) {
            activeSource.connect(equalizerPreampGainRef.current);
          } else if (equalizerFilters.current.length > 0) {
            activeSource.connect(equalizerFilters.current[0]);
          } else {
            activeSource.connect(audioContext.destination);
          }
        } else {
          if (
            !equalizerPreampGainRef.current ||
            equalizerFilters.current.length !== EQUALIZER_BANDS.length
          ) {
            equalizerPreampGainRef.current?.disconnect();
            equalizerFilters.current.forEach((filter) => filter.disconnect());
            analyserNodeRef.current?.disconnect();
            nextPreamp = audioContext.createGain();
            EQUALIZER_BANDS.forEach((band, index) => {
              const filter = audioContext.createBiquadFilter();
              filter.type = 'peaking';
              filter.frequency.value = band.frequency;
              filter.Q.value = 1;
              filter.gain.value = eqSettings.enabled ? eqSettings.bands[index] : 0;
              nextFilters.push(filter);
            });
            const nextAnalyser = audioContext.createAnalyser();
            nextAnalyser.fftSize = 64;
            nextPreamp.connect(nextFilters[0]);
            for (let index = 0; index < nextFilters.length - 1; index += 1) {
              nextFilters[index].connect(nextFilters[index + 1]);
            }
            nextFilters[nextFilters.length - 1].connect(nextAnalyser);
            nextAnalyser.connect(audioContext.destination);
            analyserNodeRef.current = nextAnalyser;
            analyserDataRef.current = new Uint8Array(new ArrayBuffer(nextAnalyser.frequencyBinCount));
            equalizerPreampGainRef.current = nextPreamp;
            equalizerFilters.current = nextFilters;
          } else {
            equalizerFilters.current.forEach((filter, index) => {
              filter.gain.value = eqSettings.enabled ? eqSettings.bands[index] : 0;
            });
          }

          equalizerPreampGainRef.current.gain.value = computeCombinedPreampGain(
            activeTrack,
            replayGainEnabled,
            eqSettings,
          );
          activeSource.connect(equalizerPreampGainRef.current);
          if (otherSourceRef.current && incomingTrack) {
            otherSourceRef.current.disconnect();
            otherSourceRef.current.connect(equalizerPreampGainRef.current);
          }
        }
      } catch (error) {
        newlyCreatedSource?.disconnect();
        nextPreamp?.disconnect();
        nextFilters.forEach((filter) => filter.disconnect());
        if (isActiveSlot) {
          otherSourceRef.current?.disconnect();
          equalizerPreampGainRef.current?.disconnect();
          equalizerPreampGainRef.current = null;
          equalizerFilters.current.forEach((filter) => filter.disconnect());
          equalizerFilters.current = [];
        }
        const fallbackSource = slotSourceRef.current;
        if (fallbackSource) {
          try {
            fallbackSource.disconnect();
            fallbackSource.connect(audioContext.destination);
            setNotice(`Equalizer unavailable; playing without processing: ${errorMessage(error)}`);
          } catch (fallbackError) {
            slotSourceRef.current = null;
            slotElementRef.current = null;
            slotFileSourceRef.current = null;
            setNotice(
              `Equalizer and direct audio fallback are unavailable: ${errorMessage(fallbackError)}`,
            );
          }
        } else if (isActiveSlot) {
          setNotice(`Equalizer unavailable; playing without processing: ${errorMessage(error)}`);
        }
      }
    },
    [audioContext, setNotice],
  );

  const getSpectrumBins = useCallback((): number[] => {
    const analyser = analyserNodeRef.current;
    const buffer = analyserDataRef.current;
    if (!analyser || !buffer) return [];
    try {
      analyser.getByteFrequencyData(buffer);
      const bars = 16;
      const step = Math.max(1, Math.floor(buffer.length / bars));
      const result: number[] = [];
      for (let i = 0; i < bars; i += 1) {
        const idx = Math.min(buffer.length - 1, i * step);
        result.push(Math.min(1, Math.max(0.06, buffer[idx] / 255)));
      }
      return result;
    } catch {
      return [];
    }
  }, []);

  const syncWebVolume = useCallback(
    (playerVolume: number, activeTrack: Track | null | undefined, replayGainEnabled: boolean) => {
      try {
        audioRef.current?.setVolume(
          effectiveTrackVolume(playerVolume, activeTrack, replayGainEnabled),
        );
      } catch {
        // Web volume sync is best-effort.
      }
    },
    [],
  );

  useEffect(
    () => () => {
      equalizerSourceA.current?.disconnect();
      equalizerSourceB.current?.disconnect();
      equalizerPreampGainRef.current?.disconnect();
      equalizerFilters.current.forEach((filter) => filter.disconnect());
      analyserNodeRef.current?.disconnect();
      analyserNodeRef.current = null;
      if (audioContext) {
        void audioContext.close().catch((error: unknown) => {
          console.warn(`Could not close the audio context: ${errorMessage(error)}`);
        });
      }
    },
    [audioContext],
  );

  return {
    audioContext,
    audioRef,
    audioRefA,
    audioRefB,
    equalizerSettings,
    equalizerSettingsRef,
    syncPreampGain,
    setLinearPreampGain,
    applyEqualizerSettings,
    setActiveSlotHandle,
    getSlotHandle,
    getActiveHandle,
    disconnectSlotSources,
    connectSlotToAudioGraph,
    getSpectrumBins,
    syncWebVolume,
  };
}
