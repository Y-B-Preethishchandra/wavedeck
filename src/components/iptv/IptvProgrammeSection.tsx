import type { ComponentRef, RefObject } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";

import type { IPTVColors } from "../../constants/iptv";
import type { ProgrammeReminder } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { GuideSource, Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";
import GlassSurface from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";

export function IptvProgrammeSection({
  colors,
  styles,
  isLightTheme = false,
  ambientBlurTarget,
  nowMs,
  selectedChannel,
  isRetrying,
  isUsingVlc,
  vlcIsLoading,
  vlcError,
  status,
  playbackErrorMessage,
  recoveryMessage,
  isOffline,
  onRetryPlayback,
  guideSources,
  guideMatchAmbiguous,
  programmeGuide,
  reminders,
  onToggleReminder,
  onScheduleDvr,
  onOpenEpgMapper,
  onOpenVodInfo,
}: {
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  nowMs: number;
  selectedChannel: Channel | null;
  isRetrying: boolean;
  isUsingVlc: boolean;
  vlcIsLoading: boolean;
  vlcError: string;
  status: string;
  playbackErrorMessage?: string;
  recoveryMessage: string;
  isOffline: boolean;
  onRetryPlayback: () => void;
  guideSources: GuideSource[];
  guideMatchAmbiguous: boolean;
  programmeGuide: Programme[];
  reminders: ProgrammeReminder[];
  onToggleReminder: (programme: Programme, channel: Channel) => void;
  onScheduleDvr?: (channel: Channel, programme: Programme) => void;
  onOpenEpgMapper?: (channel: Channel) => void;
  onOpenVodInfo?: (channel: Channel) => void;
}) {
  return (
    <>
      <View accessibilityLiveRegion="polite" style={styles.nowPlaying}>
        <View style={styles.nowPlayingText}>
          <Text style={styles.sectionEyebrow}>
            {selectedChannel ? "NOW PLAYING" : "READY WHEN YOU ARE"}
          </Text>
          <Text style={styles.nowTitle} numberOfLines={1}>
            {selectedChannel?.name ?? "Your IPTV player"}
          </Text>
          {selectedChannel?.group ? (
            <Text style={styles.mutedText}>{selectedChannel.group}</Text>
          ) : null}
        </View>
        {selectedChannel &&
        !selectedChannel.streamError &&
        (isRetrying || (isUsingVlc ? vlcIsLoading : status === "loading")) ? (
          <ActivityIndicator accessibilityLabel="Loading stream" color={colors.accent} />
        ) : null}
      </View>

      {selectedChannel &&
      (selectedChannel.streamError || (isUsingVlc ? vlcError : playbackErrorMessage)) ? (
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          intensity={32}
          style={[
            styles.errorBanner,
            {
              padding: 0,
              borderWidth: 1,
              borderColor: isLightTheme
                ? "rgba(180, 35, 24, 0.34)"
                : "rgba(240, 141, 126, 0.48)",
              borderRadius: 12,
            },
          ]}
          contentStyle={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 12,
          }}
        >
          <View
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            style={{ flex: 1, gap: 2 }}
          >
            <Text
              style={{
                color: colors.danger,
                fontSize: 9,
                fontWeight: "800",
                letterSpacing: 1.4,
              }}
            >
              CHANNEL ERROR
            </Text>
            <Text style={{ color: colors.ink, fontSize: 12, lineHeight: 17 }}>
              {selectedChannel.streamError ?? (isUsingVlc ? vlcError : playbackErrorMessage)}
            </Text>
          </View>
        </GlassSurface>
      ) : null}

      {selectedChannel && !selectedChannel.streamError && (recoveryMessage || isOffline) ? (
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          intensity={32}
          style={[styles.recoveryPanel, { padding: 0, borderColor: colors.accentBorder }]}
          contentStyle={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12 }}
        >
          <View accessibilityLiveRegion="polite" style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Text style={styles.recoveryText}>
              {isOffline
                ? "No internet connection. Playback will retry when you reconnect."
                : recoveryMessage}
            </Text>
            {(status === "error" || Boolean(vlcError)) && !isOffline && Platform.OS !== "web" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry channel stream now"
                accessibilityHint="Attempts to reconnect the current live stream."
                onPress={onRetryPlayback}
                style={styles.retryButton}
              >
                <Text style={styles.retryButtonText}>Retry now</Text>
              </Pressable>
            ) : null}
          </View>
        </GlassSurface>
      ) : null}

      <View style={styles.guideHeader}>
        <View>
          <Text style={styles.sectionEyebrow}>ON THIS CHANNEL</Text>
          <Text style={styles.sectionTitle}>Programme guide</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {selectedChannel?.mediaType === "vod" && onOpenVodInfo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View details for ${selectedChannel.name}`}
              onPress={() => onOpenVodInfo(selectedChannel)}
              style={styles.remindButton}
            >
              <Text style={styles.remindButtonText}>VOD Info</Text>
            </Pressable>
          ) : null}
          {selectedChannel && guideSources.length > 0 && onOpenEpgMapper ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Link EPG channel for ${selectedChannel.name}`}
              onPress={() => onOpenEpgMapper(selectedChannel)}
              style={styles.remindButton}
            >
              <Text style={styles.remindButtonText}>Link EPG</Text>
            </Pressable>
          ) : null}
          <Text style={styles.countText}>
            {guideSources.length} {guideSources.length === 1 ? "guide" : "guides"}
          </Text>
        </View>
      </View>
      {guideMatchAmbiguous ? (
        <Text style={styles.mutedText}>
          Matched by channel name across multiple guide entries. Tap Link EPG above to pin the exact guide channel.
        </Text>
      ) : null}
      {programmeGuide.length > 0 ? (
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          intensity={28}
          style={[
            styles.programmeList,
            {
              paddingHorizontal: 0,
              backgroundColor: isLightTheme ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.06)",
            },
          ]}
          contentStyle={{ paddingHorizontal: 14 }}
        >
          {programmeGuide.map((programme) => {
            const current = programme.start <= nowMs && programme.stop > nowMs;
            const isReminded = reminders.some((r) => r.programmeId === programme.id);
            return (
              <View key={programme.id} style={styles.programmeRow}>
                <View style={styles.programmeTime}>
                  <Text style={styles.programmeStatus}>{current ? "NOW" : "UP NEXT"}</Text>
                  <Text style={styles.programmeClock}>
                    {new Date(programme.start).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
                <View style={styles.programmeInfo}>
                  <Text style={styles.programmeTitle} numberOfLines={1}>
                    {programme.title}
                  </Text>
                  {programme.description ? (
                    <Text style={styles.programmeDescription} numberOfLines={2}>
                      {programme.description}
                    </Text>
                  ) : null}
                </View>
                {!current && selectedChannel ? (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        isReminded
                          ? `Remove reminder for ${programme.title}`
                          : `Set reminder for ${programme.title}`
                      }
                      accessibilityHint="Schedules or cancels a reminder before this programme starts."
                      accessibilityState={{ selected: isReminded }}
                      onPress={() => onToggleReminder(programme, selectedChannel)}
                      style={[styles.remindButton, isReminded && styles.remindButtonActive]}
                    >
                      <Text style={styles.remindButtonText}>
                        {isReminded ? "✓ Reminded" : "Remind"}
                      </Text>
                    </Pressable>
                    {onScheduleDvr ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Schedule DVR recording for ${programme.title}`}
                        onPress={() => onScheduleDvr(selectedChannel, programme)}
                        style={styles.remindButton}
                      >
                        <Text style={styles.remindButtonText}>● REC</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </GlassSurface>
      ) : (
        <Text style={styles.guideEmpty}>
          {guideSources.length === 0
            ? "Add an XMLTV guide source to see this channel’s schedule."
            : "No upcoming listings match this channel. Check its tvg-id or guide channel ID."}
        </Text>
      )}
    </>
  );
}
