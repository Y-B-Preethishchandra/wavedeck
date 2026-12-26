import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EQUALIZER_BANDS, isEqualizerSettings } from '../../components/music/equalizer/EqualizerSheet';
import {
  CUSTOM_EQ_PRESETS_KEY,
  EQUALIZER_KEY,
  SLEEP_TIMER_KEY,
} from '../../constants/music';
import { type EqualizerSettings } from '../../types/equalizer';
import { type CustomEqualizerPreset, type Track } from '../../types/music';
import { errorMessage } from '../../utils/music/musicUtils';

interface UseMusicSleepAndEqPresetsParams {
  setNotice: (message: string) => void;
  audioRouteName: string;
  getCurrentTrack: () => Track | null;
  replayGainEnabledRef: React.RefObject<boolean>;
  equalizerSettings: EqualizerSettings;
  equalizerSettingsRef: React.RefObject<EqualizerSettings>;
  sleepTimerFadeOut: boolean;
  onApplySleepFadeScale?: (scale: number) => void;
  onApplyEqualizerSettings: (
    settings: EqualizerSettings,
    activeTrack: Track | null,
    replayGainEnabled: boolean,
  ) => void;
  onSleepTimerExpire: () => void;
}

export function useMusicSleepAndEqPresets({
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
}: UseMusicSleepAndEqPresetsParams) {
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState(0);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepTimerRemainingMinutes, setSleepTimerRemainingMinutes] = useState(0);
  const [stopAfterCurrentTrack, setStopAfterCurrentTrack] = useState(false);
  const stopAfterCurrentTrackRef = useRef(false);
  const [isSleepTimerOpen, setIsSleepTimerOpen] = useState(false);
  const [iptvSleepPauseVersion, setIptvSleepPauseVersion] = useState(0);

  const [equalizerLoaded, setEqualizerLoaded] = useState(false);
  const [customEqPresets, setCustomEqPresets] = useState<CustomEqualizerPreset[]>([]);
  const [customEqPresetsLoaded, setCustomEqPresetsLoaded] = useState(false);
  const lastAppliedRouteRef = useRef<string | null>(null);

  const onApplyEqRef = useRef(onApplyEqualizerSettings);
  const onSleepExpireRef = useRef(onSleepTimerExpire);
  const onSleepFadeScaleRef = useRef(onApplySleepFadeScale);
  const sleepTimerFadeOutRef = useRef(sleepTimerFadeOut);
  useEffect(() => {
    onApplyEqRef.current = onApplyEqualizerSettings;
    onSleepExpireRef.current = onSleepTimerExpire;
    onSleepFadeScaleRef.current = onApplySleepFadeScale;
    sleepTimerFadeOutRef.current = sleepTimerFadeOut;
    if (!sleepTimerFadeOut) {
      onApplySleepFadeScale?.(1);
    }
  }, [onApplyEqualizerSettings, onApplySleepFadeScale, onSleepTimerExpire, sleepTimerFadeOut]);

  useEffect(() => {
    stopAfterCurrentTrackRef.current = stopAfterCurrentTrack;
  }, [stopAfterCurrentTrack]);

  useEffect(() => {
    void AsyncStorage.getItem(SLEEP_TIMER_KEY)
      .then((saved) => {
        if (!saved) return;
        const parsed: unknown = JSON.parse(saved);
        if (typeof parsed !== 'number' || !Number.isFinite(parsed)) return;
        if (parsed <= Date.now()) {
          void AsyncStorage.removeItem(SLEEP_TIMER_KEY).catch(() => undefined);
          return;
        }
        setSleepTimerEndsAt(parsed);
      })
      .catch((error: unknown) => {
        setNotice(`Could not restore sleep timer: ${errorMessage(error)}`);
      });
  }, [setNotice]);

  useEffect(() => {
    if (sleepTimerEndsAt === null) {
      onSleepFadeScaleRef.current?.(1);
      return;
    }
    void AsyncStorage.setItem(SLEEP_TIMER_KEY, JSON.stringify(sleepTimerEndsAt)).catch(
      (error: unknown) => setNotice(`Could not save sleep timer: ${errorMessage(error)}`),
    );
    const remainingTimer = setInterval(() => {
      const remainingMs = sleepTimerEndsAt - Date.now();
      setSleepTimerRemainingMinutes(
        remainingMs <= 0 ? 0 : Math.ceil(remainingMs / 60_000),
      );
      if (sleepTimerFadeOutRef.current && remainingMs > 0 && remainingMs <= 10_000) {
        onSleepFadeScaleRef.current?.(Math.max(0.05, remainingMs / 10_000));
      } else if (remainingMs > 0) {
        onSleepFadeScaleRef.current?.(1);
      }
      if (remainingMs <= 0) clearInterval(remainingTimer);
    }, 250);
    const timeout = setTimeout(() => {
      onSleepExpireRef.current();
      onSleepFadeScaleRef.current?.(1);
      setIptvSleepPauseVersion((version) => version + 1);
      setSleepTimerEndsAt(null);
      setSleepTimerMinutes(0);
      setSleepTimerRemainingMinutes(0);
      void AsyncStorage.removeItem(SLEEP_TIMER_KEY).catch(() => undefined);
      setNotice('Sleep timer stopped playback.');
    }, Math.max(0, sleepTimerEndsAt - Date.now()));
    return () => {
      clearInterval(remainingTimer);
      clearTimeout(timeout);
    };
  }, [setNotice, sleepTimerEndsAt]);

  const extendSleepTimer = useCallback(
    (extraMinutes: number) => {
      if (!Number.isFinite(extraMinutes) || extraMinutes <= 0) return;
      setStopAfterCurrentTrack(false);
      setSleepTimerEndsAt((current) => {
        const base = current !== null && current > Date.now() ? current : Date.now();
        const nextEnd = base + extraMinutes * 60_000;
        const totalRemainingMin = Math.max(1, Math.ceil((nextEnd - Date.now()) / 60_000));
        setSleepTimerMinutes(totalRemainingMin);
        setSleepTimerRemainingMinutes(totalRemainingMin);
        return nextEnd;
      });
      onSleepFadeScaleRef.current?.(1);
      setNotice(`Sleep timer extended by ${extraMinutes} minutes.`);
    },
    [setNotice],
  );

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(EQUALIZER_KEY)
      .then((saved) => {
        if (!active || saved === null) return;
        const parsed: unknown = JSON.parse(saved);
        if (!isEqualizerSettings(parsed)) {
          throw new Error('Saved equalizer settings are invalid.');
        }
        onApplyEqRef.current(parsed, getCurrentTrack(), replayGainEnabledRef.current);
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load equalizer settings: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setEqualizerLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [getCurrentTrack, replayGainEnabledRef, setNotice]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(CUSTOM_EQ_PRESETS_KEY)
      .then((saved) => {
        if (!active || !saved) return;
        const parsed: unknown = JSON.parse(saved);
        if (!Array.isArray(parsed)) return;
        const validPresets = parsed.filter((item): item is CustomEqualizerPreset => {
          if (typeof item !== 'object' || item === null) return false;
          const candidate = item as Partial<CustomEqualizerPreset>;
          return (
            typeof candidate.id === 'string' &&
            typeof candidate.name === 'string' &&
            Array.isArray(candidate.bands) &&
            candidate.bands.length === EQUALIZER_BANDS.length &&
            candidate.bands.every(
              (band) => typeof band === 'number' && Number.isFinite(band) && band >= -12 && band <= 12,
            ) &&
            (candidate.preampDb === undefined ||
              (typeof candidate.preampDb === 'number' &&
                Number.isFinite(candidate.preampDb) &&
                candidate.preampDb >= -12 &&
                candidate.preampDb <= 12)) &&
            (candidate.routeName === undefined || typeof candidate.routeName === 'string')
          );
        });
        setCustomEqPresets(validPresets);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCustomEqPresetsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!customEqPresetsLoaded) return;
    void AsyncStorage.setItem(CUSTOM_EQ_PRESETS_KEY, JSON.stringify(customEqPresets)).catch(
      () => undefined,
    );
  }, [customEqPresets, customEqPresetsLoaded]);

  useEffect(() => {
    if (!equalizerLoaded) return;
    const normalizedRoute = audioRouteName.trim().toLocaleLowerCase();
    if (!normalizedRoute || normalizedRoute === 'system default') {
      lastAppliedRouteRef.current = normalizedRoute;
      return;
    }
    if (lastAppliedRouteRef.current === normalizedRoute) return;
    lastAppliedRouteRef.current = normalizedRoute;
    const matched = customEqPresets.find((preset) => {
      const key = preset.routeName?.trim().toLocaleLowerCase();
      return Boolean(
        key && (normalizedRoute === key || normalizedRoute.includes(key) || key.includes(normalizedRoute)),
      );
    });
    if (matched) {
      onApplyEqRef.current(
        {
          enabled: true,
          bands: [...matched.bands],
          preampDb: matched.preampDb ?? equalizerSettingsRef.current.preampDb ?? 0,
        },
        getCurrentTrack(),
        replayGainEnabledRef.current,
      );
      setNotice(`Applied equalizer preset “${matched.name}” for ${audioRouteName}.`);
    }
  }, [
    audioRouteName,
    customEqPresets,
    equalizerLoaded,
    equalizerSettingsRef,
    getCurrentTrack,
    replayGainEnabledRef,
    setNotice,
  ]);

  useEffect(() => {
    if (!equalizerLoaded) return;
    const timeout = setTimeout(() => {
      void AsyncStorage.setItem(EQUALIZER_KEY, JSON.stringify(equalizerSettings)).catch(
        (error: unknown) => setNotice(`Could not save equalizer settings: ${errorMessage(error)}`),
      );
    }, 300);
    return () => clearTimeout(timeout);
  }, [equalizerLoaded, equalizerSettings, setNotice]);

  const saveCustomEqPreset = useCallback(
    (name: string, routeName?: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const nextPreset: CustomEqualizerPreset = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        bands: [...equalizerSettings.bands],
        preampDb: equalizerSettings.preampDb ?? 0,
        ...(routeName ? { routeName } : {}),
      };
      setCustomEqPresets((current) => [...current, nextPreset]);
      setNotice(`Equalizer preset “${trimmed}” saved.`);
    },
    [equalizerSettings.bands, equalizerSettings.preampDb, setNotice],
  );

  const deleteCustomEqPreset = useCallback(
    (id: string) => {
      setCustomEqPresets((current) => current.filter((preset) => preset.id !== id));
      setNotice('Custom equalizer preset deleted.');
    },
    [setNotice],
  );

  const renameCustomEqPreset = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setCustomEqPresets((current) =>
        current.map((preset) => (preset.id === id ? { ...preset, name: trimmed } : preset)),
      );
      setNotice(`Equalizer preset renamed to “${trimmed}”.`);
    },
    [setNotice],
  );

  return {
    sleepTimerMinutes,
    setSleepTimerMinutes,
    sleepTimerEndsAt,
    setSleepTimerEndsAt,
    sleepTimerRemainingMinutes,
    setSleepTimerRemainingMinutes,
    stopAfterCurrentTrack,
    setStopAfterCurrentTrack,
    stopAfterCurrentTrackRef,
    isSleepTimerOpen,
    setIsSleepTimerOpen,
    extendSleepTimer,
    iptvSleepPauseVersion,
    equalizerLoaded,
    customEqPresets,
    setCustomEqPresets,
    saveCustomEqPreset,
    deleteCustomEqPreset,
    renameCustomEqPreset,
  };
}
