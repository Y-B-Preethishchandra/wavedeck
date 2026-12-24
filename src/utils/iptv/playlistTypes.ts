export type XtreamCredentials = {
  serverUrl: string;
  username: string;
  password: string;
};

export type StalkerCredentials = {
  portalUrl: string;
  macAddress: string;
};

export type XtreamAccountInfo = {
  status?: string;
  expiresAt?: number;
  isTrial?: boolean;
  activeConnections?: number;
  maxConnections?: number;
  createdAt?: number;
  serverTimezone?: string;
  allowedOutputFormats?: string[];
};

export type SourceCustomHeaders = {
  userAgent?: string;
  referrer?: string;
  headers?: Record<string, string>;
};

export type ChannelMediaType = "live" | "vod" | "series";

export type ChannelCatchup = {
  mode?: string;
  sourceTemplate?: string;
  days?: number;
};

export type PlaylistSource = {
  id: string;
  name: string;
  url?: string;
  contents?: string;
  cachedContents?: string;
  cachedAt?: number;
  xtream?: XtreamCredentials;
  stalker?: StalkerCredentials;
  customHeaders?: SourceCustomHeaders;
  xtreamAccountInfo?: XtreamAccountInfo;
};

export type Channel = {
  id: string;
  sourceId: string;
  name: string;
  url: string;
  logo?: string;
  group?: string;
  tvgId?: string;
  country?: string;
  language?: string;
  mediaType?: ChannelMediaType;
  streamId?: string;
  seriesId?: string;
  channelNumber?: number;
  stalkerCmd?: string;
  stalkerType?: "itv" | "vod" | "series";
  catchup?: ChannelCatchup;
  fallbackUrls?: string[];
  streamError?: string;
  playbackOptions?: {
    headers?: Record<string, string>;
    referrer?: string;
    userAgent?: string;
    inputstreamAddon?: string;
    drm?: {
      method?: string;
      keyUri?: string;
      licenseUri?: string;
    };
  };
};

export const MAX_PLAYLIST_CHARS = 3_000_000;

export type SupportedDrmType =
  | "fairplay"
  | "widevine"
  | "playready"
  | "clearkey";

export function resolveDrmType(
  method?: string,
): SupportedDrmType | undefined {
  const normalized = method?.toUpperCase() ?? "";
  if (normalized.includes("FAIRPLAY")) return "fairplay";
  if (normalized.includes("WIDEVINE")) return "widevine";
  if (normalized.includes("PLAYREADY")) return "playready";
  if (normalized.includes("CLEARKEY")) return "clearkey";
  return undefined;
}

export function getUnsupportedPlaybackOptionError(
  channel: Pick<Channel, "playbackOptions">,
  target: "native" | "vlc" | "web",
): string | null {
  const drm = channel.playbackOptions?.drm;
  const hasDrm = Boolean(drm?.licenseUri || drm?.method || drm?.keyUri);
  if (!hasDrm) return null;

  if (target === "vlc") {
    return "VLC fallback does not support DRM-protected streams.";
  }
  if (target === "web") {
    return "DRM-protected streams from playlist directives are not supported in the web player.";
  }
  if (drm?.licenseUri && !resolveDrmType(drm.method)) {
    return `This stream requires an unsupported DRM scheme (${drm.method ?? "unknown"}).`;
  }
  return null;
}

export function classifyWebPlaybackError(
  url: string,
  {
    pageProtocol,
    playerErrorMessage,
  }: {
    pageProtocol?: string;
    playerErrorMessage?: string;
  } = {},
): string {
  const normalizedUrl = url.trim().toLowerCase();
  if (normalizedUrl.startsWith("srt:") || normalizedUrl.startsWith("rtmp:")) {
    return "SRT and RTMP streams require native VLC and cannot play in a web browser.";
  }
  if (
    pageProtocol?.toLowerCase() === "https:" &&
    normalizedUrl.startsWith("http://")
  ) {
    return "Blocked by browser mixed-content security: an HTTP stream cannot load on an HTTPS page. Use an HTTPS URL or open the native app.";
  }
  const detail = playerErrorMessage?.trim().toLowerCase() ?? "";
  if (
    /codec|format|source|not supported|demux|decode|media_err_src_not_supported/.test(
      detail,
    )
  ) {
    return "This stream uses a codec or format not supported by the browser. Open the native app for VLC playback.";
  }
  if (/cors|access-control|network|fetch|timeout|timed out|403|401|blocked/.test(detail)) {
    return "Could not load stream in the browser due to CORS, network timeout, or access restrictions. Try another source or open the native app.";
  }
  if (normalizedUrl.startsWith("http://") || normalizedUrl.startsWith("https://")) {
    return "This stream could not play in the browser (possible CORS restriction, unsupported codec, or network failure). Try the native app for VLC playback.";
  }
  return "This stream protocol is not supported by the web player.";
}

export type ParsedM3u = {
  channels: Channel[];
  invalidStreams: number;
};

export type ParsedM3uEntry = Omit<
  Channel,
  "id" | "sourceId" | "url" | "fallbackUrls"
> & { rawUrl: string };

