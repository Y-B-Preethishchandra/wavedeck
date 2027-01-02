import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  AudioContext,
  AudioManager,
  type AnalyserNode,
  type AudioTagHandle,
  type BiquadFilterNode,
  type ChannelMergerNode,
  type ChannelSplitterNode,
  type GainNode,
  type MediaElementAudioSourceNode,
  type StereoPannerNode,
} from 'react-native-audio-api';
import { EQUALIZER_BANDS } from '../../components/music/equalizer/EqualizerSheet';
import { type WebAudioTagHandle } from '../../components/music/AudioHost.web';
import { DEFAULT_EQUALIZER } from '../../constants/music';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import {
  computeCombinedPreampGain,
  effectiveTrackVolume,
} from '../../utils/music/importHelpers';
import { errorMessage } from '../../utils/music/musicUtils';
import {
  resolveAudioContextLatencyHint,
  shouldCreateMediaElementSource,
} from '../../utils/music/playbackState';
import { computeSpectrumBars, SPECTRUM_BAR_COUNT } from '../../utils/music/nowPlayingLayout';

type SlotFileSource = { routedThroughMediaElement?: boolean } | null;
type MaybeInternalAudioTagHandle = AudioTagHandle &
  WebAudioTagHandle & {
    getFileSourceNode?: () => SlotFileSource;
  };

function createSafeAudioContext(): AudioContext | null {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: typeof globalThis.AudioContext;
      webkitAudioContext?: typeof globalThis.AudioContext;
    };
    const NativeWebAudioCtx = win.AudioContext ?? win.webkitAudioContext;
    if (!NativeWebAudioCtx) return null;
    if (!win.AudioContext && win.webkitAudioContext) {
      win.AudioContext = win.webkitAudioContext;
    }
    try {
      return new AudioContext({ latencyHint: 'playback' });
    } catch {
      return null;
    }
  }
  try {
    return new AudioContext({ latencyHint: resolveAudioContextLatencyHint(Platform.OS) });
  } catch {
    return null;
  }
}

interface UseMusicAudioGraphParams {
  setNotice: (message: string) => void;
}

export function useMusicAudioGraph({ setNotice }: UseMusicAudioGraphParams) {
  const [audioContext] = useState<AudioContext | null>(() => createSafeAudioContext());
  const audioRef = useRef<AudioTagHandle>(null);
  const audioRefA = useRef<AudioTagHandle>(null);
  const audioRefB = useRef<AudioTagHandle>(null);

  const equalizerSourceA = useRef<MediaElementAudioSourceNode | null>(null);
  const equalizerSourceB = useRef<MediaElementAudioSourceNode | null>(null);
  const equalizerElementA = useRef<AudioTagHandle | null>(null);
  const equalizerElementB = useRef<AudioTagHandle | null>(null);
  const equalizerFileSourceA = useRef<SlotFileSource>(null);
  const equalizerFileSourceB = useRef<SlotFileSource>(null);
  const webMediaElA = useRef<HTMLAudioElement | null>(null);
  const webMediaElB = useRef<HTMLAudioElement | null>(null);
  const webGraphConnectedRef = useRef(false);

  const equalizerPreampGainRef = useRef<GainNode | null>(null);
  const equalizerFilters = useRef<BiquadFilterNode[]>([]);
  const stereoPassGainRef = useRef<GainNode | null>(null);
  const monoMixGainRef = useRef<GainNode | null>(null);
  const monoSplitterRef = useRef<ChannelSplitterNode | null>(null);
  const monoSumGainRef = useRef<GainNode | null>(null);
  const monoMergerRef = useRef<ChannelMergerNode | null>(null);
  const stereoPannerRef = useRef<StereoPannerNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const analyserDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const spectrumPeakRef = useRef(0);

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

  const applyMonoAndBalanceNodes = useCallback((settings: EqualizerSettings) => {
    const monoEnabled = settings.enabled && settings.mono === true;
    if (stereoPassGainRef.current && monoMixGainRef.current) {
      stereoPassGainRef.current.gain.value = monoEnabled ? 0 : 1;
      monoMixGainRef.current.gain.value = monoEnabled ? 1 : 0;
    }
    if (stereoPannerRef.current) {
      const balance =
        settings.enabled && typeof settings.balance === 'number' && Number.isFinite(settings.balance)
          ? Math.max(-1, Math.min(1, settings.balance))
          : 0;
      stereoPannerRef.current.pan.value = balance;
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
        applyMonoAndBalanceNodes(settings);
        equalizerSettingsRef.current = settings;
        setEqualizerSettings(settings);
      } catch (error) {
        setNotice(`Could not update equalizer output: ${errorMessage(error)}`);
      }
    },
    [applyMonoAndBalanceNodes, setNotice, syncPreampGain],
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
    webMediaElA.current = null;
    webMediaElB.current = null;
    webGraphConnectedRef.current = false;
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
      const slotWebElRef = slot === 'a' ? webMediaElA : webMediaElB;
      const otherSourceRef = slot === 'a' ? equalizerSourceB : equalizerSourceA;
      const typedHandle = element as MaybeInternalAudioTagHandle;
      const currentFileSource = typedHandle.getFileSourceNode?.() ?? null;
      const currentWebMediaEl = Platform.OS === 'web' ? typedHandle.getMediaElement?.() ?? null : null;
      let newlyCreatedSource: MediaElementAudioSourceNode | null = null;
      let nextPreamp: GainNode | null = null;
      const nextFilters: BiquadFilterNode[] = [];
      try {
        if (Platform.OS === 'web') {
          if (!currentWebMediaEl) {
            throw new Error('Browser audio element is unavailable for EQ routing.');
          }
          if (!slotSourceRef.current || slotWebElRef.current !== currentWebMediaEl) {
            slotSourceRef.current?.disconnect();
            newlyCreatedSource = audioContext.createMediaElementSource(
              currentWebMediaEl as unknown as AudioTagHandle,
            );
            slotSourceRef.current = newlyCreatedSource;
            slotElementRef.current = element;
            slotWebElRef.current = currentWebMediaEl;
          } else {
            slotSourceRef.current.disconnect();
          }
        } else if (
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
            typedHandle.getFileSourceNode?.() ?? currentFileSource;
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
            stereoPassGainRef.current?.disconnect();
            monoMixGainRef.current?.disconnect();
            monoSplitterRef.current?.disconnect();
            monoSumGainRef.current?.disconnect();
            monoMergerRef.current?.disconnect();
            stereoPannerRef.current?.disconnect();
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
            nextAnalyser.fftSize = 2048;
            nextAnalyser.minDecibels = -90;
            nextAnalyser.maxDecibels = -16;
            nextAnalyser.smoothingTimeConstant = 0.6;

            nextPreamp.connect(nextFilters[0]);
            for (let index = 0; index < nextFilters.length - 1; index += 1) {
              nextFilters[index].connect(nextFilters[index + 1]);
            }
            const lastFilter = nextFilters[nextFilters.length - 1];

            // Optional StereoPanner (balance) + ChannelSplitter/Merger (mono fold-down)
            let tailNode: { connect: (dest: AnalyserNode) => void } = lastFilter;
            const ctxAny = audioContext as unknown as {
              createStereoPanner?: () => StereoPannerNode;
              createChannelSplitter?: (outputs?: number) => ChannelSplitterNode;
              createChannelMerger?: (inputs?: number) => ChannelMergerNode;
            };
            const panner =
              typeof ctxAny.createStereoPanner === 'function'
                ? ctxAny.createStereoPanner()
                : null;
            const canMono =
              typeof ctxAny.createChannelSplitter === 'function' &&
              typeof ctxAny.createChannelMerger === 'function';

            if (canMono && panner) {
              const stereoPass = audioContext.createGain();
              const monoMix = audioContext.createGain();
              const splitter = ctxAny.createChannelSplitter!(2);
              const sumGain = audioContext.createGain();
              sumGain.gain.value = 0.5;
              const merger = ctxAny.createChannelMerger!(2);

              lastFilter.connect(stereoPass);
              stereoPass.connect(panner);

              lastFilter.connect(splitter);
              splitter.connect(sumGain, 0);
              splitter.connect(sumGain, 1);
              sumGain.connect(merger, 0, 0);
              sumGain.connect(merger, 0, 1);
              merger.connect(monoMix);
              monoMix.connect(panner);

              stereoPassGainRef.current = stereoPass;
              monoMixGainRef.current = monoMix;
              monoSplitterRef.current = splitter;
              monoSumGainRef.current = sumGain;
              monoMergerRef.current = merger;
              stereoPannerRef.current = panner;
              tailNode = panner;
            } else if (panner) {
              lastFilter.connect(panner);
              stereoPannerRef.current = panner;
              stereoPassGainRef.current = null;
              monoMixGainRef.current = null;
              monoSplitterRef.current = null;
              monoSumGainRef.current = null;
              monoMergerRef.current = null;
              tailNode = panner;
            } else {
              stereoPassGainRef.current = null;
              monoMixGainRef.current = null;
              monoSplitterRef.current = null;
              monoSumGainRef.current = null;
              monoMergerRef.current = null;
              stereoPannerRef.current = null;
            }

            tailNode.connect(nextAnalyser);
            nextAnalyser.connect(audioContext.destination);

            analyserNodeRef.current = nextAnalyser;
            analyserDataRef.current = new Uint8Array(new ArrayBuffer(nextAnalyser.frequencyBinCount));
            equalizerPreampGainRef.current = nextPreamp;
            equalizerFilters.current = nextFilters;
            applyMonoAndBalanceNodes(eqSettings);
          } else {
            equalizerFilters.current.forEach((filter, index) => {
              filter.gain.value = eqSettings.enabled ? eqSettings.bands[index] : 0;
            });
            applyMonoAndBalanceNodes(eqSettings);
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
        if (Platform.OS === 'web') {
          webGraphConnectedRef.current = true;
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
          stereoPassGainRef.current?.disconnect();
          monoMixGainRef.current?.disconnect();
          monoSplitterRef.current?.disconnect();
          monoSumGainRef.current?.disconnect();
          monoMergerRef.current?.disconnect();
          stereoPannerRef.current?.disconnect();
          stereoPassGainRef.current = null;
          monoMixGainRef.current = null;
          monoSplitterRef.current = null;
          monoSumGainRef.current = null;
          monoMergerRef.current = null;
          stereoPannerRef.current = null;
        }
        if (Platform.OS === 'web') {
          webGraphConnectedRef.current = false;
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
            slotWebElRef.current = null;
            setNotice(
              `Equalizer and direct audio fallback are unavailable: ${errorMessage(fallbackError)}`,
            );
          }
        } else if (isActiveSlot) {
          setNotice(`Equalizer unavailable; playing without processing: ${errorMessage(error)}`);
        }
      }
    },
    [applyMonoAndBalanceNodes, audioContext, setNotice],
  );

  const getSpectrumBins = useCallback((): number[] => {
    const analyser = analyserNodeRef.current;
    const buffer = analyserDataRef.current;
    if (!analyser || !buffer) return [];
    try {
      analyser.getByteFrequencyData(buffer);
      const { bars, nextPeak } = computeSpectrumBars(
        buffer,
        SPECTRUM_BAR_COUNT,
        spectrumPeakRef.current,
      );
      spectrumPeakRef.current = nextPeak;
      return bars;
    } catch {
      return [];
    }
  }, []);

  const syncWebVolume = useCallback(
    (playerVolume: number, activeTrack: Track | null | undefined, replayGainEnabled: boolean) => {
      try {
        audioRef.current?.setVolume(
          effectiveTrackVolume(
            playerVolume,
            activeTrack,
            replayGainEnabled,
            webGraphConnectedRef.current,
          ),
        );
      } catch {
        // Web volume sync is best-effort.
      }
    },
    [],
  );

  const isWebGraphConnected = useCallback(() => webGraphConnectedRef.current, []);

  useEffect(
    () => () => {
      equalizerSourceA.current?.disconnect();
      equalizerSourceB.current?.disconnect();
      equalizerPreampGainRef.current?.disconnect();
      equalizerFilters.current.forEach((filter) => filter.disconnect());
      stereoPassGainRef.current?.disconnect();
      monoMixGainRef.current?.disconnect();
      monoSplitterRef.current?.disconnect();
      monoSumGainRef.current?.disconnect();
      monoMergerRef.current?.disconnect();
      stereoPannerRef.current?.disconnect();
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
    applyEqualizerSettings,
    setActiveSlotHandle,
    getSlotHandle,
    getActiveHandle,
    disconnectSlotSources,
    connectSlotToAudioGraph,
    getSpectrumBins,
    syncWebVolume,
    isWebGraphConnected,
  };
}
