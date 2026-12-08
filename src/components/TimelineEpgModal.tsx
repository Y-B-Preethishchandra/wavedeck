import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";

import type { GuideChannel, Programme } from "../guide";
import { findGuideChannelMatches } from "../guide";
import type { Channel, PlaylistSource } from "../playlist";
import type { ProgrammeReminder } from "../storage";
import { buildCatchupUrl } from "../xtream";
import Pressable from "../TVFocusablePressable";

const PX_PER_MINUTE = 3;
const PAST_HOURS = 4;
const FUTURE_HOURS = 6;
const TOTAL_MINUTES = (PAST_HOURS + FUTURE_HOURS) * 60;
const GRID_WIDTH = TOTAL_MINUTES * PX_PER_MINUTE;

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const DEFAULT_ROW_LIMIT = 45;

export function TimelineEpgModal({
  visible,
  onClose,
  channels,
  sources,
  loadedGuides,
  reminders,
  isTvDevice,
  isAndroidTv,
  colors,
  onTuneLive,
  onPlayCatchup,
  onToggleReminder,
}: {
  visible: boolean;
  onClose: () => void;
  channels: readonly Channel[];
  sources: readonly PlaylistSource[];
  loadedGuides: { channels: GuideChannel[]; programmes: Programme[] }[];
  reminders: readonly ProgrammeReminder[];
  isTvDevice: boolean;
  isAndroidTv: boolean;
  colors: {
    bg: string;
    panel: string;
    panelRaised: string;
    line: string;
    ink: string;
    muted: string;
    subtle: string;
    accent: string;
    accentDark: string;
    accentBorder: string;
  };
  onTuneLive: (channelId: string) => void;
  onPlayCatchup: (channel: Channel, programme: Programme, catchupUrl: string) => void;
  onToggleReminder: (programme: Programme, channel: Channel) => void;
}) {
  const [anchorNow, setAnchorNow] = useState(() => Date.now());
  const [rowLimit, setRowLimit] = useState(DEFAULT_ROW_LIMIT);
  const [statusNote, setStatusNote] = useState("");
  const timelineScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const didAutoScrollOpenRef = useRef(false);
  const handleClose = () => {
    setStatusNote("");
    setRowLimit(DEFAULT_ROW_LIMIT);
    onClose();
  };

  useEffect(() => {
    if (!visible) {
      didAutoScrollOpenRef.current = false;
      return;
    }
    const immediate = setTimeout(() => {
      setAnchorNow(Date.now());
    }, 0);
    const interval = setInterval(() => {
      setAnchorNow(Date.now());
    }, 60_000);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, [visible]);

  const windowStartMs = useMemo(() => {
    const roundedNow = new Date(anchorNow);
    roundedNow.setMinutes(roundedNow.getMinutes() >= 30 ? 30 : 0, 0, 0);
    return roundedNow.getTime() - PAST_HOURS * 3_600_000;
  }, [anchorNow]);
  const windowEndMs = windowStartMs + TOTAL_MINUTES * 60_000;
  const nowOffsetPx = Math.max(
    0,
    Math.min(GRID_WIDTH, ((anchorNow - windowStartMs) / 60_000) * PX_PER_MINUTE),
  );

  useEffect(() => {
    if (!visible || didAutoScrollOpenRef.current) return;
    didAutoScrollOpenRef.current = true;
    const timer = setTimeout(() => {
      timelineScrollRef.current?.scrollTo({
        x: Math.max(0, nowOffsetPx - 140),
        animated: false,
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [nowOffsetPx, visible]);

  const timeSlots = useMemo(() => {
    const slots: number[] = [];
    for (let m = 0; m < TOTAL_MINUTES; m += 30) {
      slots.push(windowStartMs + m * 60_000);
    }
    return slots;
  }, [windowStartMs]);

  const { rows, hasMoreRows } = useMemo(() => {
    if (!visible || loadedGuides.length === 0) {
      return { rows: [], hasMoreRows: false };
    }
    const allGuideChannels = loadedGuides.flatMap((g) => g.channels);
    const allProgrammes = loadedGuides.flatMap((g) => g.programmes);
    const sourceById = new Map(sources.map((s) => [s.id, s]));
    const reminderSet = new Set(reminders.map((r) => r.programmeId));

    const results: {
      channel: Channel;
      programmes: {
        programme: Programme;
        marginLeft: number;
        width: number;
        status: "past" | "live" | "future";
        catchupUrl: string | null;
        isReminded: boolean;
      }[];
    }[] = [];
    let truncated = false;

    for (const channel of channels) {
      if (channel.streamError) continue;
      const resolution = findGuideChannelMatches(channel, allGuideChannels);
      if (resolution.matches.length === 0) continue;
      const matchKeys = new Set(resolution.matches.map((m) => `${m.sourceId}:${m.id}`));
      const creds = sourceById.get(channel.sourceId)?.xtream;

      let cursorPx = 0;
      const sortedProgrammes = allProgrammes
        .filter(
          (p) =>
            matchKeys.has(`${p.sourceId}:${p.channelId}`) &&
            p.stop > windowStartMs &&
            p.start < windowEndMs,
        )
        .sort((a, b) => a.start - b.start);
      const channelProgrammes: {
        programme: Programme;
        marginLeft: number;
        width: number;
        status: "past" | "live" | "future";
        catchupUrl: string | null;
        isReminded: boolean;
      }[] = [];
      for (const programme of sortedProgrammes) {
        const clampedStart = Math.max(windowStartMs, programme.start);
        const clampedStop = Math.min(windowEndMs, programme.stop);
        const left = ((clampedStart - windowStartMs) / 60_000) * PX_PER_MINUTE;
        const width = Math.max(48, ((clampedStop - clampedStart) / 60_000) * PX_PER_MINUTE - 2);
        const marginLeft = Math.max(0, left - cursorPx);
        cursorPx += marginLeft + width;
        const status: "past" | "live" | "future" =
          programme.stop <= anchorNow
            ? "past"
            : programme.start <= anchorNow
              ? "live"
              : "future";
        const catchupUrl =
          status === "past"
            ? buildCatchupUrl(channel, programme.start, programme.stop, creds)
            : null;
        channelProgrammes.push({
          programme,
          marginLeft,
          width,
          status,
          catchupUrl,
          isReminded: reminderSet.has(programme.id),
        });
      }

      if (channelProgrammes.length > 0) {
        if (results.length >= rowLimit) {
          truncated = true;
          break;
        }
        results.push({ channel, programmes: channelProgrammes });
      }
    }
    return { rows: results, hasMoreRows: truncated };
  }, [anchorNow, channels, loadedGuides, reminders, rowLimit, sources, visible, windowEndMs, windowStartMs]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessible={!isTvDevice}
          focusable={!isTvDevice}
          importantForAccessibility={isTvDevice ? "no" : "auto"}
          accessibilityRole="button"
          accessibilityLabel="Close TV EPG timeline grid"
          onPress={handleClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: colors.panel, borderColor: colors.line },
          ]}
        >
          <View style={styles.header}>
            <View>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>
                TIMELINE EPG GRID & CATCH-UP
              </Text>
              <Text style={[styles.title, { color: colors.ink }]}>TV Schedule</Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Jump timeline to current time"
                accessibilityHint="Scrolls the EPG timeline horizontally to currently airing shows."
                hasTVPreferredFocus={isAndroidTv && rows.length > 0}
                onPress={() => {
                  const freshNow = Date.now();
                  setAnchorNow(freshNow);
                  const freshOffset = Math.max(
                    0,
                    Math.min(GRID_WIDTH, ((freshNow - windowStartMs) / 60_000) * PX_PER_MINUTE),
                  );
                  timelineScrollRef.current?.scrollTo({
                    x: Math.max(0, freshOffset - 140),
                    animated: true,
                  });
                }}
                style={[
                  styles.nowButton,
                  isAndroidTv && styles.tvNowButton,
                  { backgroundColor: colors.accentDark, borderColor: colors.accentBorder },
                ]}
              >
                <Text style={[styles.nowButtonText, isAndroidTv && styles.tvMetaText, { color: colors.accent }]}>
                  ● NOW
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close timeline EPG grid"
                accessibilityHint="Closes the timeline guide."
                hasTVPreferredFocus={isAndroidTv && rows.length === 0}
                onPress={handleClose}
                style={[
                  styles.closeButton,
                  isAndroidTv && styles.tvCloseButton,
                  { backgroundColor: colors.panelRaised },
                ]}
              >
                <Text style={[styles.closeText, { color: colors.ink }]}>×</Text>
              </Pressable>
            </View>
          </View>
          <View accessibilityLiveRegion="polite" style={styles.legendRow}>
            <Text style={[styles.legendText, isAndroidTv && styles.tvMetaText, { color: colors.muted }]}>
              {statusNote ||
                (isAndroidTv
                  ? "D-pad: move across channels & time · OK: Watch live, play past Catch-Up, or toggle future reminders · Back: Close"
                  : "Tap NOW shows to watch live, past Catch-Up shows to replay, or upcoming shows to set a reminder.")}
            </Text>
          </View>

          {rows.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {loadedGuides.length === 0
                ? "Add an XMLTV guide (or login with Xtream Codes) to populate the timeline grid."
                : "No EPG schedule slots overlap the current 10-hour window for filtered channels."}
            </Text>
          ) : (
            <ScrollView style={styles.verticalScroll}>
              <View style={styles.gridFrame}>
                <View style={[styles.channelCol, isAndroidTv && styles.tvChannelCol]}>
                  <View style={[styles.cornerCell, isAndroidTv && styles.tvRulerHeight, { borderColor: colors.line }]}>
                    <Text style={[styles.rulerText, isAndroidTv && styles.tvMetaText, { color: colors.subtle }]}>
                      CHANNEL
                    </Text>
                  </View>
                  {rows.map(({ channel }) => (
                    <Pressable
                      key={channel.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Tune to ${channel.name}${channel.catchup ? ", supports catch-up" : ""}`}
                      accessibilityHint="Switches directly to this channel."
                      onPress={() => {
                        onTuneLive(channel.id);
                        onClose();
                      }}
                      style={[
                        styles.channelNameCell,
                        isAndroidTv && styles.tvRowHeight,
                        { borderColor: colors.line, backgroundColor: colors.panelRaised },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.channelName, isAndroidTv && styles.tvTitleText, { color: colors.ink }]}
                      >
                        {channel.name}
                      </Text>
                      {channel.catchup ? (
                        <Text style={[styles.catchupBadge, isAndroidTv && styles.tvBadgeText, { color: colors.accent }]}>
                          ⟲ CATCH-UP
                        </Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>

                <ScrollView
                  ref={timelineScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator
                  contentOffset={{ x: Math.max(0, nowOffsetPx - 140), y: 0 }}
                  onLayout={() => {
                    timelineScrollRef.current?.scrollTo({
                      x: Math.max(0, nowOffsetPx - 140),
                      animated: false,
                    });
                  }}
                >
                  <View style={{ width: GRID_WIDTH }}>
                    <View style={[styles.rulerRow, isAndroidTv && styles.tvRulerHeight, { borderColor: colors.line }]}>
                      {timeSlots.map((slot) => (
                        <View
                          key={slot}
                          style={[styles.rulerSlot, isAndroidTv && styles.tvRulerHeight, { borderColor: colors.line }]}
                        >
                          <Text style={[styles.rulerText, isAndroidTv && styles.tvMetaText, { color: colors.muted }]}>
                            {formatClock(slot)}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {rows.map(({ channel, programmes }) => (
                      <View
                        key={channel.id}
                        style={[
                          styles.programTrackRow,
                          isAndroidTv && styles.tvRowHeight,
                          { borderColor: colors.line },
                        ]}
                      >
                        {programmes.map(({ programme, marginLeft, width, status, catchupUrl, isReminded }) => {
                          const actionHint =
                            status === "past"
                              ? catchupUrl
                                ? "Play catch-up recording."
                                : "Programme ended and catch-up is unavailable."
                              : status === "live"
                                ? "Watch live now."
                                : isReminded
                                  ? "Cancel reminder."
                                  : "Set reminder before broadcast.";
                          return (
                            <Pressable
                              key={programme.id}
                              accessibilityRole="button"
                              accessibilityLabel={`${programme.title} on ${channel.name}, ${formatClock(programme.start)} to ${formatClock(programme.stop)}.`}
                              accessibilityHint={actionHint}
                              accessibilityState={{
                                selected: status === "live" || isReminded,
                              }}
                              onPress={() => {
                                if (status === "live") {
                                  onTuneLive(channel.id);
                                  onClose();
                                } else if (status === "past" && catchupUrl) {
                                  onPlayCatchup(channel, programme, catchupUrl);
                                  onClose();
                                } else if (status === "past") {
                                  setStatusNote(`Catch-up replay is not available for "${programme.title}".`);
                                } else if (status === "future") {
                                  onToggleReminder(programme, channel);
                                  setStatusNote(
                                    isReminded
                                      ? `Canceled reminder for "${programme.title}".`
                                      : `Reminder set for "${programme.title}".`,
                                  );
                                }
                              }}
                              style={[
                                styles.programBlock,
                                {
                                  marginLeft,
                                  width,
                                  borderColor:
                                    status === "live"
                                      ? colors.accentBorder
                                      : colors.line,
                                  backgroundColor:
                                    status === "live"
                                      ? colors.accentDark
                                      : colors.panelRaised,
                                  opacity: status === "past" && !catchupUrl ? 0.58 : 1,
                                },
                              ]}
                            >
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.programTitle,
                                  isAndroidTv && styles.tvTitleText,
                                  { color: status === "live" ? colors.accent : colors.ink },
                                ]}
                              >
                                {programme.title}
                              </Text>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.programMeta,
                                  isAndroidTv && styles.tvMetaText,
                                  { color: colors.muted },
                                ]}
                              >
                                {formatClock(programme.start)}{" "}
                                {status === "live"
                                  ? "· LIVE"
                                  : catchupUrl
                                    ? "· ⟲ Catch-up"
                                    : isReminded
                                      ? "· ✓ Reminded"
                                      : ""}
                              </Text>
                            </Pressable>
                          );
                        })}
                        <View
                          pointerEvents="none"
                          style={[
                            styles.nowLine,
                            { left: nowOffsetPx, backgroundColor: colors.accent },
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </ScrollView>
          )}
          {hasMoreRows ? (
            <View style={styles.footerMoreRow}>
              <Text style={[styles.legendText, isAndroidTv && styles.tvMetaText, { color: colors.muted }]}>
                Showing {rows.length} channels with schedule data
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Load 45 more EPG channels"
                onPress={() => setRowLimit((current) => current + DEFAULT_ROW_LIMIT)}
                style={[
                  styles.nowButton,
                  isAndroidTv && styles.tvNowButton,
                  { backgroundColor: colors.panelRaised, borderColor: colors.line },
                ]}
              >
                <Text style={[styles.nowButtonText, isAndroidTv && styles.tvMetaText, { color: colors.ink }]}>
                  LOAD +{DEFAULT_ROW_LIMIT} MORE
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 14,
  },
  card: {
    width: "100%",
    maxWidth: 1120,
    maxHeight: "88%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eyebrow: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  nowButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  nowButtonText: {
    fontSize: 11,
    fontWeight: "800",
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    fontSize: 20,
    fontWeight: "600",
  },
  emptyText: {
    paddingVertical: 28,
    textAlign: "center",
    fontSize: 13,
  },
  verticalScroll: {
    maxHeight: 520,
  },
  gridFrame: {
    flexDirection: "row",
  },
  channelCol: {
    width: 128,
  },
  cornerCell: {
    height: 34,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderRightWidth: 1,
  },
  channelNameCell: {
    height: 58,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderRightWidth: 1,
  },
  channelName: {
    fontSize: 12,
    fontWeight: "700",
  },
  catchupBadge: {
    fontSize: 9,
    fontWeight: "800",
    marginTop: 2,
  },
  rulerRow: {
    height: 34,
    flexDirection: "row",
    borderBottomWidth: 1,
  },
  rulerSlot: {
    width: 30 * PX_PER_MINUTE,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRightWidth: 1,
  },
  rulerText: {
    fontSize: 10,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  programTrackRow: {
    height: 58,
    borderBottomWidth: 1,
    position: "relative",
    flexDirection: "row",
    alignItems: "stretch",
  },
  programBlock: {
    marginVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  footerMoreRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  programTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  programMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  nowLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
  },
  legendRow: {
    marginBottom: 10,
  },
  legendText: {
    fontSize: 11,
  },
  tvNowButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tvCloseButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  tvChannelCol: {
    width: 168,
  },
  tvRulerHeight: {
    height: 42,
  },
  tvRowHeight: {
    height: 72,
  },
  tvTitleText: {
    fontSize: 14,
  },
  tvMetaText: {
    fontSize: 12,
  },
  tvBadgeText: {
    fontSize: 10,
  },
});
