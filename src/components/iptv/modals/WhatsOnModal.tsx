import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import type { RecommendedProgrammeEntry } from "../../../services/iptvAi/iptvHabitAi";
import type { ProgrammeReminder } from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type {
  GuideSource,
  LiveProgrammeEntry,
  Programme,
  ScheduleSearchEntry,
} from "../../../utils/iptv/guide";
import type { Channel } from "../../../utils/iptv/playlist";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";

export function WhatsOnModal({
  visible,
  colors,
  styles,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  aiEnabled = true,
  whatsOnQuery,
  setWhatsOnQuery,
  filteredLiveProgrammes,
  scheduleSearchResults,
  recommendedProgrammes,
  watchlistMatches,
  watchlistKeywords,
  onUpdateWatchlistKeywords,
  channels,
  reminders,
  onToggleReminder,
  onScheduleDvr,
  guideSources,
  onSelectChannel,
  onClose,
  nowMs,
}: {
  visible: boolean;
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  aiEnabled?: boolean;
  whatsOnQuery: string;
  setWhatsOnQuery: (query: string) => void;
  filteredLiveProgrammes: LiveProgrammeEntry[];
  scheduleSearchResults?: ScheduleSearchEntry[];
  recommendedProgrammes?: RecommendedProgrammeEntry[];
  watchlistMatches?: ScheduleSearchEntry[];
  watchlistKeywords?: string[];
  onUpdateWatchlistKeywords?: (next: string[]) => void;
  channels?: readonly Channel[];
  reminders?: readonly ProgrammeReminder[];
  onToggleReminder?: (programme: Programme, channel: Channel) => void;
  onScheduleDvr?: (channel: Channel, programme: Programme) => void;
  guideSources: GuideSource[];
  onSelectChannel: (channelId: string) => void;
  onClose: () => void;
  nowMs?: number;
}) {
  const [tab, setTab] = useState<"now" | "forYou" | "schedule" | "watchlist">("now");
  const [keywordInput, setKeywordInput] = useState("");

  if (!visible) return null;

  const effectiveTab = !aiEnabled && tab === "forYou" ? "now" : tab;
  const channelById = new Map((channels ?? []).map((c) => [c.id, c]));
  const reminderSet = new Set((reminders ?? []).map((r) => r.programmeId));
  const currentNowMs = nowMs ?? 0;

  const renderScheduleRow = (entry: ScheduleSearchEntry) => {
    const { channel, programme, matchedKeyword } = entry;
    const isLive = programme.start <= currentNowMs && programme.stop > currentNowMs;
    const fullChannel = channelById.get(channel.id);
    const isReminded = reminderSet.has(programme.id);
    return (
      <View
        key={`${channel.id}:${programme.id}`}
        style={[styles.filterOptionRow, { paddingVertical: 8 }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${programme.title} on ${channel.name}`}
          onPress={() => {
            onSelectChannel(channel.id);
            onClose();
          }}
          style={{ flex: 1, minWidth: 0, paddingRight: 10 }}
        >
          <Text style={styles.filterOptionText} numberOfLines={1}>
            {programme.title}
          </Text>
          <Text style={styles.channelMeta} numberOfLines={1}>
            {channel.name}
            {matchedKeyword ? ` · ★ "${matchedKeyword}"` : ""} ·{" "}
            {new Date(programme.start).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            –
            {new Date(programme.stop).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </Pressable>
        {isLive ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Watch ${channel.name} live`}
            onPress={() => {
              onSelectChannel(channel.id);
              onClose();
            }}
          >
            <Text style={styles.filterOptionCheck}>Watch ▶</Text>
          </Pressable>
        ) : fullChannel ? (
          <View style={{ flexDirection: "row", gap: 6 }}>
            {onToggleReminder ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isReminded ? "Remove reminder" : "Set reminder"}
                onPress={() => onToggleReminder(programme, fullChannel)}
                style={[styles.remindButton, isReminded && styles.remindButtonActive]}
              >
                <Text style={styles.remindButtonText}>
                  {isReminded ? "✓" : "Remind"}
                </Text>
              </Pressable>
            ) : null}
            {onScheduleDvr ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Schedule DVR for ${programme.title}`}
                onPress={() => onScheduleDvr(fullChannel, programme)}
                style={styles.remindButton}
              >
                <Text style={styles.remindButtonText}>REC</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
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
              <Text style={styles.sectionEyebrow}>EPG GUIDE & WATCHLIST</Text>
              <Text style={styles.modalTitle}>
                {effectiveTab === "now"
                  ? "What's On Now"
                  : effectiveTab === "forYou"
                    ? "For You (On-Device AI)"
                    : effectiveTab === "schedule"
                      ? "Full Schedule"
                      : "Keyword Watchlist"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close what's on now guide"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, marginTop: 12 }}
            contentContainerStyle={[styles.sourceTypeTabs, { marginTop: 0, marginBottom: 4, minWidth: "100%" }]}
          >
            {([
              ["now", "On Now"],
              ...(aiEnabled ? ([["forYou", "For You (AI)"]] as const) : []),
              ["schedule", "72h Schedule"],
              ["watchlist", `Watchlist (${watchlistKeywords?.length ?? 0})`],
            ] as ["now" | "forYou" | "schedule" | "watchlist", string][]).map(([key, label]) => (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: effectiveTab === key }}
                onPress={() => setTab(key)}
                style={[
                  styles.sourceTypeTab,
                  { paddingHorizontal: 12, minWidth: 88 },
                  effectiveTab === key && styles.sourceTypeTabActive,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sourceTypeTabText,
                    effectiveTab === key && styles.sourceTypeTabTextActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            {effectiveTab !== "watchlist" ? (
              <View style={[styles.searchBox, styles.whatsOnSearchBox]}>
                <Text style={styles.searchIcon}>⌕</Text>
                <TextInput
                  accessibilityLabel="Search programmes"
                  placeholder="Search shows, descriptions, or channels"
                  placeholderTextColor={colors.subtle}
                  value={whatsOnQuery}
                  onChangeText={setWhatsOnQuery}
                  style={styles.searchInput}
                  autoCapitalize="none"
                  returnKeyType="search"
                />
                {whatsOnQuery.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear programme search"
                    onPress={() => setWhatsOnQuery("")}
                    style={styles.searchClearButton}
                  >
                    <Text style={styles.searchClearText}>×</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <>
                {onUpdateWatchlistKeywords ? (
                  <View style={[styles.pinInputRow, { marginBottom: 10 }]}>
                    <TextInput
                      accessibilityLabel="Add watchlist keyword"
                      value={keywordInput}
                      onChangeText={setKeywordInput}
                      placeholder="Keyword (e.g. Champions League, News)"
                      placeholderTextColor={colors.subtle}
                      style={[styles.textInput, styles.pinInput]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add keyword"
                      onPress={() => {
                        const trimmed = keywordInput.trim();
                        if (!trimmed) return;
                        const existing = watchlistKeywords ?? [];
                        if (
                          !existing.some(
                            (k) => k.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
                          )
                        ) {
                          onUpdateWatchlistKeywords([...existing, trimmed]);
                        }
                        setKeywordInput("");
                      }}
                      style={styles.channelJumpButton}
                    >
                      <Text style={styles.channelJumpButtonText}>ADD</Text>
                    </Pressable>
                  </View>
                ) : null}
                {(watchlistKeywords ?? []).length > 0 ? (
                  <View style={[styles.toolChipRow, { marginBottom: 10 }]}>
                    {(watchlistKeywords ?? []).map((kw) => (
                      <Pressable
                        key={kw}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove watchlist keyword ${kw}`}
                        onPress={() =>
                          onUpdateWatchlistKeywords?.(
                            (watchlistKeywords ?? []).filter((item) => item !== kw),
                          )
                        }
                        style={styles.toolChip}
                      >
                        <Text style={styles.toolChipText}>× {kw}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </>
            )}

            {effectiveTab === "forYou" ? (
              (recommendedProgrammes ?? []).length > 0 ? (
                (recommendedProgrammes ?? []).map((entry) =>
                  renderScheduleRow({
                    ...entry,
                    matchedKeyword: entry.reason,
                  }),
                )
              ) : (
                <Text style={styles.filterOptionsEmpty}>
                  Watch channels, mark favorites, or add watchlist keywords with an XMLTV guide to see personalized recommendations.
                </Text>
              )
            ) : effectiveTab === "now" ? (
              filteredLiveProgrammes.length > 0 ? (
                filteredLiveProgrammes.map(({ channel, programme }) => (
                  <Pressable
                    key={`${channel.id}:${programme.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Watch ${programme.title} on ${channel.name}`}
                    accessibilityHint="Tunes to this channel now."
                    onPress={() => {
                      onSelectChannel(channel.id);
                      onClose();
                    }}
                    style={styles.filterOptionRow}
                  >
                    <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                      <Text style={styles.filterOptionText} numberOfLines={1}>
                        {programme.title}
                      </Text>
                      <Text style={styles.channelMeta} numberOfLines={1}>
                        {channel.name}
                        {channel.group ? ` · ${channel.group}` : ""} · ends{" "}
                        {new Date(programme.stop).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Text>
                    </View>
                    <Text style={styles.filterOptionCheck}>Watch ▶</Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.filterOptionsEmpty}>
                  {guideSources.length === 0
                    ? "Add an XMLTV guide source to browse live shows across channels."
                    : whatsOnQuery.trim()
                      ? "No currently airing programmes match your search."
                      : "No programmes are currently airing in your loaded guides."}
                </Text>
              )
            ) : effectiveTab === "schedule" ? (
              (scheduleSearchResults ?? []).length > 0 ? (
                (scheduleSearchResults ?? []).map(renderScheduleRow)
              ) : (
                <Text style={styles.filterOptionsEmpty}>
                  {guideSources.length === 0
                    ? "Add an XMLTV guide source to search future schedules."
                    : "No upcoming programmes match your search."}
                </Text>
              )
            ) : (watchlistMatches ?? []).length > 0 ? (
              (watchlistMatches ?? []).map(renderScheduleRow)
            ) : (
              <Text style={styles.filterOptionsEmpty}>
                {(watchlistKeywords ?? []).length === 0
                  ? "Add keywords (teams, shows, movies) to track matching broadcasts across your EPG."
                  : "No upcoming broadcasts match your watchlist keywords yet."}
              </Text>
            )}
          </ScrollView>
      </GlassSheetFrame>
    </Modal>
  );
}
