import { useEvent, useEventListener } from "expo";
import { type AudioTrack, type SubtitleTrack, useVideoPlayer, type VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

import type { VlcStreamPlayerHandle } from "../../components/iptv/VlcStreamPlayer.types";
import type { PlaybackOverride, UseIptvPlayerEngineParams } from "../../types/iptvPlayback";
import {
  type Channel,
  classifyWebPlaybackError,
  getUnsupportedPlaybackOptionError,
} from "../../utils/iptv/playlist";
import {
  buildVideoSource,
  isNativePlayerUrl,
  resolveChannelHeaders,
} from "../../utils/iptv/videoSource";
import { useIptvRetryAndFailover } from "./useIptvRetryAndFailover";
import { useIptvVodResume } from "./useIptvVodResume";

export function useIptvPlayerEngine({
  active,
  isOffline,
  selectedChannel,
  selectedSourceKey,
  sourceCustomHeaders,
  defaultUserAgent,
  isPlaybackActiveHere,
  activeEpisodePlayback,
  isCasting,
  setIsCasting,
  stopCastRef,
  settingsRef,
  aiEnabled = true,
  aiAutoLevelAudio = false,
  updateSettings,
  selectChannel,
  setNotice,
  setPlayerMenu,
  setIsPlayerFullscreen,
  onPlaybackEnded,
}: UseIptvPlayerEngineParams) {
  const [playbackOverride, setPlaybackOverride] = useState<PlaybackOverride | null>(null);
  const [vlcIsPlaying, setVlcIsPlaying] = useState(false);
  const [vlcIsLoading, setVlcIsLoading] = useState(false);
  const [vlcError, setVlcError] = useState("");
  const [vlcRetryKey, setVlcRetryKey] = useState(0);
  const [vlcAudioTracks, setVlcAudioTracks] = useState<{ id: number; name: string }[]>([]);
  const [vlcAudioTrackId, setVlcAudioTrackId] = useState<number | undefined>(undefined);
  const [vlcTextTracks, setVlcTextTracks] = useState<{ id: number; name: string }[]>([]);
  const [vlcTextTrackId, setVlcTextTrackId] = useState<number | undefined>(undefined);
  const [vlcRate, setVlcRate] = useState(1);
  const [vlcCurrentTime, setVlcCurrentTime] = useState(0);
  const [vlcDuration, setVlcDuration] = useState(0);
  const [livePausedAtMs, setLivePausedAtMs] = useState<number | null>(null);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [isRetrying, setIsRetrying] = useState(false);

  const videoViewRef = useRef<VideoView | null>(null);
  const vlcPlayerRef = useRef<VlcStreamPlayerHandle | null>(null);

  const channelOverride = selectedChannel &&
    playbackOverride?.channelId === selectedChannel.id
    ? playbackOverride
    : null;
  const isUsingVlc = Boolean(
    selectedChannel &&
      !selectedChannel.streamError &&
      (channelOverride
        ? channelOverride.mode === "vlc"
        : !isNativePlayerUrl(selectedChannel.url)),
  );
  const vlcStreamUrl =
    selectedChannel && !selectedChannel.streamError && isUsingVlc
      ? channelOverride?.url ?? selectedChannel.url
      : null;

  const player = useVideoPlayer(null, (videoPlayer) => {
    videoPlayer.staysActiveInBackground = false;
  });
  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const { status, error: playbackError } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const { isPlaying: nativeIsPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { playbackRate } = useEvent(player, "playbackRateChange", {
    playbackRate: player.playbackRate,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: player.currentTime,
    currentLiveTimestamp: player.currentLiveTimestamp,
    currentOffsetFromLive: player.currentOffsetFromLive,
    bufferedPosition: player.bufferedPosition,
  });
  const { availableSubtitleTracks } = useEvent(
    player,
    "availableSubtitleTracksChange",
    { availableSubtitleTracks: player.availableSubtitleTracks },
  );
  const { subtitleTrack } = useEvent(player, "subtitleTrackChange", {
    subtitleTrack: player.subtitleTrack,
  });
  const { availableAudioTracks } = useEvent(
    player,
    "availableAudioTracksChange",
    { availableAudioTracks: player.availableAudioTracks },
  );
  const { audioTrack } = useEvent(player, "audioTrackChange", {
    audioTrack: player.audioTrack,
  });

  useEventListener(player, "playToEnd", () => {
    onPlaybackEnded?.();
  });

  const isPlaying = isUsingVlc ? vlcIsPlaying : nativeIsPlaying;
  const nativeStatusRef = useRef(status);
  const loadedSourceKeyRef = useRef<string | null>(null);
  const vlcDesiredPlayingRef = useRef(false);
  const nativeDesiredPlayingRef = useRef(true);
  const systemPausedNativeRef = useRef(false);

  useEffect(() => {
    nativeStatusRef.current = status;
  }, [status]);

  useEffect(() => {
    playerRef.current.staysActiveInBackground = Boolean(
      isPlaybackActiveHere &&
        selectedChannel &&
        !selectedChannel.streamError &&
        !isCasting &&
        !isUsingVlc &&
        isPlaying,
    );
  }, [isCasting, isPlaybackActiveHere, isPlaying, isUsingVlc, selectedChannel]);

  useEffect(() => {
    if (nativeIsPlaying) {
      systemPausedNativeRef.current = false;
      nativeDesiredPlayingRef.current = true;
    } else if (
      isPlaybackActiveHere &&
      !isCasting &&
      !isUsingVlc &&
      !systemPausedNativeRef.current &&
      status === "readyToPlay"
    ) {
      nativeDesiredPlayingRef.current = false;
    }
  }, [isCasting, isPlaybackActiveHere, isUsingVlc, nativeIsPlaying, status]);

  const activateVlcCandidate = useCallback(
    (
      channel: Channel,
      url: string,
      candidateIndex: number,
      recoveryMessageText: string,
      { bumpRetryKey = false }: { bumpRetryKey?: boolean } = {},
    ) => {
      if (Platform.OS === "web") {
        setPlaybackOverride(null);
        vlcDesiredPlayingRef.current = false;
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setIsRetrying(false);
        setRecoveryMessage(
          isNativePlayerUrl(url)
            ? recoveryMessageText
            : classifyWebPlaybackError(url, {
              pageProtocol:
                typeof globalThis.location?.protocol === "string"
                  ? globalThis.location.protocol
                  : undefined,
            }),
        );
        return false;
      }
      const vlcCapabilityError = getUnsupportedPlaybackOptionError(channel, "vlc");
      if (vlcCapabilityError) {
        setPlaybackOverride(null);
        vlcDesiredPlayingRef.current = false;
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setIsRetrying(false);
        setVlcError(vlcCapabilityError);
        setRecoveryMessage(vlcCapabilityError);
        return false;
      }
      setPlaybackOverride({
        channelId: channel.id,
        mode: "vlc",
        url,
        candidateIndex,
      });
      vlcDesiredPlayingRef.current = true;
      if (bumpRetryKey) {
        setVlcRetryKey((current) => current + 1);
      }
      setVlcError("");
      setVlcIsLoading(true);
      setVlcIsPlaying(true);
      setRecoveryMessage(recoveryMessageText);
      systemPausedNativeRef.current = true;
      playerRef.current.pause();
      return true;
    },
    [],
  );

  const isSmartFailoverEnabled = useCallback(
    () =>
      settingsRef.current.aiEnabled !== false &&
      settingsRef.current.aiSmartFailoverEnabled !== false,
    [settingsRef],
  );

  const failover = useIptvRetryAndFailover({
    active,
    isOffline,
    isCasting,
    isUsingVlc,
    isSmartFailoverEnabled,
    selectedChannel,
    status,
    playbackErrorMessage: playbackError?.message,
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
  });
  const {
    clearTimers,
    clearRetryTimer,
    resetRetryState,
    getOrderedStreamUrls,
    recordStreamSuccess,
  } = failover;

  useEffect(() => {
    const activePlayer = playerRef.current;
    activePlayer.timeUpdateEventInterval =
      isPlaybackActiveHere && !isCasting && selectedChannel && !selectedChannel.streamError &&
        !isUsingVlc
        ? 1
        : 0;
    const clearTimersAndInterval = () => {
      activePlayer.timeUpdateEventInterval = 0;
      clearTimers();
    };
    const clearActivePlayer = () => {
      resetRetryState(null, false);
      systemPausedNativeRef.current = true;
      nativeDesiredPlayingRef.current = false;
      activePlayer.staysActiveInBackground = false;
      activePlayer.pause();
      activePlayer.replace(null);
      vlcDesiredPlayingRef.current = false;
    };

    if (!isPlaybackActiveHere || isCasting) {
      clearRetryTimer();
      systemPausedNativeRef.current = true;
      activePlayer.pause();
      queueMicrotask(() => setIsRetrying(false));
      return clearTimersAndInterval;
    }

    if (!selectedChannel) {
      loadedSourceKeyRef.current = null;
      clearActivePlayer();
      return clearTimersAndInterval;
    }

    if (
      selectedChannel.mediaType === "series" &&
      selectedChannel.seriesId &&
      (!activeEpisodePlayback || activeEpisodePlayback.channelId !== selectedChannel.id)
    ) {
      loadedSourceKeyRef.current = null;
      clearActivePlayer();
      queueMicrotask(() => {
        setPlaybackOverride(null);
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setVlcError("");
        setRecoveryMessage("");
        setIsRetrying(false);
      });
      return clearTimersAndInterval;
    }

    if (selectedChannel.streamError) {
      const streamErr = selectedChannel.streamError;
      loadedSourceKeyRef.current = selectedSourceKey;
      clearActivePlayer();
      queueMicrotask(() => {
        setPlaybackOverride(null);
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setVlcError(streamErr);
        setRecoveryMessage("");
        setIsRetrying(false);
      });
      return clearTimersAndInterval;
    }

    if (loadedSourceKeyRef.current === selectedSourceKey) {
      if (!isUsingVlc) {
        if (nativeDesiredPlayingRef.current) {
          systemPausedNativeRef.current = false;
          activePlayer.play();
        }
      } else {
        systemPausedNativeRef.current = true;
        activePlayer.pause();
        const desired = vlcDesiredPlayingRef.current;
        queueMicrotask(() => setVlcIsPlaying(desired));
      }
      return clearTimersAndInterval;
    }

    loadedSourceKeyRef.current = selectedSourceKey;
    vlcDesiredPlayingRef.current = false;

    const orderedCandidates = getOrderedStreamUrls(selectedChannel);
    const initialUrl = orderedCandidates[0] ?? selectedChannel.url;

    if (!isNativePlayerUrl(initialUrl)) {
      resetRetryState(initialUrl, false);
      queueMicrotask(() => {
        setPlayerMenu(null);
        setVlcAudioTracks([]);
        setVlcAudioTrackId(undefined);
        setVlcTextTracks([]);
        setVlcTextTrackId(undefined);
        setVlcCurrentTime(0);
        setVlcDuration(0);
        setLivePausedAtMs(null);
        activateVlcCandidate(selectedChannel, initialUrl, 0, "");
      });
      return clearTimersAndInterval;
    }
    const nativePlaybackError = getUnsupportedPlaybackOptionError(
      selectedChannel,
      Platform.OS === "web" ? "web" : "native",
    );
    if (nativePlaybackError) {
      resetRetryState(null, false);
      loadedSourceKeyRef.current = selectedSourceKey;
      systemPausedNativeRef.current = true;
      activePlayer.pause();
      queueMicrotask(() => {
        setPlayerMenu(null);
        setVlcAudioTracks([]);
        setVlcAudioTrackId(undefined);
        setPlaybackOverride(null);
        setVlcIsPlaying(false);
        setVlcIsLoading(false);
        setVlcError(nativePlaybackError);
        setRecoveryMessage(nativePlaybackError);
        setIsRetrying(false);
      });
      return clearTimersAndInterval;
    }
    if (Platform.OS === "ios") activePlayer.allowsExternalPlayback = true;
    if (Platform.OS !== "web") {
      activePlayer.maxResolution = null;
      activePlayer.bufferOptions = {
        preferredForwardBufferDuration: 10,
        waitsToMinimizeStalling: true,
        minBufferForPlayback: 2,
        maxBufferBytes: 32 * 1024 * 1024,
        prioritizeTimeOverSizeThreshold: true,
      };
    }
    systemPausedNativeRef.current = false;
    nativeDesiredPlayingRef.current = true;
    resetRetryState(initialUrl, true);
    activePlayer.replace(
      buildVideoSource(
        selectedChannel,
        initialUrl,
        sourceCustomHeaders,
        settingsRef.current.defaultUserAgent,
      ),
    );
    activePlayer.play();
    queueMicrotask(() => {
      setPlayerMenu(null);
      setVlcAudioTracks([]);
      setVlcAudioTrackId(undefined);
      setVlcTextTracks([]);
      setVlcTextTrackId(undefined);
      setVlcCurrentTime(0);
      setVlcDuration(0);
      setLivePausedAtMs(null);
      setRecoveryMessage("");
      setIsRetrying(false);
      setVlcError("");
      setVlcIsPlaying(false);
      setVlcIsLoading(false);
      setPlaybackOverride(
        !isNativePlayerUrl(selectedChannel.url)
          ? {
              channelId: selectedChannel.id,
              mode: "native",
              url: initialUrl,
              candidateIndex: 0,
            }
          : null,
      );
    });
    return clearTimersAndInterval;
  }, [
    activateVlcCandidate,
    activeEpisodePlayback,
    clearRetryTimer,
    clearTimers,
    getOrderedStreamUrls,
    isPlaybackActiveHere,
    isCasting,
    isUsingVlc,
    resetRetryState,
    selectedChannel,
    selectedSourceKey,
    setPlayerMenu,
    settingsRef,
    sourceCustomHeaders,
  ]);

  const { resetVodResume } = useIptvVodResume({
    selectedChannel,
    activeEpisodePlayback,
    isUsingVlc,
    status,
    nativeIsPlaying,
    currentTime,
    vlcIsPlaying,
    vlcCurrentTime,
    vlcDuration,
    vlcPlayerRef,
    playerRef,
    settingsRef,
    updateSettings,
  });

  const stopPlayback = useCallback(() => {
    resetRetryState(null, false);
    loadedSourceKeyRef.current = null;
    systemPausedNativeRef.current = true;
    nativeDesiredPlayingRef.current = false;
    vlcDesiredPlayingRef.current = false;
    stopCastRef.current?.();
    setIsCasting(false);
    playerRef.current.staysActiveInBackground = false;
    playerRef.current.pause();
    playerRef.current.replace(null);
    setPlaybackOverride(null);
    setVlcIsPlaying(false);
    setVlcIsLoading(false);
    setVlcError("");
    setVlcAudioTracks([]);
    setVlcAudioTrackId(undefined);
    setVlcTextTracks([]);
    setVlcTextTrackId(undefined);
    setVlcCurrentTime(0);
    setVlcDuration(0);
    setLivePausedAtMs(null);
    setIsRetrying(false);
    setRecoveryMessage("");
    setPlayerMenu(null);
    setIsPlayerFullscreen(false);
    selectChannel(null);
    setNotice("IPTV playback stopped.");
  }, [resetRetryState, selectChannel, setIsCasting, setIsPlayerFullscreen, setNotice, setPlayerMenu, stopCastRef]);

  const onVlcLoading = useCallback((loading: boolean) => {
    setVlcIsLoading(loading);
    if (!loading) setIsRetrying(false);
  }, []);

  const onVlcPlaying = useCallback((playing: boolean) => {
    setVlcIsPlaying(playing);
    if (playing) {
      vlcDesiredPlayingRef.current = true;
      setIsRetrying(false);
      setRecoveryMessage("");
      setLivePausedAtMs(null);
      recordStreamSuccess(vlcStreamUrl ?? selectedChannel?.url);
    } else if (selectedChannel && (selectedChannel.mediaType ?? "live") === "live") {
      setLivePausedAtMs((prev) => prev ?? Date.now());
    }
  }, [recordStreamSuccess, selectedChannel, vlcStreamUrl]);

  useEffect(() => {
    if (isUsingVlc || !selectedChannel || (selectedChannel.mediaType ?? "live") !== "live") return;
    if (nativeIsPlaying) {
      queueMicrotask(() => setLivePausedAtMs(null));
    } else if (status === "readyToPlay" && !isCasting && isPlaybackActiveHere) {
      queueMicrotask(() => setLivePausedAtMs((prev) => prev ?? Date.now()));
    }
  }, [isCasting, isPlaybackActiveHere, isUsingVlc, nativeIsPlaying, selectedChannel, status]);

  const onVlcProgress = useCallback((currSec: number, durSec: number) => {
    if (Number.isFinite(currSec) && currSec >= 0) setVlcCurrentTime(currSec);
    if (Number.isFinite(durSec) && durSec >= 0) setVlcDuration(durSec);
  }, []);

  const jumpToLive = useCallback(() => {
    setLivePausedAtMs(null);
    if (!selectedChannel) return;
    const liveTargetUrl = failover.diagnostics.activeStreamUrl ?? selectedChannel.url;
    if (isUsingVlc) {
      vlcDesiredPlayingRef.current = true;
      setVlcIsPlaying(true);
      setVlcRetryKey((k) => k + 1);
      return;
    }
    try {
      playerRef.current.replace(
        buildVideoSource(
          selectedChannel,
          liveTargetUrl,
          sourceCustomHeaders,
          settingsRef.current.defaultUserAgent,
        ),
      );
      systemPausedNativeRef.current = false;
      nativeDesiredPlayingRef.current = true;
      playerRef.current.play();
    } catch {
      playerRef.current.play();
    }
  }, [failover.diagnostics.activeStreamUrl, isUsingVlc, selectedChannel, settingsRef, sourceCustomHeaders]);

  const seekBy = useCallback((seconds: number) => {
    if (isUsingVlc && vlcPlayerRef.current && vlcDuration > 0) {
      const target = Math.max(0, Math.min(vlcDuration, vlcCurrentTime + seconds));
      vlcPlayerRef.current.seekToFraction(target / vlcDuration);
      setVlcCurrentTime(target);
      return;
    }
    playerRef.current.seekBy(seconds);
  }, [isUsingVlc, vlcCurrentTime, vlcDuration]);

  const seekTo = useCallback((seconds: number) => {
    const clamped = Math.max(0, seconds);
    if (isUsingVlc && vlcPlayerRef.current && vlcDuration > 0) {
      const bounded = Math.min(vlcDuration, clamped);
      vlcPlayerRef.current.seekToFraction(bounded / vlcDuration);
      setVlcCurrentTime(bounded);
      return;
    }
    try {
      playerRef.current.currentTime = clamped;
    } catch {
      // Best-effort absolute seek.
    }
  }, [isUsingVlc, vlcDuration]);

  const setPlaybackRate = useCallback((rate: number) => {
    setVlcRate(rate);
    playerRef.current.playbackRate = rate;
  }, []);

  const setSubtitleTrack = useCallback((track: SubtitleTrack | null) => {
    playerRef.current.subtitleTrack = track;
  }, []);

  const setAudioTrack = useCallback((track: AudioTrack) => {
    playerRef.current.audioTrack = track;
  }, []);

  const resolvedVlcPlaybackOptions = useMemo(() => {
    if (!selectedChannel) return undefined;
    return resolveChannelHeaders(
      selectedChannel,
      sourceCustomHeaders,
      defaultUserAgent,
    );
  }, [defaultUserAgent, selectedChannel, sourceCustomHeaders]);

  const webAudioGraphRef = useRef(
    new WeakMap<
      HTMLVideoElement,
      {
        ctx: AudioContext;
        source: MediaElementAudioSourceNode;
        compressor: DynamicsCompressorNode;
        compressed: boolean;
      }
    >(),
  );

  useEffect(() => {
    if (Platform.OS !== "web" || !isPlaybackActiveHere || !selectedChannel) return;
    const shouldCompress = aiEnabled && aiAutoLevelAudio;
    if (typeof document === "undefined") return;
    const g = globalThis as typeof globalThis & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = g.AudioContext ?? g.webkitAudioContext;
    if (!AudioCtx) return;

    const isAudioRoutableVideo = (video: HTMLVideoElement): boolean => {
      if (video.crossOrigin) return true;
      const src = video.currentSrc || video.src;
      if (!src) return false;
      if (src.startsWith("blob:") || src.startsWith("data:")) return true;
      try {
        const pageOrigin = globalThis.location?.origin;
        return Boolean(pageOrigin && new URL(src, pageOrigin).origin === pageOrigin);
      } catch {
        return false;
      }
    };

    const timer = setTimeout(() => {
      try {
        const videos = document.querySelectorAll("video");
        videos.forEach((video) => {
          const existing = webAudioGraphRef.current.get(video);
          if (existing) {
            if (existing.compressed !== shouldCompress) {
              existing.source.disconnect();
              existing.compressor.disconnect();
              if (shouldCompress) {
                existing.source.connect(existing.compressor);
                existing.compressor.connect(existing.ctx.destination);
              } else {
                existing.source.connect(existing.ctx.destination);
              }
              existing.compressed = shouldCompress;
            }
            if (existing.ctx.state === "suspended") {
              void existing.ctx.resume().catch(() => undefined);
            }
            return;
          }
          if (!shouldCompress || !isAudioRoutableVideo(video)) return;
          const ctx = new AudioCtx();
          const source = ctx.createMediaElementSource(video);
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -22;
          compressor.knee.value = 18;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.005;
          compressor.release.value = 0.15;
          source.connect(compressor);
          compressor.connect(ctx.destination);
          if (ctx.state === "suspended") {
            void ctx.resume().catch(() => undefined);
          }
          webAudioGraphRef.current.set(video, {
            ctx,
            source,
            compressor,
            compressed: true,
          });
        });
      } catch {
        // Cross-origin streams without CORS headers cannot be routed through Web Audio; fail silently.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [aiAutoLevelAudio, aiEnabled, isPlaybackActiveHere, selectedChannel]);

  return {
    player,
    playerRef,
    videoViewRef,
    vlcPlayerRef,
    status,
    playbackError,
    playbackRate: isUsingVlc ? vlcRate : playbackRate,
    currentTime: isUsingVlc ? vlcCurrentTime : currentTime,
    vlcDuration,
    availableSubtitleTracks,
    subtitleTrack,
    availableAudioTracks,
    audioTrack,
    isUsingVlc,
    vlcStreamUrl,
    resolvedVlcPlaybackOptions,
    vlcIsPlaying,
    setVlcIsPlaying,
    vlcIsLoading,
    vlcError,
    vlcRetryKey,
    vlcAudioTracks,
    setVlcAudioTracks,
    vlcAudioTrackId,
    setVlcAudioTrackId,
    vlcTextTracks,
    setVlcTextTracks,
    vlcTextTrackId,
    setVlcTextTrackId,
    livePausedAtMs,
    jumpToLive,
    isPlaying,
    recoveryMessage,
    isRetrying,
    activeStreamUrl: failover.diagnostics.activeStreamUrl,
    qualityLimitIndex: failover.diagnostics.qualityLimitIndex,
    streamIndex: failover.diagnostics.streamIndex,
    retryAttempt: failover.diagnostics.retryAttempt,
    vlcDesiredPlayingRef,
    nativeDesiredPlayingRef,
    systemPausedNativeRef,
    retryPlayback: failover.retryPlayback,
    stopPlayback,
    onVlcError: failover.onVlcError,
    onVlcLoading,
    onVlcPlaying,
    onVlcProgress,
    onVlcEnd: onPlaybackEnded,
    resetVodResume,
    seekBy,
    seekTo,
    setPlaybackRate,
    setSubtitleTrack,
    setAudioTrack,
  };
}
