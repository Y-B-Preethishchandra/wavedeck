import { BlurTargetView } from "expo-blur";
import { VideoView, type VideoPlayer } from "expo-video";
import { type ComponentRef, type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import {
  type GestureResponderHandlers,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { MAX_RETRIES_PER_STREAM, QUALITY_LIMITS } from "../../constants/iptv";
import { translateSubtitleCueOnDevice } from "../../services/iptvAi/subtitleTranslateAi";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";
import { findActiveSubtitleCue, type SubtitleCue } from "../../utils/iptv/subtitles";
import { formatPlaybackTime } from "../../utils/iptv/videoSource";
import type { XtreamEpisodeItem } from "../../utils/iptv/xtream";
import { supportsPictureInPicture } from "../../utils/platformCompat";
import GlassSurface from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";
import { IptvTvHud } from "./IptvTvHud";
import VlcStreamPlayer from "./VlcStreamPlayer";
import type { VlcStreamPlayerHandle } from "./VlcStreamPlayer.types";

const ASPECT_RATIO_NUMERIC: Record<string, number | undefined> = {
  auto: undefined,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "21:9": 21 / 9,
  "1:1": 1,
};

export function IptvPlayerStage({
  styles,
  isLightTheme = false,
  active,
  windowHeight,
  isTvDevice,
  isAndroidTv,
  isPlayerFullscreen,
  showTvOverlayControls,
  setShowTvOverlayControls,
  selectedChannel,
  isUsingVlc,
  vlcPlayerRef,
  vlcStreamUrl,
  vlcPlaybackOptions,
  vlcRetryKey,
  vlcIsPlaying,
  vlcAudioTrackId,
  vlcTextTrackId,
  vlcRate,
  externalSubtitleUri,
  externalSubtitleCues,
  isPlaybackActiveHere,
  isCasting,
  isMuted,
  isPlaying,
  volumePercent,
  currentTime,
  canSeek,
  settings,
  updateSettings,
  videoViewRef,
  player,
  activeStreamUrl,
  qualityLimitIndex,
  streamIndex,
  retryAttempt,
  catchupPlayback,
  activeEpisodePlayback,
  showEpgOverlay,
  setShowEpgOverlay,
  programmeGuide,
  numericZapOsd,
  livePausedAtMs,
  onJumpToLive,
  isRecording,
  recordingElapsedSec,
  onToggleRecording,
  upNextPrompt,
  onPlayUpNext,
  onDismissUpNext,
  fullscreenDrawerOpen,
  setFullscreenDrawerOpen,
  surfChannels,
  onSelectChannel,
  onSeekBy,
  onClearCatchup,
  onVlcError,
  onVlcLoading,
  onVlcPlaying,
  onVlcProgress,
  onVlcEnd,
  onVlcAudioTracksLoaded,
  onVlcTextTracksLoaded,
  onVlcRecordingCreated,
  onVlcSnapshot,
  onTogglePlayPause,
  onStopPlayback,
  onStepChannel,
  onAdjustVolume,
  onToggleMute,
  onCycleVideoContentFit,
  onOpenEpgGrid,
  onToggleDiagnostics,
  onToggleFullscreen,
}: {
  styles: IPTVStyles;
  isLightTheme?: boolean;
  active: boolean;
  windowHeight: number;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isPlayerFullscreen: boolean;
  showTvOverlayControls: boolean;
  setShowTvOverlayControls: (show: boolean) => void;
  selectedChannel: Channel | null;
  isUsingVlc: boolean;
  vlcPlayerRef: MutableRefObject<VlcStreamPlayerHandle | null>;
  vlcStreamUrl: string | null;
  vlcPlaybackOptions?: {
    headers?: Record<string, string>;
    referrer?: string;
    userAgent?: string;
  };
  vlcRetryKey: number;
  vlcIsPlaying: boolean;
  vlcAudioTrackId: number | undefined;
  vlcTextTrackId: number | undefined;
  vlcRate: number;
  externalSubtitleUri?: string;
  externalSubtitleCues?: SubtitleCue[];
  isPlaybackActiveHere: boolean;
  isCasting: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  volumePercent: number;
  currentTime: number;
  canSeek: boolean;
  settings: PlayerSettings;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  videoViewRef: MutableRefObject<VideoView | null>;
  player: VideoPlayer;
  activeStreamUrl: string | null;
  qualityLimitIndex: number;
  streamIndex: number;
  retryAttempt: number;
  catchupPlayback: { channelId: string; title: string; url: string } | null;
  activeEpisodePlayback: {
    channelId: string;
    episodeId: string;
    title: string;
    url: string;
  } | null;
  showEpgOverlay: boolean;
  setShowEpgOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  programmeGuide: Programme[];
  numericZapOsd?: string;
  livePausedAtMs?: number | null;
  onJumpToLive?: () => void;
  isRecording?: boolean;
  recordingElapsedSec?: number;
  onToggleRecording?: () => void;
  upNextPrompt?: {
    channel: Channel;
    episode: XtreamEpisodeItem;
    secondsLeft: number;
  } | null;
  onPlayUpNext?: () => void;
  onDismissUpNext?: () => void;
  fullscreenDrawerOpen?: boolean;
  setFullscreenDrawerOpen?: (open: boolean) => void;
  surfChannels?: Channel[];
  onSelectChannel?: (channelId: string) => void;
  onSeekBy?: (seconds: number) => void;
  onClearCatchup: () => void;
  onVlcError: (message: string) => void;
  onVlcLoading: (loading: boolean) => void;
  onVlcPlaying: (playing: boolean) => void;
  onVlcProgress?: (currSec: number, durSec: number) => void;
  onVlcEnd?: () => void;
  onVlcAudioTracksLoaded: (tracks: { id: number; name: string }[]) => void;
  onVlcTextTracksLoaded?: (tracks: { id: number; name: string }[]) => void;
  onVlcRecordingCreated?: (path: string) => void;
  onVlcSnapshot?: (event: { success: boolean; path?: string; error?: string }) => void;
  onTogglePlayPause: () => void;
  onStopPlayback: () => void;
  onStepChannel: (delta: 1 | -1) => void;
  onAdjustVolume: (delta: number) => void;
  onToggleMute: () => void;
  onCycleVideoContentFit: () => void;
  onOpenEpgGrid: () => void;
  onToggleDiagnostics: () => void;
  onToggleFullscreen: () => void;
}) {
  const [gestureOsd, setGestureOsd] = useState("");
  const [stageWidth, setStageWidth] = useState(360);
  const stageBlurTarget = useRef<ComponentRef<typeof View> | null>(null);
  const gestureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gestureStartBrightnessRef = useRef(settings.playerBrightness ?? 1);
  const lastSwipeDeltaRef = useRef(0);

  const showGestureOsd = (label: string) => {
    setGestureOsd(label);
    if (gestureTimerRef.current) clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = setTimeout(() => {
      setGestureOsd("");
      gestureTimerRef.current = null;
    }, 1_100);
  };

  useEffect(
    () => () => {
      if (gestureTimerRef.current) clearTimeout(gestureTimerRef.current);
    },
    [],
  );

  const gestureCtxRef = useRef({
    canSeek,
    isPlayerFullscreen,
    isTvDevice,
    onAdjustVolume,
    onSeekBy,
    selectedChannel,
    setShowTvOverlayControls,
    brightness: settings.playerBrightness ?? 1,
    showTvOverlayControls,
    stageWidth,
    updateSettings,
    volumePercent,
  });
  useEffect(() => {
    gestureCtxRef.current = {
      canSeek,
      isPlayerFullscreen,
      isTvDevice,
      onAdjustVolume,
      onSeekBy,
      selectedChannel,
      setShowTvOverlayControls,
      brightness: settings.playerBrightness ?? 1,
      showTvOverlayControls,
      stageWidth,
      updateSettings,
      volumePercent,
    };
  }, [
    canSeek,
    isPlayerFullscreen,
    isTvDevice,
    onAdjustVolume,
    onSeekBy,
    selectedChannel,
    setShowTvOverlayControls,
    settings.playerBrightness,
    showTvOverlayControls,
    stageWidth,
    updateSettings,
    volumePercent,
  ]);

  const [panHandlers, setPanHandlers] = useState<GestureResponderHandlers>({});
  useEffect(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, gs) => {
        const ctx = gestureCtxRef.current;
        return (
          !ctx.isTvDevice &&
          Platform.OS !== "web" &&
          Boolean(ctx.selectedChannel && !ctx.selectedChannel.streamError) &&
          Math.abs(gs.dy) > 16 &&
          Math.abs(gs.dy) > Math.abs(gs.dx) * 1.4
        );
      },
      onPanResponderGrant: () => {
        gestureStartBrightnessRef.current = gestureCtxRef.current.brightness;
        lastSwipeDeltaRef.current = 0;
      },
      onPanResponderMove: (evt, gs) => {
        const ctx = gestureCtxRef.current;
        const isLeftHalf = evt.nativeEvent.locationX < ctx.stageWidth / 2;
        if (isLeftHalf) {
          const nextBright = Math.max(
            0.2,
            Math.min(1, Math.round((gestureStartBrightnessRef.current - gs.dy / 220) * 20) / 20),
          );
          ctx.updateSettings({ playerBrightness: nextBright });
          showGestureOsd(`☀ ${Math.round(nextBright * 100)}%`);
        } else {
          const step = Math.trunc(-gs.dy / 30);
          const diff = step - lastSwipeDeltaRef.current;
          if (diff !== 0) {
            lastSwipeDeltaRef.current = step;
            ctx.onAdjustVolume(diff * 0.1);
            showGestureOsd(`🔊 ${Math.max(0, Math.min(100, ctx.volumePercent + diff * 10))}%`);
          }
        }
      },
    });
    setPanHandlers(responder.panHandlers);
  }, []);

  const activeExternalCue = useMemo(() => {
    if (!externalSubtitleCues || externalSubtitleCues.length === 0) return "";
    return findActiveSubtitleCue(
      externalSubtitleCues,
      currentTime,
      settings.subtitleDelayMs ?? 0,
    );
  }, [currentTime, externalSubtitleCues, settings.subtitleDelayMs]);

  const [translatedCueState, setTranslatedCueState] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const targetSubtitleLang =
    settings.aiEnabled === false ? "off" : (settings.aiSubtitleTranslateLang ?? "off");
  const cueLookupKey =
    activeExternalCue && targetSubtitleLang !== "off"
      ? `${targetSubtitleLang}:${activeExternalCue}`
      : "";
  useEffect(() => {
    if (!cueLookupKey || !activeExternalCue || targetSubtitleLang === "off") {
      return;
    }
    let cancelled = false;
    void translateSubtitleCueOnDevice(activeExternalCue, targetSubtitleLang).then((res) => {
      if (!cancelled) {
        setTranslatedCueState({ key: cueLookupKey, text: res.translatedText });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeExternalCue, cueLookupKey, targetSubtitleLang]);
  const displayedExternalCue =
    cueLookupKey && translatedCueState?.key === cueLookupKey && translatedCueState.text
      ? translatedCueState.text
      : activeExternalCue;

  const brightnessDimOpacity = Math.max(0, Math.min(0.8, 1 - (settings.playerBrightness ?? 1)));
  const cardAspectRatio = isPlayerFullscreen
    ? undefined
    : ASPECT_RATIO_NUMERIC[settings.aspectRatioPreset ?? "auto"] ?? 16 / 9;

  return (
    <View
      onLayout={(e) => setStageWidth(e.nativeEvent.layout.width)}
      {...panHandlers}
      style={[
        styles.playerCard,
        { aspectRatio: cardAspectRatio },
        isPlayerFullscreen && {
          width: "100%",
          height: Math.max(windowHeight, 360),
          aspectRatio: undefined,
          borderRadius: 0,
          borderWidth: 0,
        },
      ]}
    >
      <BlurTargetView ref={stageBlurTarget} style={StyleSheet.absoluteFill}>
        {selectedChannel
          ? selectedChannel.streamError
            ? (
              <View style={styles.playerEmpty}>
                <Text style={styles.emptyTitle}>Channel unavailable</Text>
              </View>
            )
            : isUsingVlc && vlcStreamUrl
            ? (
              <VlcStreamPlayer
                ref={vlcPlayerRef}
                key={`${selectedChannel.id}:${vlcRetryKey}`}
                uri={vlcStreamUrl}
                playbackOptions={vlcPlaybackOptions ?? selectedChannel.playbackOptions}
                paused={!isPlaybackActiveHere || !vlcIsPlaying || isCasting}
                retryKey={vlcRetryKey}
                resizeMode={settings.videoContentFit ?? "contain"}
                aspectRatioPreset={settings.aspectRatioPreset ?? "auto"}
                playbackRate={vlcRate}
                selectedAudioTrackId={vlcAudioTrackId}
                selectedTextTrackId={vlcTextTrackId}
                externalSubtitleUri={externalSubtitleUri}
                networkCachingMs={settings.vlcNetworkCachingMs ?? 1500}
                hardwareDecoding={settings.vlcHardwareDecoding !== false}
                deinterlace={settings.vlcDeinterlace === true}
                audioDelayMs={settings.audioDelayMs ?? 0}
                subtitleDelayMs={settings.subtitleDelayMs ?? 0}
                muted={isMuted}
                volume={volumePercent}
                style={styles.video}
                onError={onVlcError}
                onLoading={onVlcLoading}
                onPlaying={onVlcPlaying}
                onProgress={onVlcProgress}
                onEnd={onVlcEnd}
                onAudioTracksLoaded={onVlcAudioTracksLoaded}
                onTextTracksLoaded={onVlcTextTracksLoaded}
                onRecordingCreated={onVlcRecordingCreated}
                onSnapshot={onVlcSnapshot}
              />
            )
            : (
              <VideoView
                ref={videoViewRef}
                player={player}
                style={styles.video}
                contentFit={settings.videoContentFit ?? "contain"}
                nativeControls={!isAndroidTv && !isPlayerFullscreen}
                fullscreenOptions={{ enable: !isAndroidTv }}
                allowsPictureInPicture={
                  supportsPictureInPicture(Platform.OS, Platform.Version, isTvDevice) &&
                  isPlaybackActiveHere &&
                  !isCasting &&
                  isPlaying
                }
                startsPictureInPictureAutomatically={
                  supportsPictureInPicture(Platform.OS, Platform.Version, isTvDevice) &&
                  active &&
                  !isCasting &&
                  isPlaying
                }
              />
            )
          : (
            <View style={styles.playerEmpty}>
              <View style={styles.playGlyph}>
                <Text style={styles.playGlyphText}>▶</Text>
              </View>
              <Text style={styles.emptyTitle}>Pick a channel to start watching</Text>
              <Text style={styles.emptyCopy}>
                Add an M3U, Xtream, or Stalker playlist, then choose a stream from your library.
              </Text>
            </View>
          )}
      </BlurTargetView>

      {brightnessDimOpacity > 0.01 ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(0, 0, 0, ${brightnessDimOpacity})` },
          ]}
        />
      ) : null}

      {displayedExternalCue ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: isPlayerFullscreen ? 84 : 18,
            alignItems: "center",
          }}
        >
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor:
                (settings.subtitleBackground ?? "dark") === "dark"
                  ? "rgba(0, 0, 0, 0.78)"
                  : "transparent",
            }}
          >
            <Text
              style={{
                color: "#ffffff",
                textAlign: "center",
                fontWeight: "600",
                textShadowColor: "#000000",
                textShadowRadius: 4,
                fontSize:
                  settings.subtitleFontSize === "small"
                    ? 13
                    : settings.subtitleFontSize === "large"
                      ? 20
                      : 16,
              }}
            >
              {displayedExternalCue}
            </Text>
          </View>
        </View>
      ) : null}

      {gestureOsd ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            alignSelf: "center",
            top: "42%",
          }}
        >
          <GlassSurface
            blurTarget={stageBlurTarget}
            intensity={45}
            style={{
              borderRadius: 12,
              backgroundColor: "rgba(5, 9, 13, 0.56)",
            }}
            contentStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}
          >
            <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "800" }}>
              {gestureOsd}
            </Text>
          </GlassSurface>
        </View>
      ) : null}

      {numericZapOsd ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 14,
            right: 16,
          }}
        >
          <GlassSurface
            blurTarget={stageBlurTarget}
            intensity={45}
            style={{
              borderRadius: 10,
              backgroundColor: "rgba(5, 9, 13, 0.62)",
            }}
            contentStyle={{ paddingHorizontal: 14, paddingVertical: 8 }}
          >
            <Text style={{ color: "#ffffff", fontSize: 18, fontWeight: "800", letterSpacing: 1.2 }}>
              CH {numericZapOsd}
            </Text>
          </GlassSurface>
        </View>
      ) : null}

      {isRecording ? (
        <View
          style={{
            position: "absolute",
            top: 12,
            left: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 999,
            backgroundColor: "rgba(180, 28, 28, 0.9)",
          }}
        >
          <Text style={{ color: "#ffffff", fontSize: 11, fontWeight: "800" }}>
            ● REC {formatPlaybackTime(recordingElapsedSec ?? 0)}
          </Text>
          {onToggleRecording ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop recording"
              onPress={onToggleRecording}
            >
              <Text style={{ color: "#ffffff", fontSize: 11, fontWeight: "800" }}>■</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {selectedChannel && settings.showStreamDiagnostics ? (() => {
        const candidateTotal = 1 + (selectedChannel.fallbackUrls?.length ?? 0);
        const resolvedUrl = activeStreamUrl ?? vlcStreamUrl ?? selectedChannel.url;
        const cap = QUALITY_LIMITS[qualityLimitIndex];
        let hostLabel = "";
        try {
          const parsed = new URL(resolvedUrl);
          hostLabel = `${parsed.protocol.replace(":", "").toUpperCase()} · ${parsed.host}`;
        } catch {
          hostLabel = resolvedUrl.slice(0, 40);
        }
        const engineLabel = isCasting
          ? "Chromecast"
          : Platform.OS === "web"
          ? "Web Video"
          : isUsingVlc
          ? "VLC"
          : "expo-video";
        const modeLabel = catchupPlayback
          ? "CATCH-UP"
          : (selectedChannel.mediaType ?? "live").toUpperCase();
        return (
          <GlassSurface
            blurTarget={stageBlurTarget}
            intensity={44}
            style={[styles.diagnosticsOverlay, { backgroundColor: "rgba(10, 12, 14, 0.56)" }]}
          >
            <View accessibilityLiveRegion="polite">
              <Text style={styles.diagnosticsTitle}>
                STREAM STATS · {engineLabel} ({modeLabel})
              </Text>
              <Text style={styles.diagnosticsLine}>
                Cap: {cap ? `${cap.height}p` : "Auto"} · Feed #{streamIndex + 1}/{candidateTotal} · Retry {retryAttempt}/{MAX_RETRIES_PER_STREAM}
              </Text>
              <Text numberOfLines={1} style={styles.diagnosticsLine}>
                {hostLabel}
              </Text>
            </View>
          </GlassSurface>
        );
      })() : null}

      {selectedChannel && catchupPlayback ? (
        <GlassSurface
          blurTarget={stageBlurTarget}
          intensity={44}
          style={[styles.catchupBanner, { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: "rgba(10, 12, 14, 0.58)" }]}
          contentStyle={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}
        >
          <Text numberOfLines={1} style={styles.catchupBannerText}>
            ⟲ Catch-Up: {catchupPlayback.title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to live stream"
            onPress={onClearCatchup}
            style={styles.catchupLiveButton}
          >
            <Text style={styles.catchupLiveText}>LIVE</Text>
          </Pressable>
        </GlassSurface>
      ) : null}

      {selectedChannel && !catchupPlayback && livePausedAtMs && onJumpToLive ? (
        <GlassSurface
          blurTarget={stageBlurTarget}
          intensity={44}
          style={[styles.catchupBanner, { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: "rgba(10, 12, 14, 0.58)" }]}
          contentStyle={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}
        >
          <Text numberOfLines={1} style={styles.catchupBannerText}>
            ⏸ Paused behind live
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to live stream"
            onPress={onJumpToLive}
            style={styles.catchupLiveButton}
          >
            <Text style={styles.catchupLiveText}>JUMP TO LIVE</Text>
          </Pressable>
        </GlassSurface>
      ) : null}

      {upNextPrompt && onPlayUpNext && onDismissUpNext ? (
        <GlassSurface
          blurTarget={stageBlurTarget}
          intensity={48}
          style={{
            position: "absolute",
            right: 14,
            bottom: isPlayerFullscreen ? 84 : 14,
            maxWidth: 290,
            borderRadius: 12,
            backgroundColor: "rgba(5, 9, 13, 0.62)",
          }}
          contentStyle={{ padding: 12, gap: 8 }}
        >
          <Text style={{ color: "#ffffff", fontSize: 12, fontWeight: "800" }}>
            UP NEXT IN {upNextPrompt.secondsLeft}s
          </Text>
          <Text numberOfLines={1} style={{ color: "#d5e0ea", fontSize: 12 }}>
            S{String(upNextPrompt.episode.season).padStart(2, "0")}E
            {String(upNextPrompt.episode.episodeNum).padStart(2, "0")} ·{" "}
            {upNextPrompt.episode.title}
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Play next episode now"
              onPress={onPlayUpNext}
              style={styles.catchupLiveButton}
            >
              <Text style={styles.catchupLiveText}>Play Now</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel up next"
              onPress={onDismissUpNext}
              style={[styles.controlButton, { minHeight: 28, paddingHorizontal: 10 }]}
            >
              <Text style={[styles.controlButtonText, { fontSize: 11 }]}>Cancel</Text>
            </Pressable>
          </View>
        </GlassSurface>
      ) : null}

      {selectedChannel && showEpgOverlay ? (
        <GlassSurface
          blurTarget={stageBlurTarget}
          intensity={48}
          style={[
            styles.epgOverlay,
            isPlayerFullscreen && styles.epgOverlayFullscreen,
            { backgroundColor: "rgba(12, 14, 12, 0.58)" },
          ]}
          contentStyle={{ gap: 3 }}
        >
          <View accessibilityLiveRegion="polite">
            <View style={styles.epgOverlayHeader}>
              <Text style={styles.epgOverlayTitle} numberOfLines={1}>
                {selectedChannel.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close live guide overlay"
                accessibilityHint="Hides the programme overlay and returns to playback controls."
                hasTVPreferredFocus={isAndroidTv && !isPlayerFullscreen}
                onPress={() => setShowEpgOverlay(false)}
                style={styles.epgOverlayClose}
              >
                <Text style={styles.epgOverlayCloseText}>×</Text>
              </Pressable>
            </View>
            {programmeGuide.length > 0 ? (
              <>
                <Text style={styles.epgOverlaySub} numberOfLines={1}>
                  NOW: {programmeGuide[0].title} (
                  {new Date(programmeGuide[0].start).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  –
                  {new Date(programmeGuide[0].stop).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  )
                </Text>
                {programmeGuide[1] ? (
                  <Text style={styles.epgOverlaySub} numberOfLines={1}>
                    NEXT: {programmeGuide[1].title} (
                    {new Date(programmeGuide[1].start).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    )
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.epgOverlaySub}>
                No EPG programme matches this channel.
              </Text>
            )}
          </View>
        </GlassSurface>
      ) : null}

      {selectedChannel && isPlayerFullscreen && fullscreenDrawerOpen && surfChannels && onSelectChannel ? (
        <GlassSurface
          blurTarget={stageBlurTarget}
          light={isLightTheme}
          intensity={58}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: 280,
            backgroundColor: isLightTheme ? "rgba(255, 255, 255, 0.94)" : "rgba(6, 10, 15, 0.78)",
            borderWidth: 0,
            borderRightWidth: 1,
            zIndex: 20,
          }}
          contentStyle={{ flex: 1, padding: 12 }}
        >
          <View style={styles.modalHeading}>
            <Text style={[styles.tvHudTitle, { color: isLightTheme ? "#20231B" : "#FFFFFF" }]}>
              Quick Channels
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close fullscreen channel drawer"
              onPress={() => setFullscreenDrawerOpen?.(false)}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={{ marginTop: 8 }}>
            {surfChannels.slice(0, 80).map((ch, idx) => (
              <Pressable
                key={ch.id}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${ch.name}`}
                onPress={() => {
                  onSelectChannel(ch.id);
                  setFullscreenDrawerOpen?.(false);
                }}
                style={[
                  styles.filterOptionRow,
                  ch.id === selectedChannel.id && styles.filterOptionRowSelected,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.filterOptionText,
                    ch.id === selectedChannel.id && styles.filterOptionTextSelected,
                  ]}
                >
                  {ch.channelNumber ?? idx + 1}. {ch.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </GlassSurface>
      ) : null}

      {selectedChannel && isPlayerFullscreen ? (
        <IptvTvHud
          blurTarget={stageBlurTarget}
          styles={styles}
          isAndroidTv={isAndroidTv}
          isPlayerFullscreen={isPlayerFullscreen}
          showTvOverlayControls={showTvOverlayControls}
          setShowTvOverlayControls={setShowTvOverlayControls}
          selectedChannel={selectedChannel}
          catchupPlayback={catchupPlayback}
          activeEpisodePlayback={activeEpisodePlayback}
          programmeGuide={programmeGuide}
          isMuted={isMuted}
          volumePercent={volumePercent}
          isPlaying={isPlaying}
          isCasting={isCasting}
          showEpgOverlay={showEpgOverlay}
          setShowEpgOverlay={setShowEpgOverlay}
          settings={settings}
          onTogglePlayPause={onTogglePlayPause}
          onStopPlayback={onStopPlayback}
          onStepChannel={onStepChannel}
          onAdjustVolume={onAdjustVolume}
          onToggleMute={onToggleMute}
          onCycleVideoContentFit={onCycleVideoContentFit}
          onOpenEpgGrid={onOpenEpgGrid}
          onToggleDiagnostics={onToggleDiagnostics}
          onClearCatchup={onClearCatchup}
          onToggleFullscreen={onToggleFullscreen}
          onToggleFullscreenDrawer={() =>
            setFullscreenDrawerOpen?.(!fullscreenDrawerOpen)
          }
          livePausedAtMs={livePausedAtMs}
          onJumpToLive={onJumpToLive}
          isRecording={isRecording}
          onToggleRecording={onToggleRecording}
        />
      ) : null}
    </View>
  );
}
