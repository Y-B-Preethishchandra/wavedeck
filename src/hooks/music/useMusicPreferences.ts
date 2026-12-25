import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { AudioManager } from 'react-native-audio-api';
import { VolumeManager } from 'react-native-volume-manager';
import {
  AUDIO_ROUTE_KEY,
  PLAYBACK_SETTINGS_KEY,
  PLAYBACK_SPEED_KEY,
  PLAYER_THEME_KEY,
  REPEAT_MODE_KEY,
  type PlayerThemeId,
} from '../../constants/music';
import { type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { errorMessage } from '../../utils/music/musicUtils';
import { supportsAndroidCommunicationDeviceRouting } from '../../utils/platformCompat';
import reviewHelpers from '../../utils/reviewHelpers.cjs';
import { useMusicSleepAndEqPresets } from './useMusicSleepAndEqPresets';

interface UseMusicPreferencesParams {
  setNotice: (message: string) => void;
  getCurrentTrack: () => Track | null;
  getPlaybackTiming: () => { currentTime: number; playing: boolean };
  equalizerSettings: EqualizerSettings;
  equalizerSettingsRef: React.RefObject<EqualizerSettings>;
  onApplyEqualizerSettings: (
    settings: EqualizerSettings,
    activeTrack: Track | null,
    replayGainEnabled: boolean,
  ) => void;
  onSyncPreampGain: (
    track: Track | null | undefined,
    replayGainEnabled: boolean,
    settings: EqualizerSettings,
  ) => void;
  onSyncWebVolume: (
    playerVolume: number,
    activeTrack: Track | null | undefined,
    replayGainEnabled: boolean,
  ) => void;
  onApplySleepFadeScale?: (scale: number) => void;
  onSleepTimerExpire: () => void;
  onUpdateNotificationState: (state: 'playing' | 'paused', elapsedTime: number) => void;
  isNotificationActive: () => boolean;
}

export function useMusicPreferences({
  setNotice,
  getCurrentTrack,
  getPlaybackTiming,
  equalizerSettings,
  equalizerSettingsRef,
  onApplyEqualizerSettings,
  onSyncPreampGain,
  onSyncWebVolume,
  onApplySleepFadeScale,
  onSleepTimerExpire,
  onUpdateNotificationState,
  isNotificationActive,
}: UseMusicPreferencesParams) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [playerVolume, setPlayerVolume] = useState(1);
  const playerVolumeRef = useRef(1);
  const volumeChangeVersion = useRef(0);

  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const playbackSpeedRef = useRef(1);
  const [preservesPitch, setPreservesPitch] = useState(true);

  const [isShuffling, setIsShuffling] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  const [isRepeatAll, setIsRepeatAll] = useState(false);
  const isRepeatAllRef = useRef(false);

  const [gaplessPlayback, setGaplessPlayback] = useState(true);
  const [replayGainEnabled, setReplayGainEnabled] = useState(true);
  const replayGainEnabledRef = useRef(true);
  const [skipIntervalSeconds, setSkipIntervalSeconds] = useState<15 | 30>(15);
  const skipIntervalRef = useRef<15 | 30>(15);
  const [visualizerEnabled, setVisualizerEnabled] = useState(false);
  const [crossfadeSeconds, setCrossfadeSeconds] = useState(0);
  const [crossfadeCurve, setCrossfadeCurve] = useState<'linear' | 'equalPower'>('equalPower');
  const crossfadeCurveRef = useRef<'linear' | 'equalPower'>('equalPower');
  const [fadeOnPlayPause, setFadeOnPlayPause] = useState(true);
  const fadeOnPlayPauseRef = useRef(true);
  const [sleepTimerFadeOut, setSleepTimerFadeOut] = useState(true);
  const [playerTheme, setPlayerTheme] = useState<PlayerThemeId>('lime');
  const [audioRouteName, setAudioRouteName] = useState('System default');
  const [audioRoutePreference, setAudioRoutePreference] =
    useState<'systemDefault' | 'speaker' | 'earpiece'>('systemDefault');
  const [audioRouteLoaded, setAudioRouteLoaded] = useState(false);
  const [playbackSettingsLoaded, setPlaybackSettingsLoaded] = useState(false);
  const [repeatModeLoaded, setRepeatModeLoaded] = useState(false);
  const lastSavedAudioRouteRef = useRef<'systemDefault' | 'speaker' | 'earpiece' | null>(null);

  useEffect(() => {
    playerVolumeRef.current = playerVolume;
  }, [playerVolume]);

  useEffect(() => {
    isRepeatAllRef.current = isRepeatAll;
  }, [isRepeatAll]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    crossfadeCurveRef.current = crossfadeCurve;
  }, [crossfadeCurve]);

  useEffect(() => {
    fadeOnPlayPauseRef.current = fadeOnPlayPause;
  }, [fadeOnPlayPause]);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        if (active) setReduceMotion(enabled);
      },
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    void AsyncStorage.getItem(AUDIO_ROUTE_KEY)
      .then((saved) => {
        if (!active) return;
        const resolved =
          saved === 'speaker' || saved === 'earpiece' || saved === 'systemDefault'
            ? saved
            : 'systemDefault';
        lastSavedAudioRouteRef.current = resolved;
        setAudioRoutePreference(resolved);
      })
      .catch((error: unknown) => {
        if (active) {
          setNotice(`Could not restore audio route preference: ${errorMessage(error)}`);
        }
      })
      .finally(() => {
        if (active) setAudioRouteLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !audioRouteLoaded) return;
    const isInitialHydration = lastSavedAudioRouteRef.current === audioRoutePreference;
    lastSavedAudioRouteRef.current = null;
    if (!isInitialHydration) {
      void AsyncStorage.setItem(AUDIO_ROUTE_KEY, audioRoutePreference).catch(
        (error: unknown) => setNotice(`Could not save audio route preference: ${errorMessage(error)}`),
      );
    }
    if (isInitialHydration && audioRoutePreference === 'systemDefault') {
      return;
    }
    if (!supportsAndroidCommunicationDeviceRouting(Platform.OS, Platform.Version)) {
      if (!isInitialHydration) {
        setNotice('Audio output routing (Speaker / Earpiece) requires Android 12 or later.');
      }
      return;
    }
    void AudioManager.setCommunicationDevice(audioRoutePreference)
      .then(() => {
        if (isInitialHydration) return;
        setNotice(
          audioRoutePreference === 'speaker'
            ? 'Audio output preference set to speaker.'
            : audioRoutePreference === 'earpiece'
              ? 'Audio output preference set to earpiece.'
              : 'Audio output preference set to system default.',
        );
      })
      .catch((error: unknown) => {
        setNotice(`Could not change audio route: ${errorMessage(error)}`);
      });
  }, [audioRouteLoaded, audioRoutePreference, setNotice]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const requestVersion = volumeChangeVersion.current;
    const subscription = VolumeManager.addVolumeListener(({ volume, type }) => {
      if (Platform.OS === 'android' && type !== undefined && type !== 'music') return;
      volumeChangeVersion.current += 1;
      setPlayerVolume(volume);
    });

    void VolumeManager.getVolume()
      .then(({ volume }) => {
        if (active && volumeChangeVersion.current === requestVersion) {
          setPlayerVolume(volume);
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not read system media volume: ${errorMessage(error)}`);
      });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [setNotice]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(PLAYBACK_SETTINGS_KEY),
      AsyncStorage.getItem(PLAYER_THEME_KEY),
      AsyncStorage.getItem(PLAYBACK_SPEED_KEY),
    ])
      .then(([savedSettings, savedTheme, savedSpeed]) => {
        if (!active) return;
        if (savedSettings) {
          const parsed: unknown = JSON.parse(savedSettings);
          if (typeof parsed === 'object' && parsed !== null) {
            const settings = parsed as Record<string, unknown>;
            if (typeof settings.gaplessPlayback === 'boolean') setGaplessPlayback(settings.gaplessPlayback);
            if (typeof settings.replayGainEnabled === 'boolean') {
              replayGainEnabledRef.current = settings.replayGainEnabled;
              setReplayGainEnabled(settings.replayGainEnabled);
            }
            if (typeof settings.crossfadeSeconds === 'number') {
              setCrossfadeSeconds([0, 3, 6, 9].includes(settings.crossfadeSeconds)
                ? settings.crossfadeSeconds
                : 0);
            }
            if (settings.skipIntervalSeconds === 15 || settings.skipIntervalSeconds === 30) {
              skipIntervalRef.current = settings.skipIntervalSeconds;
              setSkipIntervalSeconds(settings.skipIntervalSeconds);
            }
            if (typeof settings.visualizerEnabled === 'boolean') {
              setVisualizerEnabled(settings.visualizerEnabled);
            }
            if (settings.crossfadeCurve === 'linear' || settings.crossfadeCurve === 'equalPower') {
              crossfadeCurveRef.current = settings.crossfadeCurve;
              setCrossfadeCurve(settings.crossfadeCurve);
            }
            if (typeof settings.fadeOnPlayPause === 'boolean') {
              fadeOnPlayPauseRef.current = settings.fadeOnPlayPause;
              setFadeOnPlayPause(settings.fadeOnPlayPause);
            }
            if (typeof settings.sleepTimerFadeOut === 'boolean') {
              setSleepTimerFadeOut(settings.sleepTimerFadeOut);
            }
            if (typeof settings.preservesPitch === 'boolean') {
              setPreservesPitch(settings.preservesPitch);
            }
          }
        }
        if (savedTheme === 'lime' || savedTheme === 'violet' || savedTheme === 'sunset' || savedTheme === 'ocean') {
          setPlayerTheme(savedTheme);
        }
        if (savedSpeed) {
          const parsed = Number(savedSpeed);
          if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 2) {
            setPlaybackSpeed(Math.round(parsed * 100) / 100);
          }
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load playback preferences: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setPlaybackSettingsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  useEffect(() => {
    skipIntervalRef.current = skipIntervalSeconds;
    if (isNotificationActive()) {
      const { currentTime, playing } = getPlaybackTiming();
      onUpdateNotificationState(playing ? 'playing' : 'paused', currentTime);
    }
    if (!playbackSettingsLoaded) return;
    void AsyncStorage.setItem(
      PLAYBACK_SETTINGS_KEY,
      JSON.stringify({
        gaplessPlayback,
        crossfadeSeconds,
        crossfadeCurve,
        fadeOnPlayPause,
        sleepTimerFadeOut,
        replayGainEnabled,
        skipIntervalSeconds,
        preservesPitch,
        visualizerEnabled,
      }),
    ).catch((error: unknown) => {
      setNotice(`Could not save playback preferences: ${errorMessage(error)}`);
    });
  }, [
    crossfadeCurve,
    crossfadeSeconds,
    fadeOnPlayPause,
    gaplessPlayback,
    getPlaybackTiming,
    isNotificationActive,
    onUpdateNotificationState,
    playbackSettingsLoaded,
    preservesPitch,
    replayGainEnabled,
    setNotice,
    skipIntervalSeconds,
    sleepTimerFadeOut,
    visualizerEnabled,
  ]);

  useEffect(() => {
    replayGainEnabledRef.current = replayGainEnabled;
    const activeTrack = getCurrentTrack();
    if (Platform.OS === 'web') {
      onSyncWebVolume(playerVolume, activeTrack, replayGainEnabled);
      return;
    }
    onSyncPreampGain(activeTrack, replayGainEnabled, equalizerSettings);
  }, [equalizerSettings, getCurrentTrack, onSyncPreampGain, onSyncWebVolume, playerVolume, replayGainEnabled]);

  useEffect(() => {
    if (!playbackSettingsLoaded) return;
    void AsyncStorage.setItem(PLAYER_THEME_KEY, playerTheme).catch((error: unknown) => {
      setNotice(`Could not save player theme: ${errorMessage(error)}`);
    });
  }, [playbackSettingsLoaded, playerTheme, setNotice]);

  useEffect(() => {
    if (!playbackSettingsLoaded) return;
    void AsyncStorage.setItem(PLAYBACK_SPEED_KEY, String(playbackSpeed)).catch(
      (error: unknown) => setNotice(`Could not save playback speed: ${errorMessage(error)}`),
    );
  }, [playbackSettingsLoaded, playbackSpeed, setNotice]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(REPEAT_MODE_KEY)
      .then((saved) => {
        if (!active) return;
        const normalized = reviewHelpers.normalizeRepeatMode(
          saved === 'true' ? 'one' : saved === 'false' ? 'off' : saved,
        );
        setIsRepeating(normalized === 'one');
        setIsRepeatAll(normalized === 'all');
        void AsyncStorage.setItem(REPEAT_MODE_KEY, normalized).catch(
          (error: unknown) => setNotice(`Could not normalize repeat preference: ${errorMessage(error)}`),
        );
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load repeat preference: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setRepeatModeLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  useEffect(() => {
    if (!repeatModeLoaded) return;
    const repeatMode = isRepeating ? 'one' : isRepeatAll ? 'all' : 'off';
    void AsyncStorage.setItem(REPEAT_MODE_KEY, repeatMode).catch(
      (error: unknown) => setNotice(`Could not save repeat preference: ${errorMessage(error)}`),
    );
  }, [isRepeatAll, isRepeating, repeatModeLoaded, setNotice]);

  const sleepAndEq = useMusicSleepAndEqPresets({
    setNotice,
    audioRouteName,
    getCurrentTrack,
    replayGainEnabledRef,
    equalizerSettings,
    equalizerSettingsRef,
    sleepTimerFadeOut,
    onApplySleepFadeScale,
    onApplyEqualizerSettings,
    onSleepTimerExpire,
  });

  const changeVolume = useCallback(
    (value: number) => {
      volumeChangeVersion.current += 1;
      setPlayerVolume(value);
      if (Platform.OS === 'web') {
        try {
          onSyncWebVolume(value, getCurrentTrack(), replayGainEnabledRef.current);
        } catch (error) {
          setNotice(`Could not change playback volume: ${errorMessage(error)}`);
        }
        return;
      }

      void VolumeManager.setVolume(value, {
        showUI: false,
        ...(Platform.OS === 'android' ? { type: 'music' as const } : {}),
      }).catch((error: unknown) => {
        setNotice(`Could not change system media volume: ${errorMessage(error)}`);
        void VolumeManager.getVolume()
          .then(({ volume }) => setPlayerVolume(volume))
          .catch((readError: unknown) => {
            setNotice(`Could not refresh system media volume: ${errorMessage(readError)}`);
          });
      });
    },
    [getCurrentTrack, onSyncWebVolume, setNotice],
  );

  const refreshSystemVolume = useCallback(
    (onDone: () => void) => {
      if (Platform.OS === 'web') {
        onDone();
        return;
      }
      const requestVersion = volumeChangeVersion.current;
      void VolumeManager.getVolume()
        .then(({ volume }) => {
          if (volumeChangeVersion.current === requestVersion) setPlayerVolume(volume);
          onDone();
        })
        .catch((error: unknown) => {
          setNotice(`Could not read system media volume: ${errorMessage(error)}`);
          onDone();
        });
    },
    [setNotice],
  );

  return {
    reduceMotion,
    playerVolume,
    playerVolumeRef,
    playbackSpeed,
    setPlaybackSpeed,
    playbackSpeedRef,
    preservesPitch,
    setPreservesPitch,
    isShuffling,
    setIsShuffling,
    isRepeating,
    setIsRepeating,
    isRepeatAll,
    setIsRepeatAll,
    isRepeatAllRef,
    ...sleepAndEq,
    gaplessPlayback,
    setGaplessPlayback,
    replayGainEnabled,
    setReplayGainEnabled,
    replayGainEnabledRef,
    skipIntervalSeconds,
    setSkipIntervalSeconds,
    skipIntervalRef,
    visualizerEnabled,
    setVisualizerEnabled,
    crossfadeSeconds,
    setCrossfadeSeconds,
    crossfadeCurve,
    setCrossfadeCurve,
    crossfadeCurveRef,
    fadeOnPlayPause,
    setFadeOnPlayPause,
    fadeOnPlayPauseRef,
    sleepTimerFadeOut,
    setSleepTimerFadeOut,
    playerTheme,
    setPlayerTheme,
    audioRouteName,
    setAudioRouteName,
    audioRoutePreference,
    setAudioRoutePreference,
    changeVolume,
    refreshSystemVolume,
  };
}
