import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import {
  MAX_RETRIES_PER_STREAM,
  QUALITY_LIMITS,
  REQUEST_TIMEOUT_MS,
  RETRY_BASE_DELAY_MS,
} from '../../constants/iptv';
import {
  loadStreamReliabilityStats,
  rankStreamUrlsByReliability,
  recordStreamReliabilityOutcome,
  type StreamReliabilityMap,
} from '../../services/iptvAi/streamReliabilityAi';
import type {
  PlaybackOverride,
  UseIptvRetryAndFailoverParams,
} from '../../types/iptvPlayback';
import {
  type Channel,
  classifyWebPlaybackError,
  getUnsupportedPlaybackOptionError,
} from '../../utils/iptv/playlist';
import { buildVideoSource, isNativePlayerUrl } from '../../utils/iptv/videoSource';

export type { PlaybackOverride };

export function useIptvRetryAndFailover({
  active,
  isOffline,
  isCasting,
  isUsingVlc,
  isSmartFailoverEnabled,
  selectedChannel,
  status,
  playbackErrorMessage,
  playbackOverride,
  setPlaybackOverride,
  playerRef,
  nativeStatusRef,
  vlcDesiredPlayingRef,
  nativeDesiredPlayingRef,
  systemPausedNativeRef,
  setVlcError,
  setVlcIsPlaying,
  setVlcIsLoading,
  setIsRetrying,
  setRecoveryMessage,
  activateVlcCandidate,
}: UseIptvRetryAndFailoverParams) {
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const streamIndexRef = useRef(0);
  const qualityLimitIndexRef = useRef(0);
  const nativeLoadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeStreamUrlRef = useRef<string | null>(null);
  const sourceLoadingRef = useRef(false);
  const attemptStartedAtRef = useRef<number>(0);
  const streamStatsRef = useRef<StreamReliabilityMap>({});
  useEffect(() => {
    void loadStreamReliabilityStats().then((stats) => {
      streamStatsRef.current = stats;
    });
  }, []);

  const getOrderedStreamUrls = useCallback(
    (channel: Channel): string[] => {
      const all = [channel.url, ...(channel.fallbackUrls ?? [])];
      if ((isSmartFailoverEnabled && !isSmartFailoverEnabled()) || all.length <= 1) return all;
      return rankStreamUrlsByReliability(all, streamStatsRef.current);
    },
    [isSmartFailoverEnabled],
  );
  const staleErrorRef = useRef<{ ignore: boolean; message: string | undefined }>({
    ignore: false,
    message: undefined,
  });
  const playbackErrorMessageRef = useRef(playbackErrorMessage);
  useEffect(() => {
    playbackErrorMessageRef.current = playbackErrorMessage;
  }, [playbackErrorMessage]);
  const [loadingAttemptTick, setLoadingAttemptTick] = useState(0);

  const [diagnostics, setDiagnostics] = useState<{
    activeStreamUrl: string | null;
    qualityLimitIndex: number;
    streamIndex: number;
    retryAttempt: number;
  }>({
    activeStreamUrl: null,
    qualityLimitIndex: 0,
    streamIndex: 0,
    retryAttempt: 0,
  });

  const syncDiagnostics = useCallback(() => {
    setDiagnostics({
      activeStreamUrl: activeStreamUrlRef.current,
      qualityLimitIndex: qualityLimitIndexRef.current,
      streamIndex: streamIndexRef.current,
      retryAttempt: retryAttemptRef.current,
    });
  }, []);

  const clearTimers = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    if (nativeLoadingTimerRef.current) clearTimeout(nativeLoadingTimerRef.current);
    nativeLoadingTimerRef.current = null;
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }, []);

  const resetRetryState = useCallback(
    (initialUrl: string | null, markLoading = false) => {
      clearTimers();
      retryAttemptRef.current = 0;
      streamIndexRef.current = 0;
      qualityLimitIndexRef.current = 0;
      activeStreamUrlRef.current = initialUrl;
      attemptStartedAtRef.current = Date.now();
      sourceLoadingRef.current = markLoading;
      staleErrorRef.current =
        nativeStatusRef.current === 'error'
          ? { ignore: true, message: playbackErrorMessageRef.current }
          : { ignore: false, message: undefined };
      queueMicrotask(syncDiagnostics);
    },
    [clearTimers, nativeStatusRef, syncDiagnostics],
  );

  const switchToNativeUrl = useCallback(
    (
      channel: Channel,
      nextUrl: string,
      candidateIndex: number,
      message: string,
      {
        resetVlc = false,
        retrying = false,
        syncSourceLoadingFromStatus = false,
      }: {
        resetVlc?: boolean;
        retrying?: boolean;
        syncSourceLoadingFromStatus?: boolean;
      } = {},
    ): { supported: boolean; error?: string } => {
      const nativeError = getUnsupportedPlaybackOptionError(
        channel,
        Platform.OS === 'web' ? 'web' : 'native',
      );
      if (nativeError) {
        systemPausedNativeRef.current = true;
        nativeDesiredPlayingRef.current = false;
        playerRef.current.pause();
        return { supported: false, error: nativeError };
      }
      if (Platform.OS !== 'web') playerRef.current.maxResolution = null;
      if (resetVlc) {
        vlcDesiredPlayingRef.current = false;
      }
      if (syncSourceLoadingFromStatus) {
        sourceLoadingRef.current = true;
        staleErrorRef.current =
          nativeStatusRef.current === 'error'
            ? { ignore: true, message: playbackErrorMessageRef.current }
            : { ignore: false, message: undefined };
      }
      systemPausedNativeRef.current = false;
      nativeDesiredPlayingRef.current = true;
      playerRef.current.replace(buildVideoSource(channel, nextUrl));
      playerRef.current.play();
      setLoadingAttemptTick((tick) => tick + 1);
      setPlaybackOverride({
        channelId: channel.id,
        mode: 'native',
        url: nextUrl,
        candidateIndex,
      });
      setRecoveryMessage(message);
      if (retrying) setIsRetrying(true);
      return { supported: true };
    },
    [
      nativeDesiredPlayingRef,
      nativeStatusRef,
      playerRef,
      setIsRetrying,
      setPlaybackOverride,
      setRecoveryMessage,
      systemPausedNativeRef,
      vlcDesiredPlayingRef,
    ],
  );

  useEffect(() => {
    if (!active || isCasting || !selectedChannel || isUsingVlc) return;

    if (status === 'idle' || status === 'loading' || status === 'readyToPlay') {
      sourceLoadingRef.current = true;
      staleErrorRef.current = { ignore: false, message: undefined };
    }

    if (status === 'loading') {
      sourceLoadingRef.current = true;
      if (nativeLoadingTimerRef.current) clearTimeout(nativeLoadingTimerRef.current);
      nativeLoadingTimerRef.current = setTimeout(() => {
        nativeLoadingTimerRef.current = null;
        setIsRetrying(false);
        const streamUrls = getOrderedStreamUrls(selectedChannel);
        const nextIndex = Math.min(streamIndexRef.current + 1, streamUrls.length - 1);
        if (nextIndex > streamIndexRef.current && nextIndex < streamUrls.length) {
          if (activeStreamUrlRef.current) {
            void recordStreamReliabilityOutcome(activeStreamUrlRef.current, { success: false })
              .then((stats) => {
                streamStatsRef.current = stats;
              });
          }
          const nextUrl = streamUrls[nextIndex];
          streamIndexRef.current = nextIndex;
          activeStreamUrlRef.current = nextUrl;
          attemptStartedAtRef.current = Date.now();
          syncDiagnostics();
          if (!isNativePlayerUrl(nextUrl)) {
            activateVlcCandidate(
              selectedChannel,
              nextUrl,
              nextIndex,
              'The stream did not respond. Trying another source with VLC…',
            );
            return;
          }
          const result = switchToNativeUrl(
            selectedChannel,
            nextUrl,
            nextIndex,
            'The stream did not respond. Trying another source…',
          );
          if (!result.supported && result.error) {
            setVlcError(result.error);
            setRecoveryMessage(result.error);
          }
        } else {
          if (Platform.OS === 'web') {
            systemPausedNativeRef.current = true;
            nativeDesiredPlayingRef.current = false;
            playerRef.current.pause();
          }
          activateVlcCandidate(
            selectedChannel,
            activeStreamUrlRef.current ?? selectedChannel.url,
            streamIndexRef.current,
            Platform.OS === 'web'
              ? 'The stream did not respond in time. Check the source or try again.'
              : 'The stream did not respond. Trying this stream with VLC…',
          );
        }
      }, REQUEST_TIMEOUT_MS);
      return () => {
        if (nativeLoadingTimerRef.current) {
          clearTimeout(nativeLoadingTimerRef.current);
          nativeLoadingTimerRef.current = null;
        }
      };
    }

    if (nativeLoadingTimerRef.current) {
      clearTimeout(nativeLoadingTimerRef.current);
      nativeLoadingTimerRef.current = null;
    }

    if (status === 'readyToPlay') {
      if (activeStreamUrlRef.current) {
        const startupMs =
          attemptStartedAtRef.current > 0
            ? Math.max(0, Date.now() - attemptStartedAtRef.current)
            : undefined;
        void recordStreamReliabilityOutcome(activeStreamUrlRef.current, {
          success: true,
          startupMs,
        }).then((stats) => {
          streamStatsRef.current = stats;
        });
      }
      sourceLoadingRef.current = true;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
      retryAttemptRef.current = 0;
      queueMicrotask(() => {
        setRecoveryMessage('');
        setIsRetrying(false);
        syncDiagnostics();
      });
      return;
    }

    if (status !== 'error' || !sourceLoadingRef.current) return;
    if (
      staleErrorRef.current.ignore &&
      playbackErrorMessage === staleErrorRef.current.message
    ) {
      return;
    }
    staleErrorRef.current = { ignore: false, message: undefined };

    queueMicrotask(() => setIsRetrying(false));
    if (retryTimerRef.current) {
      if (isOffline) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      } else {
        return;
      }
    }

    if (isOffline) {
      queueMicrotask(() => {
        setRecoveryMessage('No internet connection. Playback will retry when you reconnect.');
      });
      return;
    }

    if (retryAttemptRef.current < MAX_RETRIES_PER_STREAM) {
      retryAttemptRef.current += 1;
      const nextQualityIndex = Math.min(qualityLimitIndexRef.current + 1, QUALITY_LIMITS.length - 1);
      const qualityLimit = QUALITY_LIMITS[nextQualityIndex];
      const delay = RETRY_BASE_DELAY_MS * 2 ** (retryAttemptRef.current - 1);
      const qualityMessage = Platform.OS === 'web'
        ? ' Quality limits are managed by the browser.'
        : qualityLimit ? ` Limiting adaptive quality to ${qualityLimit.height}p.` : '';
      const msg = `Stream interrupted. Retry ${retryAttemptRef.current}/${MAX_RETRIES_PER_STREAM} in ${Math.ceil(delay / 1000)}s.${qualityMessage}`;
      queueMicrotask(() => {
        setRecoveryMessage(msg);
        syncDiagnostics();
      });
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        qualityLimitIndexRef.current = nextQualityIndex;
        syncDiagnostics();
        if (Platform.OS !== 'web') playerRef.current.maxResolution = QUALITY_LIMITS[nextQualityIndex];
        setIsRetrying(true);
        if (activeStreamUrlRef.current) {
          playerRef.current.replace(buildVideoSource(selectedChannel, activeStreamUrlRef.current));
          playerRef.current.play();
          setLoadingAttemptTick((tick) => tick + 1);
        }
      }, delay);
      return;
    }

    if (activeStreamUrlRef.current) {
      void recordStreamReliabilityOutcome(activeStreamUrlRef.current, { success: false })
        .then((stats) => {
          streamStatsRef.current = stats;
        });
    }

    const streamUrls = getOrderedStreamUrls(selectedChannel);
    const nextStreamIndex = streamIndexRef.current + 1;
    if (nextStreamIndex < streamUrls.length) {
      const nextUrl = streamUrls[nextStreamIndex];
      streamIndexRef.current = nextStreamIndex;
      activeStreamUrlRef.current = nextUrl;
      attemptStartedAtRef.current = Date.now();
      retryAttemptRef.current = 0;
      qualityLimitIndexRef.current = 0;
      if (!isNativePlayerUrl(nextUrl)) {
        queueMicrotask(() => {
          syncDiagnostics();
          activateVlcCandidate(selectedChannel, nextUrl, nextStreamIndex, 'Trying this backup stream with VLC…');
        });
        return;
      }
      queueMicrotask(() => {
        syncDiagnostics();
        const result = switchToNativeUrl(
          selectedChannel,
          nextUrl,
          nextStreamIndex,
          `Primary stream unavailable. Trying backup stream ${nextStreamIndex} of ${streamUrls.length - 1}…`,
          { retrying: true },
        );
        if (!result.supported && result.error) {
          setIsRetrying(false);
          setVlcError(result.error);
          setRecoveryMessage(result.error);
        }
      });
      return;
    }

    if (Platform.OS !== 'web') {
      queueMicrotask(() => {
        syncDiagnostics();
        activateVlcCandidate(
          selectedChannel,
          activeStreamUrlRef.current ?? selectedChannel.url,
          streamIndexRef.current,
          'Trying this stream with VLC…',
        );
      });
      return;
    }

    const webMessage = classifyWebPlaybackError(activeStreamUrlRef.current ?? selectedChannel.url, {
      pageProtocol:
        typeof globalThis.location?.protocol === 'string'
          ? globalThis.location.protocol
          : undefined,
      playerErrorMessage: playbackErrorMessage,
    });
    queueMicrotask(() => setRecoveryMessage(webMessage));
  }, [
    activateVlcCandidate,
    active,
    getOrderedStreamUrls,
    isCasting,
    isOffline,
    isUsingVlc,
    loadingAttemptTick,
    nativeDesiredPlayingRef,
    playbackErrorMessage,
    playerRef,
    selectedChannel,
    setIsRetrying,
    setRecoveryMessage,
    setVlcError,
    status,
    switchToNativeUrl,
    syncDiagnostics,
    systemPausedNativeRef,
  ]);

  const retryPlayback = useCallback(() => {
    if (!selectedChannel || isCasting) return;
    clearTimers();
    const initialUrl = getOrderedStreamUrls(selectedChannel)[0] ?? selectedChannel.url;
    retryAttemptRef.current = 0;
    streamIndexRef.current = 0;
    qualityLimitIndexRef.current = 0;
    activeStreamUrlRef.current = initialUrl;
    attemptStartedAtRef.current = Date.now();
    sourceLoadingRef.current = false;

    if (!isNativePlayerUrl(initialUrl)) {
      syncDiagnostics();
      if (
        activateVlcCandidate(
          selectedChannel,
          initialUrl,
          0,
          'Retrying the primary stream with VLC…',
          { bumpRetryKey: true },
        )
      ) {
        setIsRetrying(true);
      }
      return;
    }

    setVlcError('');
    setVlcIsPlaying(false);
    setVlcIsLoading(false);
    const result = switchToNativeUrl(
      selectedChannel,
      initialUrl,
      0,
      'Retrying the primary stream…',
      { resetVlc: true, retrying: true, syncSourceLoadingFromStatus: true },
    );
    if (result.supported && !isNativePlayerUrl(selectedChannel.url)) {
      setPlaybackOverride({
        channelId: selectedChannel.id,
        mode: 'native',
        url: initialUrl,
        candidateIndex: 0,
      });
    } else if (initialUrl === selectedChannel.url) {
      setPlaybackOverride(null);
    }
    if (!result.supported && result.error) {
      vlcDesiredPlayingRef.current = false;
      setVlcError(result.error);
      setIsRetrying(false);
      setRecoveryMessage(result.error);
    }
    syncDiagnostics();
  }, [
    activateVlcCandidate,
    clearTimers,
    getOrderedStreamUrls,
    isCasting,
    selectedChannel,
    setIsRetrying,
    setPlaybackOverride,
    setRecoveryMessage,
    setVlcError,
    setVlcIsLoading,
    setVlcIsPlaying,
    switchToNativeUrl,
    syncDiagnostics,
    vlcDesiredPlayingRef,
  ]);

  const onVlcError = useCallback(
    (message: string) => {
      if (!selectedChannel) {
        setVlcError(message);
        setRecoveryMessage(message);
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setIsRetrying(false);
        return;
      }
      const candidates = getOrderedStreamUrls(selectedChannel);
      if (activeStreamUrlRef.current) {
        void recordStreamReliabilityOutcome(activeStreamUrlRef.current, { success: false })
          .then((stats) => {
            streamStatsRef.current = stats;
          });
      }
      const currentIndex =
        playbackOverride?.channelId === selectedChannel.id
          ? playbackOverride.candidateIndex
          : streamIndexRef.current;
      const nextIndex = Math.max(0, currentIndex) + 1;
      if (nextIndex < candidates.length) {
        const nextUrl = candidates[nextIndex];
        streamIndexRef.current = nextIndex;
        activeStreamUrlRef.current = nextUrl;
        attemptStartedAtRef.current = Date.now();
        if (isNativePlayerUrl(nextUrl)) {
          retryAttemptRef.current = 0;
          qualityLimitIndexRef.current = 0;
          const result = switchToNativeUrl(
            selectedChannel,
            nextUrl,
            nextIndex,
            `Trying backup stream ${nextIndex + 1} of ${candidates.length}…`,
            { resetVlc: true, retrying: true, syncSourceLoadingFromStatus: true },
          );
          if (result.supported) {
            setVlcError('');
            setVlcIsPlaying(false);
            setVlcIsLoading(false);
            syncDiagnostics();
            return;
          }
        }
        syncDiagnostics();
        if (
          activateVlcCandidate(
            selectedChannel,
            nextUrl,
            nextIndex,
            `Trying backup stream ${nextIndex + 1} of ${candidates.length} with VLC…`,
            { bumpRetryKey: true },
          )
        ) {
          setIsRetrying(true);
        }
        return;
      }
      setVlcError(message);
      setRecoveryMessage(message);
      vlcDesiredPlayingRef.current = false;
      setVlcIsPlaying(false);
      setVlcIsLoading(false);
      setIsRetrying(false);
    },
    [
      activateVlcCandidate,
      getOrderedStreamUrls,
      playbackOverride,
      selectedChannel,
      setIsRetrying,
      setRecoveryMessage,
      setVlcError,
      setVlcIsLoading,
      setVlcIsPlaying,
      switchToNativeUrl,
      syncDiagnostics,
      vlcDesiredPlayingRef,
    ],
  );

  const recordStreamSuccess = useCallback((url: string | null | undefined) => {
    if (!url) return;
    const startupMs =
      attemptStartedAtRef.current > 0
        ? Math.max(0, Date.now() - attemptStartedAtRef.current)
        : undefined;
    void recordStreamReliabilityOutcome(url, {
      success: true,
      startupMs,
    }).then((stats) => {
      streamStatsRef.current = stats;
    });
  }, []);

  return {
    diagnostics,
    clearTimers,
    clearRetryTimer,
    resetRetryState,
    retryPlayback,
    onVlcError,
    getOrderedStreamUrls,
    recordStreamSuccess,
  };
}
