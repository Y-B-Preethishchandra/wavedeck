import type { MutableRefObject } from "react";
import { Modal, Platform, ScrollView, Text, TextInput, View } from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import { THEME_COLORS } from "../../../constants/theme";
import {
  type AutoRefreshIntervalHours,
  type DvrRecording,
  hashParentalPin,
  type PlayerSettings,
  type ProgrammeReminder,
  type ReminderLeadMinutes,
  type VlcNetworkCachingMs,
} from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel, PlaylistSource } from "../../../utils/iptv/playlist";
import { formatPlaybackTime } from "../../../utils/iptv/videoSource";
import { GlassSheetFrame } from "../../common/GlassSurface";
import { InAppNotificationHost, type InAppNotificationItem } from "../../common/InAppNotification";
import Pressable from "../../common/TVFocusablePressable";

export function IptvToolsModal({
  visible,
  colors,
  styles,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  settings,
  updateSettings,
  keepPlayingAcrossTabs,
  setKeepPlayingAcrossTabs,
  recentChannels,
  reminders,
  remindersRef,
  saveReminders,
  isCheckingStreams,
  surfChannelCount,
  onCheckDeadStreams,
  allGroupOptions,
  sources,
  recordings,
  onDeleteRecording,
  onPlayRecording,
  onAnalyzeRecording,
  onAutoMatchEpg,
  onExportM3u,
  onExportLiveOnlyM3u,
  isParentalLocked,
  setParentalUnlocked,
  pinInput,
  setPinInput,
  pinFormError,
  setPinFormError,
  onSelectChannel,
  setNotice,
  notice = "",
  error = "",
  onClearNotice,
  onClearError,
  onClose,
}: {
  visible: boolean;
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  settings: PlayerSettings;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  keepPlayingAcrossTabs: boolean;
  setKeepPlayingAcrossTabs: React.Dispatch<React.SetStateAction<boolean>>;
  recentChannels: Channel[];
  reminders: ProgrammeReminder[];
  remindersRef: MutableRefObject<ProgrammeReminder[]>;
  saveReminders: (next: ProgrammeReminder[]) => void;
  isCheckingStreams: boolean;
  surfChannelCount: number;
  onCheckDeadStreams: () => void;
  allGroupOptions: string[];
  sources: PlaylistSource[];
  recordings?: DvrRecording[];
  onDeleteRecording?: (id: string) => void;
  onPlayRecording?: (rec: DvrRecording, startSec?: number) => void;
  onAnalyzeRecording?: (id: string) => void;
  onAutoMatchEpg?: () => void;
  onExportM3u?: (excludeDead: boolean) => void;
  onExportLiveOnlyM3u?: () => void;
  isParentalLocked: boolean;
  setParentalUnlocked: (unlocked: boolean) => void;
  pinInput: string;
  setPinInput: (pin: string) => void;
  pinFormError: string;
  setPinFormError: (message: string) => void;
  onSelectChannel: (channelId: string) => void;
  setNotice: (message: string) => void;
  notice?: string;
  error?: string;
  onClearNotice?: () => void;
  onClearError?: () => void;
  onClose: () => void;
}) {
  if (!visible) return null;

  const notificationItems: InAppNotificationItem[] = [];
  if (error && onClearError) {
    notificationItems.push({
      key: "tools-error",
      message: error,
      tone: "error",
      onDismiss: onClearError,
    });
  }
  if (notice && onClearNotice) {
    notificationItems.push({
      key: "tools-notice",
      message: notice,
      tone: "info",
      onDismiss: onClearNotice,
    });
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
      <GlassSheetFrame
        accentGlowColor={colors.accentDark}
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close IPTV panel"
        backdropStyle={styles.filterModalBackdrop}
        contentStyle={{ padding: 20 }}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.filterModalCard, { padding: 0 }]}
      >
          <View style={styles.modalHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>IPTV SETTINGS & TOOLS</Text>
              <Text style={styles.modalTitle}>Tools & Controls</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close tools and controls"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            <Text style={styles.toolSectionTitle}>BACKGROUND PLAYBACK ACROSS TABS</Text>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Keep IPTV playing when switching to Settings or Music"
              accessibilityHint="Allows current IPTV stream audio to continue when leaving the IPTV view."
              accessibilityState={{ checked: keepPlayingAcrossTabs }}
              onPress={() => setKeepPlayingAcrossTabs((value) => !value)}
              style={[
                styles.toolActionButton,
                keepPlayingAcrossTabs && styles.toolChipActive,
              ]}
            >
              <Text
                style={[
                  styles.toolActionButtonText,
                  keepPlayingAcrossTabs && styles.toolChipTextActive,
                ]}
              >
                {keepPlayingAcrossTabs
                  ? "✓ Keep playing when leaving IPTV"
                  : "Pause when leaving IPTV (tap to keep playing)"}
              </Text>
            </Pressable>

            <Text style={styles.toolSectionTitle}>RECENTLY WATCHED</Text>
            {recentChannels.length > 0 ? (
              <View style={styles.toolChipRow}>
                {recentChannels.map((channel) => (
                  <Pressable
                    key={channel.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Watch recent channel ${channel.name}`}
                    accessibilityState={{
                      selected: settings.selectedChannelId === channel.id,
                    }}
                    onPress={() => {
                      onSelectChannel(channel.id);
                      onClose();
                    }}
                    style={[
                      styles.toolChip,
                      settings.selectedChannelId === channel.id && styles.toolChipActive,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.toolChipText,
                        settings.selectedChannelId === channel.id && styles.toolChipTextActive,
                      ]}
                    >
                      {channel.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.channelMeta}>
                Channels you play will appear here for quick recall.
              </Text>
            )}

            <Text style={styles.toolSectionTitle}>SCHEDULED REMINDERS</Text>
            <View style={styles.toolChipRow}>
              {([
                [0, "At start"],
                [5, "5m early"],
                [10, "10m early"],
                [15, "15m early"],
              ] as [ReminderLeadMinutes, string][]).map(([minutes, label]) => {
                const selected = (settings.reminderLeadMinutes ?? 0) === minutes;
                return (
                  <Pressable
                    key={minutes}
                    accessibilityRole="button"
                    accessibilityLabel={`Remind ${label}`}
                    accessibilityState={{ selected }}
                    onPress={() => updateSettings({ reminderLeadMinutes: minutes })}
                    style={[styles.toolChip, selected && styles.toolChipActive]}
                  >
                    <Text style={[styles.toolChipText, selected && styles.toolChipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {reminders.length > 0 ? (
              <View style={styles.toolChipRow}>
                {reminders.map((reminder) => (
                  <Pressable
                    key={reminder.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Cancel reminder for ${reminder.title} on ${reminder.channelName}`}
                    onPress={() => {
                      saveReminders(
                        remindersRef.current.filter((item) => item.id !== reminder.id),
                      );
                      setNotice(`Canceled reminder for "${reminder.title}".`);
                    }}
                    style={styles.toolChip}
                  >
                    <Text numberOfLines={1} style={styles.toolChipText}>
                      × {reminder.title} ({reminder.channelName}) ·{" "}
                      {new Date(reminder.start).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.channelMeta}>
                Upcoming programme reminders you set will appear here.
              </Text>
            )}

            <Text style={styles.toolSectionTitle}>STREAM HEALTH CHECKER</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isCheckingStreams
                  ? "Stop stream health check"
                  : `Check stream health in current view, ${surfChannelCount} channels`
              }
              accessibilityState={{ busy: isCheckingStreams }}
              onPress={onCheckDeadStreams}
              style={({ pressed }) => [styles.toolActionButton, pressed && styles.pressed]}
            >
              <Text style={styles.toolActionButtonText}>
                {isCheckingStreams
                  ? "Checking HTTP streams… (tap to stop)"
                  : `Check streams in current view (${surfChannelCount})`}
              </Text>
            </Pressable>

            <Text style={styles.toolSectionTitle}>AUTO-REFRESH SCHEDULE</Text>
            <View style={styles.toolChipRow}>
              {([
                [0, "Every launch"],
                [6, "Every 6h"],
                [24, "Every 24h"],
                [-1, "Manual only"],
              ] as [AutoRefreshIntervalHours, string][]).map(([hours, label]) => {
                const selected = (settings.autoRefreshIntervalHours ?? 0) === hours;
                return (
                  <Pressable
                    key={hours}
                    accessibilityRole="button"
                    accessibilityLabel={`Auto refresh schedule ${label}`}
                    accessibilityState={{ selected }}
                    onPress={() => updateSettings({ autoRefreshIntervalHours: hours })}
                    style={[styles.toolChip, selected && styles.toolChipActive]}
                  >
                    <Text style={[styles.toolChipText, selected && styles.toolChipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.toolSectionTitle}>HIDDEN GROUPS (TAP TO HIDE/SHOW)</Text>
            {allGroupOptions.length > 0 ? (
              <View style={styles.toolChipRow}>
                {allGroupOptions.map((groupName) => {
                  const hidden = (settings.hiddenGroups ?? []).some(
                    (item) => item.toLocaleLowerCase() === groupName.toLocaleLowerCase(),
                  );
                  return (
                    <Pressable
                      key={groupName}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${hidden ? "Show" : "Hide"} group ${groupName}`}
                      accessibilityState={{ checked: hidden }}
                      onPress={() => {
                        const existing = settings.hiddenGroups ?? [];
                        const next = hidden
                          ? existing.filter(
                              (item) =>
                                item.toLocaleLowerCase() !== groupName.toLocaleLowerCase(),
                            )
                          : [...existing, groupName];
                        updateSettings({ hiddenGroups: next });
                      }}
                      style={[styles.toolChip, hidden && styles.toolChipActive]}
                    >
                      <Text style={[styles.toolChipText, hidden && styles.toolChipTextActive]}>
                        {hidden ? `Hidden · ${groupName}` : groupName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.channelMeta}>
                No playlist group categories found yet.
              </Text>
            )}

            <Text style={styles.toolSectionTitle}>PARENTAL LOCK</Text>
            {!settings.parentalPinHash ? (
              <View style={styles.pinInputRow}>
                <TextInput
                  accessibilityLabel="Create parental PIN"
                  value={pinInput}
                  onChangeText={(value) => {
                    setPinInput(value);
                    setPinFormError("");
                  }}
                  placeholder="Enter new 4+ digit PIN"
                  placeholderTextColor={colors.subtle}
                  secureTextEntry
                  keyboardType="number-pad"
                  maxLength={12}
                  style={[styles.textInput, styles.pinInput]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save parental PIN"
                  onPress={() => {
                    const trimmed = pinInput.trim();
                    if (trimmed.length < 4) {
                      setPinFormError("Enter at least 4 digits for the PIN.");
                      return;
                    }
                    updateSettings({ parentalPinHash: hashParentalPin(trimmed) });
                    setParentalUnlocked(true);
                    setPinInput("");
                    setPinFormError("");
                    setNotice("Parental PIN saved and unlocked for this session.");
                  }}
                  style={styles.channelJumpButton}
                >
                  <Text style={styles.channelJumpButtonText}>SET PIN</Text>
                </Pressable>
              </View>
            ) : isParentalLocked ? (
              <View style={styles.pinInputRow}>
                <TextInput
                  accessibilityLabel="Enter parental PIN to unlock"
                  value={pinInput}
                  onChangeText={(value) => {
                    setPinInput(value);
                    setPinFormError("");
                  }}
                  placeholder="Enter PIN to unlock"
                  placeholderTextColor={colors.subtle}
                  secureTextEntry
                  keyboardType="number-pad"
                  maxLength={12}
                  style={[styles.textInput, styles.pinInput]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Unlock parental controls"
                  onPress={() => {
                    if (hashParentalPin(pinInput.trim()) === settings.parentalPinHash) {
                      setParentalUnlocked(true);
                      setPinInput("");
                      setPinFormError("");
                    } else {
                      setPinFormError("Incorrect PIN.");
                    }
                  }}
                  style={styles.channelJumpButton}
                >
                  <Text style={styles.channelJumpButtonText}>UNLOCK</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.toolChipRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Lock parental session now"
                    onPress={() => setParentalUnlocked(false)}
                    style={styles.toolChip}
                  >
                    <Text style={styles.toolChipText}>Lock session now</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear parental PIN and unlock all playlists and groups"
                    onPress={() => {
                      updateSettings({
                        parentalPinHash: undefined,
                        lockedSourceIds: [],
                        lockedGroupKeys: [],
                      });
                      setParentalUnlocked(false);
                      setPinFormError("");
                      setNotice("Parental lock disabled.");
                    }}
                    style={styles.toolChip}
                  >
                    <Text style={styles.toolChipText}>Clear PIN</Text>
                  </Pressable>
                </View>
                {sources.length > 0 ? (
                  <>
                    <Text style={styles.channelMeta}>Lock playlists:</Text>
                    <View style={styles.toolChipRow}>
                      {sources.map((source) => {
                        const locked = (settings.lockedSourceIds ?? []).includes(source.id);
                        return (
                          <Pressable
                            key={source.id}
                            accessibilityRole="checkbox"
                            accessibilityLabel={`${locked ? "Unlock" : "Lock"} playlist ${source.name}`}
                            accessibilityState={{ checked: locked }}
                            onPress={() => {
                              const existing = settings.lockedSourceIds ?? [];
                              updateSettings({
                                lockedSourceIds: locked
                                  ? existing.filter((id) => id !== source.id)
                                  : [...existing, source.id],
                              });
                            }}
                            style={[styles.toolChip, locked && styles.toolChipActive]}
                          >
                            <Text
                              style={[
                                styles.toolChipText,
                                locked && styles.toolChipTextActive,
                              ]}
                            >
                              {locked ? `🔒 ${source.name}` : source.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}
                {allGroupOptions.length > 0 ? (
                  <>
                    <Text style={styles.channelMeta}>Lock channel groups:</Text>
                    <View style={styles.toolChipRow}>
                      {allGroupOptions.map((groupName) => {
                        const locked = (settings.lockedGroupKeys ?? []).some(
                          (g) => g.toLocaleLowerCase() === groupName.toLocaleLowerCase(),
                        );
                        return (
                          <Pressable
                            key={groupName}
                            accessibilityRole="checkbox"
                            accessibilityLabel={`${locked ? "Unlock" : "Lock"} group ${groupName}`}
                            accessibilityState={{ checked: locked }}
                            onPress={() => {
                              const existing = settings.lockedGroupKeys ?? [];
                              updateSettings({
                                lockedGroupKeys: locked
                                  ? existing.filter(
                                      (g) =>
                                        g.toLocaleLowerCase() !==
                                        groupName.toLocaleLowerCase(),
                                    )
                                  : [...existing, groupName],
                              });
                            }}
                            style={[styles.toolChip, locked && styles.toolChipActive]}
                          >
                            <Text
                              style={[
                                styles.toolChipText,
                                locked && styles.toolChipTextActive,
                              ]}
                            >
                              {locked ? `🔒 ${groupName}` : groupName}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}
              </>
            )}
            {pinFormError ? (
              <Text accessibilityRole="alert" style={styles.modalError}>
                {pinFormError}
              </Text>
            ) : null}

            <Text style={styles.toolSectionTitle}>PLAYLIST EXPORT & CUSTOM GROUPS</Text>
            {onExportM3u ? (
              <View style={styles.toolChipRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Export all channels to M3U"
                  onPress={() => onExportM3u(false)}
                  style={styles.toolChip}
                >
                  <Text style={styles.toolChipText}>⤓ Export All M3U</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Export working channels only to M3U"
                  onPress={() => onExportM3u(true)}
                  style={styles.toolChip}
                >
                  <Text style={styles.toolChipText}>⤓ Export Working (Skip Dead)</Text>
                </Pressable>
                {onExportLiveOnlyM3u ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Export Live TV channels only"
                    onPress={onExportLiveOnlyM3u}
                    style={styles.toolChip}
                  >
                    <Text style={styles.toolChipText}>⤓ Export Live TV Only</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {(settings.customGroups ?? []).length > 0 ? (
              <View style={[styles.toolChipRow, { marginTop: 8 }]}>
                {(settings.customGroups ?? []).map((grp) => (
                  <Pressable
                    key={grp.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete custom group ${grp.name}`}
                    onPress={() =>
                      updateSettings({
                        customGroups: (settings.customGroups ?? []).filter(
                          (item) => item.id !== grp.id,
                        ),
                      })
                    }
                    style={styles.toolChip}
                  >
                    <Text style={styles.toolChipText}>
                      × {grp.name} ({grp.channelIds.length})
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {Object.values(settings.channelOverrides ?? {}).some((o) => o.hidden) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Restore all hidden channels"
                onPress={() => {
                  const next: Record<string, NonNullable<PlayerSettings["channelOverrides"]>[string]> = {};
                  for (const [id, ov] of Object.entries(settings.channelOverrides ?? {})) {
                    const { hidden: _hidden, ...rest } = ov;
                    if (Object.keys(rest).length > 0) next[id] = rest;
                  }
                  updateSettings({ channelOverrides: next });
                  setNotice("Restored all hidden channels.");
                }}
                style={[styles.toolActionButton, { marginTop: 8 }]}
              >
                <Text style={styles.toolActionButtonText}>
                  Restore Hidden Channels ({Object.values(settings.channelOverrides ?? {}).filter((o) => o.hidden).length})
                </Text>
              </Pressable>
            ) : null}

            <Text style={styles.toolSectionTitle}>GLOBAL DEFAULT USER-AGENT</Text>
            <TextInput
              accessibilityLabel="Global default User-Agent"
              value={settings.defaultUserAgent ?? ""}
              onChangeText={(val) =>
                updateSettings({ defaultUserAgent: val.trim() ? val : undefined })
              }
              placeholder="Optional fallback User-Agent for streams"
              placeholderTextColor={colors.subtle}
              style={styles.textInput}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.toolSectionTitle}>VLC ENGINE TUNING</Text>
            <View style={styles.toolChipRow}>
              {([500, 1500, 3000, 5000] as VlcNetworkCachingMs[]).map((ms) => {
                const selected = (settings.vlcNetworkCachingMs ?? 1500) === ms;
                return (
                  <Pressable
                    key={ms}
                    accessibilityRole="button"
                    accessibilityLabel={`VLC buffer ${ms} milliseconds`}
                    accessibilityState={{ selected }}
                    onPress={() => updateSettings({ vlcNetworkCachingMs: ms })}
                    style={[styles.toolChip, selected && styles.toolChipActive]}
                  >
                    <Text style={[styles.toolChipText, selected && styles.toolChipTextActive]}>
                      Buffer {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Toggle VLC hardware decoding"
                accessibilityState={{ checked: settings.vlcHardwareDecoding !== false }}
                onPress={() =>
                  updateSettings({
                    vlcHardwareDecoding: settings.vlcHardwareDecoding === false,
                  })
                }
                style={[
                  styles.toolChip,
                  settings.vlcHardwareDecoding !== false && styles.toolChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.toolChipText,
                    settings.vlcHardwareDecoding !== false && styles.toolChipTextActive,
                  ]}
                >
                  {settings.vlcHardwareDecoding !== false ? "✓ HW Decode" : "HW Decode Off"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Toggle VLC deinterlacing"
                accessibilityState={{ checked: settings.vlcDeinterlace === true }}
                onPress={() =>
                  updateSettings({ vlcDeinterlace: !settings.vlcDeinterlace })
                }
                style={[
                  styles.toolChip,
                  settings.vlcDeinterlace === true && styles.toolChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.toolChipText,
                    settings.vlcDeinterlace === true && styles.toolChipTextActive,
                  ]}
                >
                  {settings.vlcDeinterlace ? "✓ Deinterlace" : "Deinterlace Off"}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.toolSectionTitle}>ON-DEVICE AI CONTROLS</Text>
            <View style={styles.toolChipRow}>
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel="Enable or disable all IPTV AI features"
                accessibilityState={{ checked: settings.aiEnabled !== false }}
                onPress={() =>
                  updateSettings({ aiEnabled: settings.aiEnabled === false })
                }
                style={[
                  styles.toolChip,
                  settings.aiEnabled !== false && styles.toolChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.toolChipText,
                    settings.aiEnabled !== false && styles.toolChipTextActive,
                  ]}
                >
                  {settings.aiEnabled !== false ? "✓ IPTV AI Enabled" : "IPTV AI Off"}
                </Text>
              </Pressable>
              {settings.aiEnabled !== false ? (
                <>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="Toggle AI smart EPG matching"
                    accessibilityState={{ checked: settings.aiSmartEpgEnabled !== false }}
                    onPress={() =>
                      updateSettings({
                        aiSmartEpgEnabled: settings.aiSmartEpgEnabled === false,
                      })
                    }
                    style={[
                      styles.toolChip,
                      settings.aiSmartEpgEnabled !== false && styles.toolChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.toolChipText,
                        settings.aiSmartEpgEnabled !== false && styles.toolChipTextActive,
                      ]}
                    >
                      {settings.aiSmartEpgEnabled !== false
                        ? "✓ Smart EPG"
                        : "Smart EPG Off"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="Toggle AI channel categorization"
                    accessibilityState={{ checked: settings.aiChannelCategorizeEnabled !== false }}
                    onPress={() =>
                      updateSettings({
                        aiChannelCategorizeEnabled: settings.aiChannelCategorizeEnabled === false,
                      })
                    }
                    style={[
                      styles.toolChip,
                      settings.aiChannelCategorizeEnabled !== false && styles.toolChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.toolChipText,
                        settings.aiChannelCategorizeEnabled !== false && styles.toolChipTextActive,
                      ]}
                    >
                      {settings.aiChannelCategorizeEnabled !== false
                        ? "✓ Smart Categories"
                        : "Smart Categories Off"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="Toggle AI smart failover ranking"
                    accessibilityState={{ checked: settings.aiSmartFailoverEnabled !== false }}
                    onPress={() =>
                      updateSettings({
                        aiSmartFailoverEnabled: settings.aiSmartFailoverEnabled === false,
                      })
                    }
                    style={[
                      styles.toolChip,
                      settings.aiSmartFailoverEnabled !== false && styles.toolChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.toolChipText,
                        settings.aiSmartFailoverEnabled !== false && styles.toolChipTextActive,
                      ]}
                    >
                      {settings.aiSmartFailoverEnabled !== false
                        ? "✓ Smart Failover"
                        : "Smart Failover Off"}
                    </Text>
                  </Pressable>
                  {Platform.OS === "web" ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel="Toggle web audio volume auto-leveler"
                      accessibilityState={{ checked: settings.aiAutoLevelAudio === true }}
                      onPress={() =>
                        updateSettings({ aiAutoLevelAudio: !settings.aiAutoLevelAudio })
                      }
                      style={[
                        styles.toolChip,
                        settings.aiAutoLevelAudio === true && styles.toolChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toolChipText,
                          settings.aiAutoLevelAudio === true && styles.toolChipTextActive,
                        ]}
                      >
                        {settings.aiAutoLevelAudio ? "✓ Audio Auto-Level" : "Audio Auto-Level Off"}
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </View>
            {settings.aiEnabled !== false && settings.aiSmartEpgEnabled !== false && onAutoMatchEpg ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Auto-link unmatched channels to XMLTV EPG"
                onPress={onAutoMatchEpg}
                style={[styles.toolActionButton, { marginTop: 8 }]}
              >
                <Text style={styles.toolActionButtonText}>
                  ✦ Auto-Link EPG Channels (On-Device AI)
                </Text>
              </Pressable>
            ) : null}

            <Text style={styles.toolSectionTitle}>DVR RECORDINGS</Text>
            {recordings && recordings.length > 0 ? (
              <View style={{ gap: 6 }}>
                {recordings.map((rec) => (
                  <View key={rec.id} style={{ gap: 4 }}>
                    <View style={styles.filterOptionRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Play recording ${rec.title}`}
                        onPress={() => {
                          if (rec.fileUri && onPlayRecording) {
                            onPlayRecording(rec);
                            onClose();
                          }
                        }}
                        style={{ flex: 1, minWidth: 0, paddingRight: 10 }}
                      >
                        <Text numberOfLines={1} style={styles.filterOptionText}>
                          {rec.status === "recording"
                            ? "● REC · "
                            : rec.status === "scheduled"
                              ? "◷ "
                              : ""}
                          {rec.title}
                        </Text>
                        <Text numberOfLines={1} style={styles.channelMeta}>
                          {rec.channelName} ·{" "}
                          {rec.status === "scheduled" && rec.scheduledStart
                            ? `Scheduled ${new Date(rec.scheduledStart).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : `${formatPlaybackTime(rec.durationSeconds)}${
                                rec.sizeBytes
                                  ? ` · ${(rec.sizeBytes / 1_048_576).toFixed(1)} MB`
                                  : ""
                              }`}
                          {rec.aiSummary ? ` · ${rec.aiSummary}` : ""}
                        </Text>
                      </Pressable>
                      {onAnalyzeRecording && rec.status === "completed" && rec.fileUri ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Analyze chapters for ${rec.title}`}
                          onPress={() => onAnalyzeRecording(rec.id)}
                          style={[styles.remindButton, { marginRight: 6 }]}
                        >
                          <Text style={styles.remindButtonText}>AI</Text>
                        </Pressable>
                      ) : null}
                      {onDeleteRecording ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete recording ${rec.title}`}
                          onPress={() => onDeleteRecording(rec.id)}
                          style={styles.removeSourceButton}
                        >
                          <Text style={styles.removeSourceText}>×</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {rec.aiChapters && rec.aiChapters.length > 0 && rec.fileUri && onPlayRecording ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={[styles.toolChipRow, { paddingHorizontal: 4 }]}
                      >
                        {rec.aiChapters.slice(0, 12).map((chapter, idx) => (
                          <Pressable
                            key={`${rec.id}:ch:${idx}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Jump to ${chapter.label} chapter at ${formatPlaybackTime(chapter.startSec)}`}
                            onPress={() => {
                              onPlayRecording(rec, chapter.startSec);
                              onClose();
                            }}
                            style={styles.toolChip}
                          >
                            <Text style={styles.toolChipText}>
                              {formatPlaybackTime(chapter.startSec)} {chapter.label}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.channelMeta}>
                Recorded and scheduled live DVR programmes will appear here.
              </Text>
            )}
          </ScrollView>
      </GlassSheetFrame>
      <InAppNotificationHost
        colors={THEME_COLORS[isLightTheme ? "light" : "dark"]}
        isLightTheme={isLightTheme}
        items={notificationItems}
        topOffset={Platform.OS === "ios" ? 54 : 16}
      />
      </View>
    </Modal>
  );
}
