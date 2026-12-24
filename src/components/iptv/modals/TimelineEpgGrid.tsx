import { useEffect, useRef, type ComponentRef, type RefObject } from "react";
import { ScrollView, Text, View } from "react-native";

import type { Programme } from "../../../utils/iptv/guide";
import type { Channel } from "../../../utils/iptv/playlist";
import Pressable from "../../common/TVFocusablePressable";
import {
  formatClock,
  GRID_WIDTH,
  type TimelineEpgColors,
  type TimelineEpgRow,
  timelineEpgStyles as styles,
} from "./timelineEpgStyles";

export function TimelineEpgGrid({
  rows,
  timeSlots,
  nowOffsetPx,
  isAndroidTv,
  colors,
  timelineScrollRef,
  onTuneLive,
  onPlayCatchup,
  onToggleReminder,
  onScheduleDvr,
  onStatusNote,
  onClose,
}: {
  rows: TimelineEpgRow[];
  timeSlots: number[];
  nowOffsetPx: number;
  isAndroidTv: boolean;
  colors: TimelineEpgColors;
  timelineScrollRef: RefObject<ComponentRef<typeof ScrollView> | null>;
  onTuneLive: (channelId: string) => void;
  onPlayCatchup: (channel: Channel, programme: Programme, catchupUrl: string) => void;
  onToggleReminder: (programme: Programme, channel: Channel) => void;
  onScheduleDvr?: (channel: Channel, programme: Programme) => void;
  onStatusNote: (note: string) => void;
  onClose: () => void;
}) {
  const didInitialScrollRef = useRef(false);
  useEffect(() => {
    if (rows.length === 0) {
      didInitialScrollRef.current = false;
    }
  }, [rows.length]);

  return (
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
            if (didInitialScrollRef.current) return;
            didInitialScrollRef.current = true;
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
                          onStatusNote(`Catch-up replay is not available for "${programme.title}".`);
                        } else if (status === "future") {
                          onToggleReminder(programme, channel);
                          onStatusNote(
                            isReminded
                              ? `Canceled reminder for "${programme.title}".`
                              : `Reminder set for "${programme.title}".`,
                          );
                        }
                      }}
                      onLongPress={() => {
                        if (status === "future" && onScheduleDvr) {
                          onScheduleDvr(channel, programme);
                          onStatusNote(`Scheduled DVR recording for "${programme.title}".`);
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
  );
}
