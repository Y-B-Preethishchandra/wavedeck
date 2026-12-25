import type { DRMOptions, VideoSource } from "expo-video";

import {
  type LoadedGuide,
  type LoadedSource,
  SOURCE_FETCH_TIMEOUT_MS,
} from "../../constants/iptv";
import { decompressGzipToText, isGzipBytes } from "../gzip";
import { decodeUtf8Bytes } from "../platformCompat";
import { type GuideSource, parseXmltv } from "./guide";
import {
  type Channel,
  type PlaylistSource,
  type SourceCustomHeaders,
  resolveDrmType,
} from "./playlist";
import { parseM3uParallel } from "./playlistProcessing";
import { fetchStalkerPlaylistSource } from "./stalker";
import { fetchXtreamPlaylistSource } from "./xtream";

export function isNativePlayerUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://");
}

export function resolveChannelHeaders(
  channel: Channel,
  sourceHeaders?: SourceCustomHeaders,
  defaultUserAgent?: string,
): {
  headers: Record<string, string>;
  referrer?: string;
  userAgent?: string;
} {
  const options = channel.playbackOptions;
  const headers: Record<string, string> = {
    ...(sourceHeaders?.headers ?? {}),
    ...(options?.headers ?? {}),
  };
  const referrer = options?.referrer || sourceHeaders?.referrer;
  const userAgent =
    options?.userAgent || sourceHeaders?.userAgent || defaultUserAgent;
  if (referrer) headers.Referer = referrer;
  if (userAgent) headers["User-Agent"] = userAgent;
  return { headers, referrer, userAgent };
}

export function buildVideoSource(
  channel: Channel,
  url: string,
  sourceHeaders?: SourceCustomHeaders,
  defaultUserAgent?: string,
): VideoSource {
  const options = channel.playbackOptions;
  const { headers } = resolveChannelHeaders(
    channel,
    sourceHeaders,
    defaultUserAgent,
  );

  let drm: DRMOptions | undefined;
  const licenseServer = options?.drm?.licenseUri;
  if (licenseServer) {
    const type = resolveDrmType(options.drm?.method);
    if (type) drm = { type, licenseServer, headers };
  }

  return {
    uri: url,
    headers,
    ...(drm ? { drm } : {}),
  };
}

export async function fetchText(url: string, name: string): Promise<string> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, SOURCE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Server returned ${response.status} for "${name}".`);
    }
    const contentType = response.headers?.get?.("content-type")?.toLocaleLowerCase() ?? "";
    if (url.toLocaleLowerCase().includes(".gz") || contentType.includes("gzip")) {
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      return isGzipBytes(bytes)
        ? decompressGzipToText(bytes)
        : decodeUtf8Bytes(bytes);
    }
    return await response.text();
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === "AbortError")) {
      throw new Error(`Loading "${name}" timed out. Try again later.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadPlaylist(
  source: PlaylistSource,
  refresh = false,
): Promise<LoadedSource> {
  if (source.xtream) {
    if (!refresh && source.cachedContents) {
      try {
        const cached = JSON.parse(source.cachedContents) as {
          xtreamCachedChannels?: Channel[];
        };
        if (Array.isArray(cached.xtreamCachedChannels) && cached.xtreamCachedChannels.length > 0) {
          return {
            source,
            channels: cached.xtreamCachedChannels,
            invalidStreams: 0,
          };
        }
      } catch {
        // Fall through to live Xtream API refresh if cache JSON is invalid.
      }
    }
    const parsed = await fetchXtreamPlaylistSource(source, SOURCE_FETCH_TIMEOUT_MS);
    return {
      source: {
        ...source,
        contents: undefined,
        cachedContents: JSON.stringify({ xtreamCachedChannels: parsed.channels }),
        cachedAt: Date.now(),
        ...(parsed.xtreamAccountInfo ? { xtreamAccountInfo: parsed.xtreamAccountInfo } : {}),
      },
      channels: parsed.channels,
      invalidStreams: parsed.invalidStreams,
    };
  }

  if (source.stalker) {
    if (!refresh && source.cachedContents) {
      try {
        const cached = JSON.parse(source.cachedContents) as {
          stalkerCachedChannels?: Channel[];
        };
        if (Array.isArray(cached.stalkerCachedChannels) && cached.stalkerCachedChannels.length > 0) {
          return {
            source,
            channels: cached.stalkerCachedChannels,
            invalidStreams: 0,
          };
        }
      } catch {
        // Fall through to live Stalker portal refresh if cache JSON is invalid.
      }
    }
    const parsed = await fetchStalkerPlaylistSource(source, SOURCE_FETCH_TIMEOUT_MS);
    return {
      source: {
        ...source,
        contents: undefined,
        cachedContents: JSON.stringify({ stalkerCachedChannels: parsed.channels }),
        cachedAt: Date.now(),
      },
      ...parsed,
    };
  }

  if (refresh && source.url) {
    const contents = await fetchText(source.url, source.name);
    const parsed = await parseM3uParallel(contents, source.id, source.url);
    return {
      source: {
        ...source,
        contents: undefined,
        cachedContents: contents,
        cachedAt: Date.now(),
      },
      ...parsed,
    };
  }

  if (!refresh && source.cachedContents !== undefined) {
    const parsed = await parseM3uParallel(
      source.cachedContents,
      source.id,
      source.url,
    );
    return { source, ...parsed };
  }

  if (source.contents !== undefined) {
    const parsed = await parseM3uParallel(
      source.contents,
      source.id,
      source.url,
    );
    return {
      source,
      ...parsed,
    };
  }

  if (!source.url) {
    throw new Error(`"${source.name}" has no playlist URL or saved content.`);
  }

  const contents = await fetchText(source.url, source.name);
  const parsed = await parseM3uParallel(contents, source.id, source.url);
  return {
    source: { ...source, cachedContents: contents, cachedAt: Date.now() },
    ...parsed,
  };
}

export async function loadGuide(
  source: GuideSource,
  refresh = false,
): Promise<LoadedGuide> {
  if (refresh && source.url) {
    const contents = await fetchText(source.url, source.name);
    return {
      source: {
        ...source,
        contents: undefined,
        cachedContents: contents,
        cachedAt: Date.now(),
      },
      ...parseXmltv(contents, source.id),
    };
  }

  if (!refresh && source.cachedContents !== undefined) {
    return {
      source,
      ...parseXmltv(source.cachedContents, source.id),
    };
  }
  if (source.contents !== undefined) {
    return { source, ...parseXmltv(source.contents, source.id) };
  }

  if (!source.url) {
    throw new Error(`"${source.name}" has no guide URL or saved content.`);
  }

  const contents = await fetchText(source.url, source.name);
  return {
    source: { ...source, cachedContents: contents, cachedAt: Date.now() },
    ...parseXmltv(contents, source.id),
  };
}

export function createIptvId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const wholeSeconds = Math.floor(seconds);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const remainder = wholeSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${
      String(remainder).padStart(2, "0")
    }`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}
