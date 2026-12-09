import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { AudioManager, PlaybackNotificationManager } from 'react-native-audio-api';
import { type Track } from '../../types/music';
import { errorMessage, getTrackArtworkUri } from '../../utils/music/musicUtils';
import {
  buildPlaybackNotificationPayload,
  resolveNotificationNavigationFlags,
} from '../../utils/music/playbackState';

interface NotificationActionHandlers {
  play: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  skipForward: (seconds: number) => void;
  skipBackward: (seconds: number) => void;
  stop: () => void;
  dismiss: () => void;
  getInterruptedCheck: () => { hasTrack: boolean; isPlaying: boolean };
}

interface UseMusicNotificationsParams {
  setNotice: (message: string) => void;
  setAudioRouteName: (name: string) => void;
  getCurrentTrack: () => Track | null;
  getPlaybackQueue: () => Track[];
  getPlaybackTiming: () => { currentTime: number; duration: number; playing: boolean };
  getPlaybackSpeed: () => number;
  getSkipInterval: () => number;
  getIsRepeatAll: () => boolean;
  actionHandlers: NotificationActionHandlers;
}

export function useMusicNotifications({
  setNotice,
  setAudioRouteName,
  getCurrentTrack,
  getPlaybackQueue,
  getPlaybackTiming,
  getPlaybackSpeed,
  getSkipInterval,
  getIsRepeatAll,
  actionHandlers,
}: UseMusicNotificationsParams) {
  const notificationPermissionRequested = useRef(false);
  const notificationPermissionDenied = useRef(false);
  const notificationQueueRef = useRef(Promise.resolve());
  const notificationGenerationRef = useRef(0);
  const notificationActiveRef = useRef(false);
  const notificationControlsStateRef = useRef<{
    initialized: boolean;
    hasNext: boolean;
    hasPrevious: boolean;
  }>({ initialized: false, hasNext: false, hasPrevious: false });
  const interruptedPlaybackRef = useRef(false);
  const actionsRef = useRef(actionHandlers);

  const gettersRef = useRef({
    getCurrentTrack,
    getPlaybackQueue,
    getPlaybackTiming,
    getPlaybackSpeed,
    getSkipInterval,
    getIsRepeatAll,
  });

  useEffect(() => {
    actionsRef.current = actionHandlers;
    gettersRef.current = {
      getCurrentTrack,
      getPlaybackQueue,
      getPlaybackTiming,
      getPlaybackSpeed,
      getSkipInterval,
      getIsRepeatAll,
    };
  });

  const isNotificationActive = useCallback(() => notificationActiveRef.current, []);

  const resetInterruption = useCallback(() => {
    interruptedPlaybackRef.current = false;
  }, []);

  const ensureNotificationPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
      const existingPermission = await AudioManager.checkNotificationPermissions();
      if (existingPermission === 'Granted') {
        notificationPermissionRequested.current = false;
        notificationPermissionDenied.current = false;
        return true;
      }
      if (notificationPermissionDenied.current) return false;
      if (notificationPermissionRequested.current) return false;
      notificationPermissionRequested.current = true;
      const permission = await AudioManager.requestNotificationPermissions();
      if (permission !== 'Granted') {
        notificationPermissionDenied.current = true;
        setNotice('Allow notifications to use Android background playback controls.');
        return false;
      }
      notificationPermissionDenied.current = false;
      return true;
    } catch (error) {
      setNotice(`Could not request playback notifications: ${errorMessage(error)}`);
      return false;
    }
  }, [setNotice]);

  const hideNotification = useCallback(
    ({ reportError = false }: { reportError?: boolean } = {}) => {
      notificationGenerationRef.current += 1;
      notificationActiveRef.current = false;
      notificationControlsStateRef.current = {
        initialized: false,
        hasNext: false,
        hasPrevious: false,
      };
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        'mediaSession' in navigator
      ) {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      }
      const nextOperation = notificationQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          await PlaybackNotificationManager.hide();
        })
        .catch((error: unknown) => {
          if (reportError) {
            setNotice(`Could not close playback controls: ${errorMessage(error)}`);
          }
        });
      notificationQueueRef.current = nextOperation;
    },
    [setNotice],
  );

  const updateNotification = useCallback(
    (
      state: 'playing' | 'paused',
      elapsedTime = gettersRef.current.getPlaybackTiming().currentTime,
      trackOverride?: Track | null,
      durationOverride?: number,
    ) => {
      const targetTrack =
        trackOverride !== undefined ? trackOverride : gettersRef.current.getCurrentTrack();
      if (!targetTrack) return;
      const { duration } = gettersRef.current.getPlaybackTiming();
      const resolvedDuration =
        durationOverride !== undefined
          ? durationOverride
          : duration > 0
            ? duration
            : targetTrack.duration ?? 0;
      const payload = buildPlaybackNotificationPayload({
        title: targetTrack.title,
        artist: targetTrack.artist,
        album: targetTrack.album,
        artworkUri:
          Platform.OS === 'web' ? undefined : getTrackArtworkUri(targetTrack),
        duration: resolvedDuration,
        elapsedTime,
        speed: gettersRef.current.getPlaybackSpeed(),
        state,
        skipInterval: gettersRef.current.getSkipInterval(),
      });
      const { hasNext, hasPrevious } = resolveNotificationNavigationFlags(
        gettersRef.current.getPlaybackQueue(),
        targetTrack.id,
        gettersRef.current.getIsRepeatAll(),
      );

      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        'mediaSession' in navigator
      ) {
        const webArt = getTrackArtworkUri(targetTrack);
        if (typeof MediaMetadata !== 'undefined') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: payload.title,
            artist: payload.artist,
            album: payload.album,
            ...(webArt ? { artwork: [{ src: webArt }] } : {}),
          });
        }
        navigator.mediaSession.playbackState = state;
        try {
          if (
            typeof navigator.mediaSession.setPositionState === 'function' &&
            payload.duration > 0
          ) {
            navigator.mediaSession.setPositionState({
              duration: payload.duration,
              playbackRate: state === 'playing' ? payload.speed : 0,
              position: payload.elapsedTime,
            });
          }
        } catch {
          // Browsers reject position updates before media metadata settles.
        }
        notificationActiveRef.current = true;
        notificationControlsStateRef.current = {
          initialized: true,
          hasNext,
          hasPrevious,
        };
        return;
      }

      const showGeneration = ++notificationGenerationRef.current;
      notificationActiveRef.current = true;
      const nextOperation = notificationQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (showGeneration !== notificationGenerationRef.current) return;
          const granted = await ensureNotificationPermission();
          if (!granted || showGeneration !== notificationGenerationRef.current) {
            if (!granted && showGeneration === notificationGenerationRef.current) {
              notificationActiveRef.current = false;
            }
            return;
          }
          await PlaybackNotificationManager.show(payload);
          if (showGeneration !== notificationGenerationRef.current) return;
          const prevControls = notificationControlsStateRef.current;
          if (!prevControls.initialized) {
            await PlaybackNotificationManager.enableControl('play', true);
            await PlaybackNotificationManager.enableControl('pause', true);
            await PlaybackNotificationManager.enableControl('stop', true);
            await PlaybackNotificationManager.enableControl('seekTo', true);
            await PlaybackNotificationManager.enableControl('skipForward', true);
            await PlaybackNotificationManager.enableControl('skipBackward', true);
            await PlaybackNotificationManager.enableControl('nextTrack', hasNext);
            await PlaybackNotificationManager.enableControl('previousTrack', hasPrevious);
            if (showGeneration === notificationGenerationRef.current) {
              notificationControlsStateRef.current = {
                initialized: true,
                hasNext,
                hasPrevious,
              };
            }
          } else if (
            prevControls.hasNext !== hasNext ||
            prevControls.hasPrevious !== hasPrevious
          ) {
            if (prevControls.hasNext !== hasNext) {
              await PlaybackNotificationManager.enableControl('nextTrack', hasNext);
            }
            if (prevControls.hasPrevious !== hasPrevious) {
              await PlaybackNotificationManager.enableControl('previousTrack', hasPrevious);
            }
            if (showGeneration === notificationGenerationRef.current) {
              notificationControlsStateRef.current = {
                initialized: true,
                hasNext,
                hasPrevious,
              };
            }
          }
        })
        .catch((error: unknown) => {
          if (showGeneration === notificationGenerationRef.current) {
            notificationActiveRef.current = false;
            notificationControlsStateRef.current = {
              initialized: false,
              hasNext: false,
              hasPrevious: false,
            };
          }
          setNotice(`Could not update playback controls: ${errorMessage(error)}`);
        });
      notificationQueueRef.current = nextOperation;
    },
    [ensureNotificationPermission, setNotice],
  );

  const syncNotificationNavigationIfChanged = useCallback(
    (queue: Track[], currentTrack: Track | null, isRepeatAll: boolean) => {
      if (!notificationActiveRef.current || !currentTrack) return;
      const { hasNext, hasPrevious } = resolveNotificationNavigationFlags(
        queue,
        currentTrack.id,
        isRepeatAll,
      );
      const prevControls = notificationControlsStateRef.current;
      if (
        !prevControls.initialized ||
        prevControls.hasNext !== hasNext ||
        prevControls.hasPrevious !== hasPrevious
      ) {
        const { currentTime, playing } = gettersRef.current.getPlaybackTiming();
        updateNotification(playing ? 'playing' : 'paused', currentTime, currentTrack);
      }
    },
    [updateNotification],
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void AudioManager.getDevicesInfo()
      .then((devices) => {
        const outputs = devices.currentOutputs;
        const names = outputs
          .map((device) => device.name)
          .filter((name): name is string => typeof name === 'string' && name.length > 0);
        if (names.length > 0) setAudioRouteName(names.join(', '));
      })
      .catch(() => {
        setAudioRouteName('System default');
      });
  }, [setAudioRouteName]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    AudioManager.observeAudioInterruptions(true);
    const refreshRoute = () => {
      void AudioManager.getDevicesInfo()
        .then((devices) => {
          const names = devices.currentOutputs
            .map((device) => device.name)
            .filter((name): name is string => typeof name === 'string' && name.length > 0);
          setAudioRouteName(names.length > 0 ? names.join(', ') : 'System default');
        })
        .catch(() => {
          setAudioRouteName('System default');
        });
    };
    const routeSubscription = AudioManager.addSystemEventListener('routeChange', refreshRoute);
    const interruptionSubscription = AudioManager.addSystemEventListener(
      'interruption',
      (event) => {
        if (event.type === 'began') {
          const { hasTrack, isPlaying } = actionsRef.current.getInterruptedCheck();
          const wasPlaying = hasTrack && isPlaying;
          interruptedPlaybackRef.current = wasPlaying;
          if (wasPlaying) {
            actionsRef.current.pause();
            setNotice('Playback paused for an audio interruption.');
          }
        } else if (
          event.type === 'ended' &&
          event.shouldResume &&
          interruptedPlaybackRef.current
        ) {
          interruptedPlaybackRef.current = false;
          if (gettersRef.current.getCurrentTrack()) {
            actionsRef.current.play();
          }
        }
      },
    );
    return () => {
      routeSubscription.remove();
      interruptionSubscription.remove();
      AudioManager.observeAudioInterruptions(false);
    };
  }, [setAudioRouteName, setNotice]);

  useEffect(() => {
    const subscriptions = [
      PlaybackNotificationManager.addEventListener('playbackNotificationPlay', () =>
        actionsRef.current.play(),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationPause', () =>
        actionsRef.current.pause(),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationNextTrack', () =>
        actionsRef.current.next(),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationPreviousTrack', () =>
        actionsRef.current.previous(),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationSeekTo', (event) =>
        actionsRef.current.seek(event.value),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationSkipForward', (event) =>
        actionsRef.current.skipForward(event.value),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationSkipBackward', (event) =>
        actionsRef.current.skipBackward(event.value),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationStop', () =>
        actionsRef.current.stop(),
      ),
      PlaybackNotificationManager.addEventListener('playbackNotificationDismissed', () =>
        actionsRef.current.dismiss(),
      ),
    ];

    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      'mediaSession' in navigator
    ) {
      const session = navigator.mediaSession;
      try {
        session.setActionHandler('play', () => actionsRef.current.play());
        session.setActionHandler('pause', () => actionsRef.current.pause());
        session.setActionHandler('nexttrack', () => actionsRef.current.next());
        session.setActionHandler('previoustrack', () => actionsRef.current.previous());
        session.setActionHandler('stop', () => actionsRef.current.stop());
        session.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number') {
            actionsRef.current.seek(details.seekTime);
          }
        });
        session.setActionHandler('seekforward', (details) =>
          actionsRef.current.skipForward(
            details.seekOffset ?? gettersRef.current.getSkipInterval(),
          ),
        );
        session.setActionHandler('seekbackward', (details) =>
          actionsRef.current.skipBackward(
            details.seekOffset ?? gettersRef.current.getSkipInterval(),
          ),
        );
      } catch {
        // Ignore unsupported browser MediaSession action handlers.
      }
    }

    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        'mediaSession' in navigator
      ) {
        const actions: MediaSessionAction[] = [
          'play',
          'pause',
          'nexttrack',
          'previoustrack',
          'stop',
          'seekto',
          'seekforward',
          'seekbackward',
        ];
        actions.forEach((action) => {
          try {
            navigator.mediaSession.setActionHandler(action, null);
          } catch {
            // Best-effort MediaSession action cleanup.
          }
        });
      }
    };
  }, []);

  return {
    isNotificationActive,
    resetInterruption,
    hideNotification,
    updateNotification,
    syncNotificationNavigationIfChanged,
  };
}
