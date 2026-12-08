import { StyleSheet } from "react-native";

import type { Programme } from "../../../utils/iptv/guide";
import type { Channel } from "../../../utils/iptv/playlist";

export const PX_PER_MINUTE = 3;
export const PAST_HOURS = 4;
export const FUTURE_HOURS = 6;
export const TOTAL_MINUTES = (PAST_HOURS + FUTURE_HOURS) * 60;
export const GRID_WIDTH = TOTAL_MINUTES * PX_PER_MINUTE;
export const DEFAULT_ROW_LIMIT = 45;

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export type TimelineEpgColors = {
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

export type TimelineProgrammeCell = {
  programme: Programme;
  marginLeft: number;
  width: number;
  status: "past" | "live" | "future";
  catchupUrl: string | null;
  isReminded: boolean;
};

export type TimelineEpgRow = {
  channel: Channel;
  programmes: TimelineProgrammeCell[];
};

export const timelineEpgStyles = StyleSheet.create({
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
