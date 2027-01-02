import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Modal, ScrollView, Text, View } from "react-native";

import type { ProgrammeReminder } from "../../../services/storage/iptvStorage";
import type { GuideChannel, Programme } from "../../../utils/iptv/guide";
import { findGuideChannelMatches } from "../../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../../utils/iptv/playlist";
import { buildCatchupUrl } from "../../../utils/iptv/xtream";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";
import { TimelineEpgGrid } from "./TimelineEpgGrid";
import {
  DEFAULT_ROW_LIMIT,
  GRID_WIDTH,
  PAST_HOURS,
  PX_PER_MINUTE,
  type TimelineEpgColors,
  type TimelineEpgRow,
  type TimelineProgrammeCell,
  timelineEpgStyles as styles,
  TOTAL_MINUTES,
} from "./timelineEpgStyles";

export function TimelineEpgModal({
  visible,
  onClose,
  channels,
  sources,
  loadedGuides,
  reminders,
  channelEpgOverrides,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  colors,
  onTuneLive,
  onPlayCatchup,
  onToggleReminder,
  onScheduleDvr,
}: {
  visible: boolean;
  onClose: () => void;
  channels: readonly Channel[];
  sources: readonly PlaylistSource[];
  loadedGuides: { channels: GuideChannel[]; programmes: Programme[] }[];
  reminders: readonly ProgrammeReminder[];
  channelEpgOverrides?: Readonly<Record<string, string>>;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  colors: TimelineEpgColors;
  onTuneLive: (channelId: string) => void;
  onPlayCatchup: (channel: Channel, programme: Programme, catchupUrl: string) => void;
  onToggleReminder: (programme: Programme, channel: Channel) => void;
  onScheduleDvr?: (channel: Channel, programme: Programme) => void;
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

    const results: TimelineEpgRow[] = [];
    let truncated = false;

    for (const channel of channels) {
      if (channel.streamError) continue;
      const resolution = findGuideChannelMatches(
        channel,
        allGuideChannels,
        channelEpgOverrides,
      );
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
      const channelProgrammes: TimelineProgrammeCell[] = [];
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
  }, [anchorNow, channelEpgOverrides, channels, loadedGuides, reminders, rowLimit, sources, visible, windowEndMs, windowStartMs]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <GlassSheetFrame
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close TV EPG timeline grid"
        backdropStyle={styles.backdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={handleClose}
        sheetStyle={[styles.card, { borderColor: colors.line }]}
        visible={visible}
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
            <TimelineEpgGrid
              rows={rows}
              timeSlots={timeSlots}
              nowOffsetPx={nowOffsetPx}
              isAndroidTv={isAndroidTv}
              colors={colors}
              timelineScrollRef={timelineScrollRef}
              onTuneLive={onTuneLive}
              onPlayCatchup={onPlayCatchup}
              onToggleReminder={(prog, ch) => {
                onToggleReminder(prog, ch);
                if (onScheduleDvr) {
                  setStatusNote(`Reminder toggled for "${prog.title}". Long-press to schedule DVR.`);
                }
              }}
              onScheduleDvr={onScheduleDvr}
              onStatusNote={setStatusNote}
              onClose={onClose}
            />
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
      </GlassSheetFrame>
    </Modal>
  );
}
