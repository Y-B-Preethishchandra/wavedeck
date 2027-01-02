import type { ComponentRef, RefObject } from "react";
import { Text, View } from "react-native";

import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";
import GlassSurface from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";

export function IptvTvHud({
  blurTarget,
  styles,
  isAndroidTv,
  isPlayerFullscreen,
  showTvOverlayControls,
  setShowTvOverlayControls,
  selectedChannel,
  catchupPlayback,
  activeEpisodePlayback,
  programmeGuide,
  isMuted,
  volumePercent,
  isPlaying,
  isCasting,
  showEpgOverlay,
  setShowEpgOverlay,
  settings,
  onTogglePlayPause,
  onStopPlayback,
  onStepChannel,
  onAdjustVolume,
  onToggleMute,
  onCycleVideoContentFit,
  onOpenEpgGrid,
  onToggleDiagnostics,
  onClearCatchup,
  onToggleFullscreen,
  onToggleFullscreenDrawer,
  livePausedAtMs,
  onJumpToLive,
  isRecording,
  onToggleRecording,
}: {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  styles: IPTVStyles;
  isAndroidTv: boolean;
  isPlayerFullscreen: boolean;
  showTvOverlayControls: boolean;
  setShowTvOverlayControls: (show: boolean) => void;
  selectedChannel: Channel;
  catchupPlayback: { channelId: string; title: string; url: string } | null;
  activeEpisodePlayback: {
    channelId: string;
    episodeId: string;
    title: string;
    url: string;
  } | null;
  programmeGuide: Programme[];
  isMuted: boolean;
  volumePercent: number;
  isPlaying: boolean;
  isCasting: boolean;
  showEpgOverlay: boolean;
  setShowEpgOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  settings: PlayerSettings;
  onTogglePlayPause: () => void;
  onStopPlayback: () => void;
  onStepChannel: (delta: 1 | -1) => void;
  onAdjustVolume: (delta: number) => void;
  onToggleMute: () => void;
  onCycleVideoContentFit: () => void;
  onOpenEpgGrid: () => void;
  onToggleDiagnostics: () => void;
  onClearCatchup: () => void;
  onToggleFullscreen: () => void;
  onToggleFullscreenDrawer?: () => void;
  livePausedAtMs?: number | null;
  onJumpToLive?: () => void;
  isRecording?: boolean;
  onToggleRecording?: () => void;
}) {
  if (!showTvOverlayControls) {
    return (
      <View accessibilityRole="toolbar" style={styles.tvHudCollapsedRow}>
        <GlassSurface
          blurTarget={blurTarget}
          intensity={44}
          style={[styles.tvHudPill, { paddingHorizontal: 0, backgroundColor: "rgba(10, 12, 14, 0.72)" }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show fullscreen controls"
            accessibilityHint="Expands the fullscreen playback control bar."
            hasTVPreferredFocus={isAndroidTv && isPlayerFullscreen}
            onPress={() => setShowTvOverlayControls(true)}
            style={({ pressed }) => [{ paddingHorizontal: 14, minHeight: isAndroidTv ? 44 : 36, justifyContent: "center" }, pressed && styles.pressed]}
          >
            <Text style={[styles.controlButtonText, { color: "#FFFFFF" }]}>Controls</Text>
          </Pressable>
        </GlassSurface>
        <GlassSurface
          blurTarget={blurTarget}
          intensity={44}
          style={[styles.tvHudPill, styles.controlButtonActive, { paddingHorizontal: 0, backgroundColor: "rgba(10, 12, 14, 0.72)" }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit fullscreen"
            accessibilityHint="Returns to split guide and channel list view."
            onPress={onToggleFullscreen}
            style={({ pressed }) => [
              { paddingHorizontal: 14, minHeight: isAndroidTv ? 44 : 36, justifyContent: "center" },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.controlButtonText, { color: "#FFFFFF" }]}>⛶ Exit</Text>
          </Pressable>
        </GlassSurface>
      </View>
    );
  }

  return (
    <GlassSurface
      blurTarget={blurTarget}
      intensity={52}
      style={[styles.tvHudBar, { padding: 0, backgroundColor: "rgba(10, 12, 14, 0.62)" }]}
      contentStyle={{ padding: isAndroidTv ? 16 : 12, gap: 10 }}
    >
      <View accessibilityRole="toolbar" style={{ gap: 10 }}>
      <View style={styles.tvHudHeader}>
        <View style={styles.tvHudInfo}>
          <Text style={styles.tvHudTitle} numberOfLines={1}>
            {selectedChannel.name}
          </Text>
          <Text style={styles.tvHudSub} numberOfLines={1}>
            {catchupPlayback
              ? `⟲ CATCH-UP: ${catchupPlayback.title}`
              : activeEpisodePlayback
              ? `SERIES · ${activeEpisodePlayback.title}`
              : programmeGuide[0]
              ? `NOW: ${programmeGuide[0].title}`
              : selectedChannel.group || "Live TV"}
          </Text>
        </View>
        <View accessibilityLiveRegion="polite" style={styles.tvHudVolumeBadge}>
          <Text style={styles.tvHudVolumeText}>
            {isMuted ? "MUTED" : `VOL ${volumePercent}%`}
          </Text>
        </View>
      </View>
      <View style={styles.tvHudActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause playback" : "Play playback"}
          accessibilityHint="Toggles playback in fullscreen."
          hasTVPreferredFocus={isAndroidTv && isPlayerFullscreen}
          disabled={isCasting}
          onPress={onTogglePlayPause}
          style={({ pressed }) => [
            styles.tvHudPrimaryButton,
            isCasting && styles.controlButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryControlText}>{isPlaying ? "Ⅱ Pause" : "▶ Play"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop playback"
          accessibilityHint="Stops playback and closes the channel view."
          onPress={onStopPlayback}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>■ Stop</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous channel"
          accessibilityHint="Switches to the previous channel in the current list."
          onPress={() => onStepChannel(-1)}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>◀ CH</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next channel"
          accessibilityHint="Switches to the next channel in the current list."
          onPress={() => onStepChannel(1)}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>CH ▶</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease volume"
          accessibilityHint="Reduces system volume by 10 percent."
          onPress={() => onAdjustVolume(-0.1)}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>Vol −</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isMuted ? "Unmute audio" : "Mute audio"}
          accessibilityHint="Toggles audio mute."
          accessibilityState={{ selected: isMuted }}
          onPress={onToggleMute}
          style={({ pressed }) => [
            styles.tvHudButton,
            isMuted && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>{isMuted ? "🔇 Unmute" : "🔊 Mute"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase volume"
          accessibilityHint="Increases system volume by 10 percent."
          onPress={() => onAdjustVolume(0.1)}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>Vol +</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle live EPG overlay"
          accessibilityHint="Shows or hides current and upcoming guide details."
          accessibilityState={{ selected: showEpgOverlay }}
          onPress={() => setShowEpgOverlay((open) => !open)}
          style={({ pressed }) => [
            styles.tvHudButton,
            showEpgOverlay && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>EPG</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Aspect mode ${settings.videoContentFit ?? "contain"}`}
          accessibilityHint="Cycles between contain, cover, and stretch aspect ratios."
          onPress={onCycleVideoContentFit}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>
            {(settings.videoContentFit ?? "contain").toUpperCase()}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open TV schedule grid"
          accessibilityHint="Opens the horizontal timeline guide and catch-up player."
          onPress={onOpenEpgGrid}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>TV Grid</Text>
        </Pressable>
        {onToggleFullscreenDrawer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open quick channel list"
            onPress={onToggleFullscreenDrawer}
            style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
          >
            <Text style={styles.controlButtonText}>Channels</Text>
          </Pressable>
        ) : null}
        {onToggleRecording ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isRecording ? "Stop DVR recording" : "Start DVR recording"}
            onPress={onToggleRecording}
            style={({ pressed }) => [
              styles.tvHudButton,
              isRecording && styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>
              {isRecording ? "■ Stop REC" : "● REC"}
            </Text>
          </Pressable>
        ) : null}
        {livePausedAtMs && onJumpToLive ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to live broadcast"
            onPress={onJumpToLive}
            style={({ pressed }) => [
              styles.tvHudButton,
              styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>● Jump Live</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle stream diagnostics overlay"
          accessibilityHint="Shows or hides player engine, quality cap, and stream health stats."
          accessibilityState={{ selected: settings.showStreamDiagnostics === true }}
          onPress={onToggleDiagnostics}
          style={({ pressed }) => [
            styles.tvHudButton,
            settings.showStreamDiagnostics && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>Stats</Text>
        </Pressable>
        {catchupPlayback ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to live stream"
            accessibilityHint="Exits catch-up archive playback back to the live broadcast."
            onPress={onClearCatchup}
            style={({ pressed }) => [
              styles.tvHudButton,
              styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.controlButtonText}>● LIVE</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide fullscreen controls"
          accessibilityHint="Minimizes the fullscreen control bar."
          onPress={() => setShowTvOverlayControls(false)}
          style={({ pressed }) => [styles.tvHudButton, pressed && styles.pressed]}
        >
          <Text style={styles.controlButtonText}>Hide HUD</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exit fullscreen"
          accessibilityHint="Returns to split guide and channel list view."
          onPress={onToggleFullscreen}
          style={({ pressed }) => [
            styles.tvHudButton,
            styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.controlButtonText}>⛶ Exit</Text>
        </Pressable>
      </View>
      </View>
    </GlassSurface>
  );
}
