import { VideoView, type VideoPlayer } from "expo-video";
import type { MutableRefObject } from "react";
import { Platform, Text, View } from "react-native";

import { MAX_RETRIES_PER_STREAM, QUALITY_LIMITS } from "../../constants/iptv";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";
import Pressable from "../common/TVFocusablePressable";
import { IptvTvHud } from "./IptvTvHud";
import VlcStreamPlayer from "./VlcStreamPlayer";

export function IptvPlayerStage({
  styles,
  active,
  windowHeight,
  isTvDevice,
  isAndroidTv,
  isPlayerFullscreen,
  showTvOverlayControls,
  setShowTvOverlayControls,
  selectedChannel,
  isUsingVlc,
  vlcStreamUrl,
  vlcRetryKey,
  vlcIsPlaying,
  vlcAudioTrackId,
  isPlaybackActiveHere,
  isCasting,
  isMuted,
  isPlaying,
  volumePercent,
  settings,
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
  onClearCatchup,
  onVlcError,
  onVlcLoading,
  onVlcPlaying,
  onVlcAudioTracksLoaded,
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
  active: boolean;
  windowHeight: number;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isPlayerFullscreen: boolean;
  showTvOverlayControls: boolean;
  setShowTvOverlayControls: (show: boolean) => void;
  selectedChannel: Channel | null;
  isUsingVlc: boolean;
  vlcStreamUrl: string | null;
  vlcRetryKey: number;
  vlcIsPlaying: boolean;
  vlcAudioTrackId: number | undefined;
  isPlaybackActiveHere: boolean;
  isCasting: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  volumePercent: number;
  settings: PlayerSettings;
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
  onClearCatchup: () => void;
  onVlcError: (message: string) => void;
  onVlcLoading: (loading: boolean) => void;
  onVlcPlaying: (playing: boolean) => void;
  onVlcAudioTracksLoaded: (tracks: { id: number; name: string }[]) => void;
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
  return (
    <View
      style={[
        styles.playerCard,
        isPlayerFullscreen && {
          width: "100%",
          height: Math.max(windowHeight, 360),
          aspectRatio: undefined,
          borderRadius: 0,
          borderWidth: 0,
        },
      ]}
    >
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
              key={`${selectedChannel.id}:${vlcRetryKey}`}
              uri={vlcStreamUrl}
              playbackOptions={selectedChannel.playbackOptions}
              paused={!isPlaybackActiveHere || !vlcIsPlaying || isCasting}
              retryKey={vlcRetryKey}
              resizeMode={settings.videoContentFit ?? "contain"}
              selectedAudioTrackId={vlcAudioTrackId}
              muted={isMuted}
              volume={volumePercent}
              style={styles.video}
              onError={onVlcError}
              onLoading={onVlcLoading}
              onPlaying={onVlcPlaying}
              onAudioTracksLoaded={onVlcAudioTracksLoaded}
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
                Platform.OS !== "web" &&
                !isTvDevice &&
                isPlaybackActiveHere &&
                !isCasting &&
                isPlaying
              }
              startsPictureInPictureAutomatically={
                Platform.OS !== "web" &&
                !isTvDevice &&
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
              Add an M3U playlist, then choose a stream from your library.
            </Text>
          </View>
        )}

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
          <View accessibilityLiveRegion="polite" style={styles.diagnosticsOverlay}>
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
        );
      })() : null}

      {selectedChannel && catchupPlayback ? (
        <View style={styles.catchupBanner}>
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
        </View>
      ) : null}

      {selectedChannel && showEpgOverlay ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.epgOverlay, isPlayerFullscreen && styles.epgOverlayFullscreen]}
        >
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
      ) : null}

      {selectedChannel && isPlayerFullscreen ? (
        <IptvTvHud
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
        />
      ) : null}
    </View>
  );
}
