import { VideoAirPlayButton, type AudioTrack, type SubtitleTrack } from "expo-video";
import type { ComponentRef, MutableRefObject, RefObject } from "react";
import { Platform, Text, View } from "react-native";

import type { IPTVColors, PlayerMenuKind } from "../../constants/iptv";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Channel } from "../../utils/iptv/playlist";
import { formatPlaybackTime } from "../../utils/iptv/videoSource";
import GlassSurface from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";
import IPTVCastControls from "./IPTVCastControls";
import { IptvPlayerMenus } from "./IptvPlayerMenus";

export function IptvPlayerControls({
  colors,
  styles,
  isLightTheme = false,
  ambientBlurTarget,
  isTvDevice,
  isAndroidTv,
  isPlayerFullscreen,
  selectedChannel,
  isUsingVlc,
  isCasting,
  hasCastableCandidate,
  castStreamUrls,
  onCastingChange,
  onCastError,
  stopCastRef,
  canSeek,
  isPlaying,
  isMuted,
  volumePercent,
  currentTime,
  duration,
  isLive,
  playbackRate,
  settings,
  showEpgOverlay,
  setShowEpgOverlay,
  previousRecentChannel,
  sleepTimerRemainingMinutes,
  onOpenSleepTimer,
  playerMenu,
  setPlayerMenu,
  availableSubtitleTracks,
  subtitleTrack,
  vlcTextTracks,
  vlcTextTrackId,
  setVlcTextTrackId,
  externalSubtitleLabel,
  onPickExternalSubtitle,
  onLoadHlsSidecarSubtitles,
  onClearExternalSubtitle,
  vlcAudioTracks,
  vlcAudioTrackId,
  setVlcAudioTrackId,
  availableAudioTracks,
  audioTrack,
  isRecording,
  onToggleRecording,
  onCaptureSnapshot,
  onOpenDvrList,
  livePausedAtMs,
  onJumpToLive,
  onSeekBy,
  onSetPlaybackRate,
  onSetSubtitleTrack,
  onSetAudioTrack,
  onTogglePlayPause,
  onStopPlayback,
  onAdjustVolume,
  onToggleMute,
  onToggleFullscreen,
  onStepChannel,
  onSelectChannel,
  onUpdateSettings,
}: {
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isPlayerFullscreen: boolean;
  selectedChannel: Channel;
  isUsingVlc: boolean;
  isCasting: boolean;
  hasCastableCandidate: boolean;
  castStreamUrls: string[];
  onCastingChange: (casting: boolean) => void;
  onCastError: (message: string) => void;
  stopCastRef: MutableRefObject<(() => void) | null>;
  canSeek: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  volumePercent: number;
  currentTime: number;
  duration: number;
  isLive: boolean;
  playbackRate: number;
  settings: PlayerSettings;
  showEpgOverlay: boolean;
  setShowEpgOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  previousRecentChannel: Channel | null;
  sleepTimerRemainingMinutes: number;
  onOpenSleepTimer?: () => void;
  playerMenu: PlayerMenuKind;
  setPlayerMenu: React.Dispatch<React.SetStateAction<PlayerMenuKind>>;
  availableSubtitleTracks: SubtitleTrack[];
  subtitleTrack: SubtitleTrack | null;
  vlcTextTracks: { id: number; name: string }[];
  vlcTextTrackId: number | undefined;
  setVlcTextTrackId: (id: number | undefined) => void;
  externalSubtitleLabel?: string;
  onPickExternalSubtitle?: () => void;
  onLoadHlsSidecarSubtitles?: () => void;
  onClearExternalSubtitle?: () => void;
  vlcAudioTracks: { id: number; name: string }[];
  vlcAudioTrackId: number | undefined;
  setVlcAudioTrackId: (id: number) => void;
  availableAudioTracks: AudioTrack[];
  audioTrack: AudioTrack | null;
  isRecording: boolean;
  onToggleRecording: () => void;
  onCaptureSnapshot: () => void;
  onOpenDvrList: () => void;
  livePausedAtMs?: number | null;
  onJumpToLive?: () => void;
  onSeekBy: (seconds: number) => void;
  onSetPlaybackRate: (rate: number) => void;
  onSetSubtitleTrack: (track: SubtitleTrack | null) => void;
  onSetAudioTrack: (track: AudioTrack) => void;
  onTogglePlayPause: () => void;
  onStopPlayback: () => void;
  onAdjustVolume: (delta: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onStepChannel: (delta: 1 | -1) => void;
  onSelectChannel: (channelId: string) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
}) {
  return (
    <GlassSurface
      blurTarget={ambientBlurTarget}
      light={isLightTheme}
      intensity={30}
      style={[
        styles.playerControls,
        {
          padding: 0,
          backgroundColor: isLightTheme ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.06)",
        },
      ]}
      contentStyle={{ padding: 10 }}
    >
      {Platform.OS !== "web" && !isTvDevice ? (
        <View style={styles.destinationControls}>
          <View style={styles.destinationHeader}>
            <Text style={styles.destinationTitle}>
              {isUsingVlc ? "CAST STREAM (VLC)" : "SEND VIDEO TO"}
            </Text>
            {isCasting ? <Text style={styles.castingLabel}>CASTING</Text> : null}
          </View>
          <View style={styles.destinationOptions}>
            {Platform.OS === "ios" ? (
              <View style={styles.destinationOption}>
                <VideoAirPlayButton
                  accessibilityLabel="AirPlay video"
                  activeTint={colors.accent}
                  tint={colors.ink}
                  style={styles.routeButton}
                />
                <Text style={styles.destinationOptionLabel}>AirPlay</Text>
              </View>
            ) : null}
            <View style={styles.destinationOption}>
              <IPTVCastControls
                channelId={selectedChannel.id}
                channelName={selectedChannel.name}
                streamUrl={selectedChannel.url}
                streamUrls={castStreamUrls}
                tintColor={colors.ink}
                onCastingChange={onCastingChange}
                onError={onCastError}
                stopRef={stopCastRef}
              />
              <Text style={styles.destinationOptionLabel}>Chromecast</Text>
            </View>
          </View>
          <Text style={styles.destinationNote}>
            {isUsingVlc
              ? hasCastableCandidate
                ? "This channel is using VLC locally. Chromecast casts the HTTP/HTTPS feed directly; iOS AirPlay sends audio/video to compatible displays."
                : "This channel is using VLC locally. iOS AirPlay can route playback to compatible displays; Chromecast requires an HTTP or HTTPS stream URL."
              : "AirPlay and Chromecast send video to a display. Bluetooth routes audio only; choose it from your device's media output controls."}
          </Text>
        </View>
      ) : null}

      <View accessibilityRole="toolbar" style={styles.playerControlRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rewind 10 seconds"
          accessibilityState={{ disabled: !canSeek }}
          disabled={!canSeek}
          onPress={() => onSeekBy(-10)}
          style={({ pressed }) => [
            styles.controlButton,
            !canSeek && styles.controlButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>↶ 10s</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause playback" : "Play playback"}
          accessibilityHint="Toggles IPTV stream playback."
          accessibilityState={{ disabled: isCasting }}
          hasTVPreferredFocus={isAndroidTv && !isPlayerFullscreen}
          disabled={isCasting}
          onPress={onTogglePlayPause}
          style={({ pressed }) => [
            styles.primaryControlButton,
            isCasting && styles.controlButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryControlText}>{isPlaying ? "Ⅱ" : "▶"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop playback"
          accessibilityHint="Stops playback and exits channel view."
          onPress={onStopPlayback}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>■ Stop</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fast forward 10 seconds"
          accessibilityState={{ disabled: !canSeek }}
          disabled={!canSeek}
          onPress={() => onSeekBy(10)}
          style={({ pressed }) => [
            styles.controlButton,
            !canSeek && styles.controlButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>10s ↷</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease volume"
          accessibilityHint="Reduces volume by 10 percent."
          onPress={() => onAdjustVolume(-0.1)}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>Vol −</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isMuted
              ? `Unmute audio, currently muted at ${volumePercent} percent`
              : `Mute audio, volume ${volumePercent} percent`
          }
          accessibilityState={{ selected: isMuted }}
          onPress={onToggleMute}
          style={({ pressed }) => [
            styles.controlButton,
            isMuted && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>
            {isMuted ? "🔇 Muted" : `🔊 ${volumePercent}%`}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase volume"
          accessibilityHint="Increases volume by 10 percent."
          onPress={() => onAdjustVolume(0.1)}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>Vol +</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enter fullscreen"
          accessibilityHint="Opens fullscreen video view with remote controls."
          onPress={onToggleFullscreen}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>⛶ Full</Text>
        </Pressable>
        <Text style={styles.playbackTime}>
          {isUsingVlc && duration <= 0
            ? "LIVE"
            : `${formatPlaybackTime(currentTime)} / ${
              isLive || (isUsingVlc && duration <= 0) ? "LIVE" : formatPlaybackTime(duration)
            }`}
        </Text>
        {livePausedAtMs && onJumpToLive ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to live broadcast"
            onPress={onJumpToLive}
            style={({ pressed }) => [
              styles.controlButton,
              styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>● LIVE</Text>
          </Pressable>
        ) : null}
        <View style={styles.controlSpacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous channel"
          onPress={() => onStepChannel(-1)}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>◀ CH</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next channel"
          onPress={() => onStepChannel(1)}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>CH ▶</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle live EPG overlay"
          accessibilityState={{ selected: showEpgOverlay }}
          onPress={() => setShowEpgOverlay((open) => !open)}
          style={({ pressed }) => [
            styles.controlButton,
            showEpgOverlay && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>EPG</Text>
        </Pressable>
        {previousRecentChannel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Recall previous channel ${previousRecentChannel.name}`}
            onPress={() => onSelectChannel(previousRecentChannel.id)}
            style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
          >
            <Text style={styles.controlButtonText} numberOfLines={1}>
              ↶ Prev
            </Text>
          </Pressable>
        ) : null}
        {onOpenSleepTimer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open sleep timer"
            onPress={onOpenSleepTimer}
            style={({ pressed }) => [
              styles.controlButton,
              sleepTimerRemainingMinutes > 0 && styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>
              {sleepTimerRemainingMinutes > 0 ? `◷ ${sleepTimerRemainingMinutes}m` : "◷"}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Video aspect mode ${settings.videoContentFit ?? "contain"}`}
          accessibilityState={{ expanded: playerMenu === "fit" }}
          onPress={() => setPlayerMenu((current) => (current === "fit" ? null : "fit"))}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>
            {(settings.videoContentFit ?? "contain").toUpperCase()}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Audio tracks"
          accessibilityState={{ expanded: playerMenu === "audio" }}
          disabled={isCasting}
          onPress={() => setPlayerMenu((current) => (current === "audio" ? null : "audio"))}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>AUDIO</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Playback speed ${playbackRate} times`}
          accessibilityState={{ expanded: playerMenu === "speed" }}
          disabled={isCasting}
          onPress={() => setPlayerMenu((current) => (current === "speed" ? null : "speed"))}
          style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>{playbackRate}×</Text>
        </Pressable>
        {isUsingVlc ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="VLC tuning options"
            accessibilityState={{ expanded: playerMenu === "vlc" }}
            onPress={() => setPlayerMenu((current) => (current === "vlc" ? null : "vlc"))}
            style={({ pressed }) => [
              styles.controlButton,
              playerMenu === "vlc" && styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>VLC</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="DVR recording and snapshot controls"
          accessibilityState={{ expanded: playerMenu === "dvr" }}
          onPress={() => setPlayerMenu((current) => (current === "dvr" ? null : "dvr"))}
          style={({ pressed }) => [
            styles.controlButton,
            isRecording && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>{isRecording ? "● REC" : "DVR"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle stream diagnostics overlay"
          accessibilityState={{ selected: settings.showStreamDiagnostics === true }}
          onPress={() => onUpdateSettings({ showStreamDiagnostics: !settings.showStreamDiagnostics })}
          style={({ pressed }) => [
            styles.controlButton,
            settings.showStreamDiagnostics && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>Stats</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Subtitles: ${subtitleTrack?.label || externalSubtitleLabel || "Off"}`}
          accessibilityState={{ expanded: playerMenu === "subtitles" }}
          disabled={isCasting}
          onPress={() => setPlayerMenu((current) => (current === "subtitles" ? null : "subtitles"))}
          style={({ pressed }) => [
            styles.controlButton,
            (subtitleTrack || externalSubtitleLabel || (vlcTextTrackId !== undefined && vlcTextTrackId >= 0)) &&
              styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>CC</Text>
        </Pressable>
      </View>

      <IptvPlayerMenus
        styles={styles}
        isAndroidTv={isAndroidTv}
        isUsingVlc={isUsingVlc}
        playerMenu={playerMenu}
        setPlayerMenu={setPlayerMenu}
        playbackRate={playbackRate}
        settings={settings}
        availableSubtitleTracks={availableSubtitleTracks}
        subtitleTrack={subtitleTrack}
        vlcTextTracks={vlcTextTracks}
        vlcTextTrackId={vlcTextTrackId}
        setVlcTextTrackId={setVlcTextTrackId}
        externalSubtitleLabel={externalSubtitleLabel}
        onPickExternalSubtitle={onPickExternalSubtitle}
        onLoadHlsSidecarSubtitles={onLoadHlsSidecarSubtitles}
        onClearExternalSubtitle={onClearExternalSubtitle}
        vlcAudioTracks={vlcAudioTracks}
        vlcAudioTrackId={vlcAudioTrackId}
        setVlcAudioTrackId={setVlcAudioTrackId}
        availableAudioTracks={availableAudioTracks}
        audioTrack={audioTrack}
        isRecording={isRecording}
        onToggleRecording={onToggleRecording}
        onCaptureSnapshot={onCaptureSnapshot}
        onOpenDvrList={onOpenDvrList}
        onSetPlaybackRate={onSetPlaybackRate}
        onSetSubtitleTrack={onSetSubtitleTrack}
        onSetAudioTrack={onSetAudioTrack}
        onUpdateSettings={onUpdateSettings}
      />

      {isLive || (isUsingVlc && duration <= 0) ? (
        <Text style={styles.livePlaybackHint}>
          Live stream — rewind and fast-forward are unavailable.
        </Text>
      ) : null}
    </GlassSurface>
  );
}
