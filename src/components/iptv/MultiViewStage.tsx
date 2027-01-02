import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";

import type { IPTVColors } from "../../constants/iptv";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import { buildVideoSource, isNativePlayerUrl } from "../../utils/iptv/videoSource";
import { GlassSheetFrame } from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";

function MultiViewPane({
  slotIndex,
  channel,
  source,
  defaultUserAgent,
  isAudioActive,
  colors,
  styles,
  onFocusAudio,
  onPickChannel,
  onExpandChannel,
}: {
  slotIndex: number;
  channel: Channel | null;
  source?: PlaylistSource;
  defaultUserAgent?: string;
  isAudioActive: boolean;
  colors: IPTVColors;
  styles: IPTVStyles;
  onFocusAudio: () => void;
  onPickChannel: () => void;
  onExpandChannel: (channelId: string) => void;
}) {
  const canPlayNative = Boolean(
    channel && !channel.streamError && isNativePlayerUrl(channel.url),
  );
  const player = useVideoPlayer(null, (p) => {
    p.staysActiveInBackground = false;
  });
  const playerRef = useRef(player);
  const isAudioActiveRef = useRef(isAudioActive);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);
  useEffect(() => {
    isAudioActiveRef.current = isAudioActive;
  }, [isAudioActive]);

  useEffect(() => {
    const activePlayer = playerRef.current;
    if (!canPlayNative || !channel) {
      activePlayer.pause();
      activePlayer.replace(null);
      return;
    }
    activePlayer.muted = !isAudioActiveRef.current;
    activePlayer.replace(
      buildVideoSource(channel, channel.url, source?.customHeaders, defaultUserAgent),
    );
    activePlayer.play();
  }, [canPlayNative, channel, defaultUserAgent, source?.customHeaders]);

  useEffect(() => {
    playerRef.current.muted = !isAudioActive;
  }, [isAudioActive]);

  return (
    <View
      style={{
        flex: 1,
        minWidth: 220,
        aspectRatio: 16 / 9,
        borderRadius: 12,
        borderWidth: isAudioActive ? 2 : 1,
        borderColor: isAudioActive ? colors.accent : colors.line,
        backgroundColor: "#05090d",
        overflow: "hidden",
      }}
    >
      {channel && canPlayNative ? (
        <VideoView
          player={player}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
          nativeControls={false}
        />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 12 }}>
          <Text style={styles.channelMeta}>
            {channel
              ? "Stream requires single-player VLC mode"
              : `Slot ${slotIndex + 1} · Empty`}
          </Text>
        </View>
      )}

      <View
        style={{
          position: "absolute",
          left: 6,
          right: 6,
          bottom: 6,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          backgroundColor: "rgba(5, 9, 13, 0.78)",
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 5,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Focus audio on slot ${slotIndex + 1}`}
          onPress={onFocusAudio}
          style={{ flex: 1, minWidth: 0 }}
        >
          <Text numberOfLines={1} style={{ color: isAudioActive ? colors.accent : colors.ink, fontSize: 11, fontWeight: "700" }}>
            {isAudioActive ? "🔊 " : "🔇 "}
            {channel ? channel.name : `Slot ${slotIndex + 1}`}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose channel for slot ${slotIndex + 1}`}
          onPress={onPickChannel}
          style={[styles.controlButton, { minHeight: 26, paddingHorizontal: 8 }]}
        >
          <Text style={[styles.controlButtonText, { fontSize: 10 }]}>Change</Text>
        </Pressable>
        {channel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Expand ${channel.name} to main player`}
            onPress={() => onExpandChannel(channel.id)}
            style={[styles.controlButton, { minHeight: 26, paddingHorizontal: 8 }]}
          >
            <Text style={[styles.controlButtonText, { fontSize: 10 }]}>⛶</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function MultiViewStage({
  layout,
  setLayout,
  slots,
  setSlots,
  activeAudioIndex,
  setActiveAudioIndex,
  channels,
  sources,
  defaultUserAgent,
  colors,
  styles,
  isLightTheme = false,
  onExpandChannel,
  onExitMultiView,
}: {
  layout: 2 | 4;
  setLayout: (layout: 2 | 4) => void;
  slots: (string | null)[];
  setSlots: (next: (string | null)[]) => void;
  activeAudioIndex: number;
  setActiveAudioIndex: (index: number) => void;
  channels: readonly Channel[];
  sources: readonly PlaylistSource[];
  defaultUserAgent?: string;
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  onExpandChannel: (channelId: string) => void;
  onExitMultiView: () => void;
}) {
  const [pickingSlot, setPickingSlot] = useState<number | null>(null);
  const channelById = new Map(channels.map((c) => [c.id, c]));
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const activeCount = layout;

  return (
    <View style={{ marginBottom: 12 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
          gap: 8,
        }}
      >
        <Text style={styles.sectionEyebrow}>MULTI-VIEW ({layout}× SPLIT SCREEN)</Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="2-up split view"
            onPress={() => setLayout(2)}
            style={[styles.controlButton, layout === 2 && styles.controlButtonActive]}
          >
            <Text style={styles.controlButtonText}>2-Up</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="4-up grid view"
            onPress={() => setLayout(4)}
            style={[styles.controlButton, layout === 4 && styles.controlButtonActive]}
          >
            <Text style={styles.controlButtonText}>2×2</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit Multi-View"
            onPress={onExitMultiView}
            style={styles.controlButton}
          >
            <Text style={styles.controlButtonText}>Exit Multi-View</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Array.from({ length: activeCount }, (_, idx) => {
          const chId = slots[idx] ?? null;
          const ch = chId ? channelById.get(chId) ?? null : null;
          return (
            <View
              key={idx}
              style={{
                width: layout === 2 ? "49%" : "49%",
                minWidth: 220,
                flexGrow: 1,
              }}
            >
              <MultiViewPane
                slotIndex={idx}
                channel={ch}
                source={ch ? sourceById.get(ch.sourceId) : undefined}
                defaultUserAgent={defaultUserAgent}
                isAudioActive={activeAudioIndex === idx}
                colors={colors}
                styles={styles}
                onFocusAudio={() => setActiveAudioIndex(idx)}
                onPickChannel={() => setPickingSlot(idx)}
                onExpandChannel={onExpandChannel}
              />
            </View>
          );
        })}
      </View>

      {pickingSlot !== null ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setPickingSlot(null)}
        >
          <GlassSheetFrame
            accentGlowColor={colors.accentDark}
            accessibilityViewIsModal
            backdropAccessible
            backdropLabel="Close slot channel picker"
            backdropStyle={styles.filterModalBackdrop}
            contentStyle={{ padding: 20 }}
            intensity={68}
            light={isLightTheme}
            onBackdropPress={() => setPickingSlot(null)}
            sheetStyle={[styles.filterModalCard, { padding: 0 }]}
          >
              <View style={styles.modalHeading}>
                <Text style={styles.modalTitle}>Select Slot {pickingSlot + 1}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={() => setPickingSlot(null)}
                  style={styles.closeButton}
                >
                  <Text style={styles.closeText}>×</Text>
                </Pressable>
              </View>
              <ScrollView style={styles.filterOptionList}>
                {channels
                  .filter((c) => !c.streamError && isNativePlayerUrl(c.url))
                  .slice(0, 100)
                  .map((ch) => (
                    <Pressable
                      key={ch.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Assign ${ch.name} to slot ${pickingSlot + 1}`}
                      onPress={() => {
                        const next = [...slots];
                        next[pickingSlot] = ch.id;
                        setSlots(next);
                        setPickingSlot(null);
                      }}
                      style={styles.filterOptionRow}
                    >
                      <Text numberOfLines={1} style={styles.filterOptionText}>
                        {ch.name}
                      </Text>
                      <Text style={styles.channelMeta}>{ch.group || "Live"}</Text>
                    </Pressable>
                  ))}
              </ScrollView>
          </GlassSheetFrame>
        </Modal>
      ) : null}
    </View>
  );
}
