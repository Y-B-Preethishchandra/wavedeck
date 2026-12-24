import type { ChannelMetadataField } from "../utils/iptv/channelFilters";
import type { GuideChannel, GuideSource, Programme } from "../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../utils/iptv/playlist";

export type IPTVColors = {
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
  danger: string;
  dangerBg: string;
};

export const REQUEST_TIMEOUT_MS = 15_000;
export const SOURCE_FETCH_TIMEOUT_MS = 30_000;
export const MAX_RETRIES_PER_STREAM = 3;
export const RETRY_BASE_DELAY_MS = 1_500;
export const QUALITY_LIMITS = [
  null,
  { width: 1280, height: 720 },
  { width: 854, height: 480 },
  { width: 640, height: 360 },
];

export type LoadedSource = {
  source: PlaylistSource;
  channels: Channel[];
  invalidStreams?: number;
};

export type LoadedGuide = {
  source: GuideSource;
  channels: GuideChannel[];
  programmes: Programme[];
};

export type ChannelFilterPicker = ChannelMetadataField | "playlist";

export type PlayerMenuKind = "speed" | "subtitles" | "audio" | "fit" | "vlc" | "dvr" | null;

export type StreamHealthStatus = "ok" | "fallback-ok" | "dead" | "vlc";

export type IptvMiniPlayerState = {
  channelName: string;
  group?: string;
  programmeTitle?: string;
  isPlaying: boolean;
  mediaType?: string;
  keepPlayingAcrossTabs: boolean;
};

export type IptvMiniControlHandle = {
  togglePlayPause: () => void;
  pausePlayback: () => void;
  stopPlayback: () => void;
  toggleKeepAcrossTabs: () => void;
};
