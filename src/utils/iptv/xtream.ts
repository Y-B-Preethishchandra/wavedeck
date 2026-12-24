import {
  type Channel,
  type ParsedM3u,
  type PlaylistSource,
  type XtreamAccountInfo,
  type XtreamCredentials,
  finalizeM3uChannels,
  validateHttpUrl,
} from "./playlist";

export type XtreamCategory = {
  category_id: string | number;
  category_name: string;
};

export type XtreamLiveStream = {
  stream_id: string | number;
  name?: string;
  stream_icon?: string;
  epg_channel_id?: string;
  category_id?: string | number;
  tv_archive?: number | string;
  tv_archive_duration?: number | string;
};

export type XtreamVodStream = {
  stream_id: string | number;
  name?: string;
  stream_icon?: string;
  category_id?: string | number;
  container_extension?: string;
};

export type XtreamSeriesItem = {
  series_id: string | number;
  name?: string;
  cover?: string;
  category_id?: string | number;
};

export function normalizeXtreamServerUrl(serverUrl: string): string {
  const validated = validateHttpUrl(serverUrl);
  return validated.replace(/\/+$/, "");
}

export function buildXtreamApiUrl(
  creds: XtreamCredentials,
  action?: string,
  extraParams: Record<string, string> = {},
): string {
  const base = normalizeXtreamServerUrl(creds.serverUrl);
  const url = new URL(`${base}/player_api.php`);
  url.searchParams.set("username", creds.username.trim());
  url.searchParams.set("password", creds.password);
  if (action) url.searchParams.set("action", action);
  for (const [key, value] of Object.entries(extraParams)) {
    url.searchParams.set(key, value);
  }
  return url.href;
}

export function buildXtreamXmltvUrl(creds: XtreamCredentials): string {
  const base = normalizeXtreamServerUrl(creds.serverUrl);
  const url = new URL(`${base}/xmltv.php`);
  url.searchParams.set("username", creds.username.trim());
  url.searchParams.set("password", creds.password);
  return url.href;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Resolves a catch-up playback URL from `#EXTINF` catchup attributes or Xtream timeshift.
 */
export function buildCatchupUrl(
  channel: Channel,
  startMs: number,
  stopMs: number,
  xtreamCreds?: XtreamCredentials,
): string | null {
  if (!channel.catchup) {
    return null;
  }
  const safeStopMs = stopMs > startMs ? stopMs : startMs + 3_600_000;
  const startSec = Math.floor(startMs / 1000);
  const stopSec = Math.floor(safeStopMs / 1000);
  const durationSec = Math.max(60, stopSec - startSec);
  const durationMin = Math.max(1, Math.round(durationSec / 60));
  const nowSec = Math.floor(Date.now() / 1000);
  const utcDate = new Date(startMs);
  const endDate = new Date(safeStopMs);

  const tokens: Record<string, string> = {
    "{utc}": String(startSec),
    "${start}": String(startSec),
    "{start}": String(startSec),
    "{utcend}": String(stopSec),
    "${end}": String(stopSec),
    "{end}": String(stopSec),
    "{lutc}": String(nowSec),
    "{duration}": String(durationSec),
    "${duration}": String(durationSec),
    "{timestamp}": String(startSec),
    "{Y}": String(utcDate.getUTCFullYear()),
    "{m}": pad2(utcDate.getUTCMonth() + 1),
    "{d}": pad2(utcDate.getUTCDate()),
    "{H}": pad2(utcDate.getUTCHours()),
    "{M}": pad2(utcDate.getUTCMinutes()),
    "{S}": pad2(utcDate.getUTCSeconds()),
    "{eY}": String(endDate.getUTCFullYear()),
    "{em}": pad2(endDate.getUTCMonth() + 1),
    "{ed}": pad2(endDate.getUTCDate()),
    "{eH}": pad2(endDate.getUTCHours()),
    "{eM}": pad2(endDate.getUTCMinutes()),
    "{eS}": pad2(endDate.getUTCSeconds()),
  };

  if (channel.catchup?.sourceTemplate) {
    let resolved = channel.catchup.sourceTemplate;
    for (const [token, value] of Object.entries(tokens)) {
      resolved = resolved.split(token).join(value);
    }
    if (/^https?:\/\//i.test(resolved)) return resolved;
    try {
      return new URL(resolved, channel.url).href;
    } catch {
      return null;
    }
  }

  if (xtreamCreds && channel.streamId && channel.mediaType === "live") {
    const base = normalizeXtreamServerUrl(xtreamCreds.serverUrl);
    const stamp = `${tokens["{Y}"]}-${tokens["{m}"]}-${tokens["{d}"]}:${tokens["{H}"]}-${tokens["{M}"]}`;
    return `${base}/timeshift/${encodeURIComponent(xtreamCreds.username)}/${encodeURIComponent(xtreamCreds.password)}/${durationMin}/${stamp}/${channel.streamId}.m3u8`;
  }

  if (channel.catchup?.mode === "append") {
    const sep = channel.url.includes("?") ? "&" : "?";
    return `${channel.url}${sep}utc=${startSec}&lutc=${nowSec}`;
  }

  if (channel.catchup?.mode === "shift" || channel.catchup?.mode === "default" || channel.catchup?.mode === "xc") {
    const sep = channel.url.includes("?") ? "&" : "?";
    return `${channel.url}${sep}utc=${startSec}&utcend=${stopSec}&duration=${durationSec}`;
  }

  return null;
}

export function buildXtreamChannels(
  sourceId: string,
  creds: XtreamCredentials,
  {
    liveCategories = [],
    liveStreams = [],
    vodCategories = [],
    vodStreams = [],
    seriesCategories = [],
    seriesList = [],
  }: {
    liveCategories?: XtreamCategory[];
    liveStreams?: XtreamLiveStream[];
    vodCategories?: XtreamCategory[];
    vodStreams?: XtreamVodStream[];
    seriesCategories?: XtreamCategory[];
    seriesList?: XtreamSeriesItem[];
  },
): ParsedM3u {
  const base = normalizeXtreamServerUrl(creds.serverUrl);
  const user = encodeURIComponent(creds.username.trim());
  const pass = encodeURIComponent(creds.password);
  const catMap = (cats: XtreamCategory[]) =>
    new Map(cats.map((c) => [String(c.category_id), c.category_name?.trim() || ""]));
  const liveCatMap = catMap(liveCategories);
  const vodCatMap = catMap(vodCategories);
  const seriesCatMap = catMap(seriesCategories);

  const channels: Omit<Channel, "id" | "sourceId" | "fallbackUrls">[] = [];

  for (const stream of liveStreams) {
    const streamId = stream.stream_id == null ? "" : String(stream.stream_id).trim();
    if (!streamId) continue;
    const categoryName = liveCatMap.get(String(stream.category_id ?? ""));
    const archiveDays = Number(stream.tv_archive_duration ?? 0);
    const hasArchive = Number(stream.tv_archive ?? 0) === 1 || archiveDays > 0;
    channels.push({
      name: stream.name?.trim() || `Live ${streamId}`,
      url: `${base}/live/${user}/${pass}/${streamId}.m3u8`,
      logo: stream.stream_icon?.trim() || undefined,
      group: categoryName || "Live TV",
      tvgId: stream.epg_channel_id?.trim() || undefined,
      mediaType: "live",
      streamId,
      ...(hasArchive
        ? {
          catchup: {
            mode: "xc",
            days: Number.isFinite(archiveDays) && archiveDays > 0 ? archiveDays : 3,
          },
        }
        : {}),
    });
  }

  for (const vod of vodStreams) {
    const streamId = vod.stream_id == null ? "" : String(vod.stream_id).trim();
    if (!streamId) continue;
    const ext = (vod.container_extension || "mp4").replace(/^\./, "");
    const categoryName = vodCatMap.get(String(vod.category_id ?? ""));
    channels.push({
      name: vod.name?.trim() || `Movie ${streamId}`,
      url: `${base}/movie/${user}/${pass}/${streamId}.${ext}`,
      logo: vod.stream_icon?.trim() || undefined,
      group: categoryName ? `VOD · ${categoryName}` : "Movies (VOD)",
      mediaType: "vod",
      streamId,
    });
  }

  for (const series of seriesList) {
    const seriesId = series.series_id == null ? "" : String(series.series_id).trim();
    if (!seriesId) continue;
    const categoryName = seriesCatMap.get(String(series.category_id ?? ""));
    channels.push({
      name: series.name?.trim() || `Series ${seriesId}`,
      url: `${base}/series/${user}/${pass}/${seriesId}.m3u8`,
      logo: series.cover?.trim() || undefined,
      group: categoryName ? `Series · ${categoryName}` : "Series",
      mediaType: "series",
      seriesId,
    });
  }

  if (channels.length === 0) {
    throw new Error("Xtream account returned no Live, VOD, or Series items.");
  }

  return finalizeM3uChannels(channels, sourceId, 0);
}

async function fetchJsonWithTimeout<T>(url: string, label: string, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${label} failed with HTTP ${response.status}.`);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === "AbortError")) {
      throw new Error(`Loading "${label}" timed out.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function parseEpochSeconds(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return num > 10_000_000_000 ? num : num * 1000;
}

export function extractXtreamAccountInfo(payload: {
  user_info?: {
    status?: string;
    exp_date?: string | number | null;
    is_trial?: string | number;
    active_cons?: string | number;
    max_connections?: string | number;
    created_at?: string | number;
    allowed_output_formats?: string[];
  };
  server_info?: {
    timezone?: string;
  };
}): XtreamAccountInfo | undefined {
  const userInfo = payload.user_info;
  if (!userInfo) return undefined;
  const activeCons = Number(userInfo.active_cons);
  const maxCons = Number(userInfo.max_connections);
  return {
    ...(userInfo.status ? { status: String(userInfo.status) } : {}),
    ...(parseEpochSeconds(userInfo.exp_date) !== undefined
      ? { expiresAt: parseEpochSeconds(userInfo.exp_date) }
      : {}),
    ...(userInfo.is_trial !== undefined ? { isTrial: String(userInfo.is_trial) === "1" } : {}),
    ...(Number.isFinite(activeCons) ? { activeConnections: activeCons } : {}),
    ...(Number.isFinite(maxCons) ? { maxConnections: maxCons } : {}),
    ...(parseEpochSeconds(userInfo.created_at) !== undefined
      ? { createdAt: parseEpochSeconds(userInfo.created_at) }
      : {}),
    ...(payload.server_info?.timezone ? { serverTimezone: String(payload.server_info.timezone) } : {}),
    ...(Array.isArray(userInfo.allowed_output_formats)
      ? { allowedOutputFormats: userInfo.allowed_output_formats.map(String) }
      : {}),
  };
}

export async function fetchXtreamAccountInfo(
  creds: XtreamCredentials,
  timeoutMs = 15_000,
): Promise<XtreamAccountInfo | undefined> {
  const auth = await fetchJsonWithTimeout<{
    user_info?: {
      auth?: number;
      status?: string;
      exp_date?: string | number | null;
      is_trial?: string | number;
      active_cons?: string | number;
      max_connections?: string | number;
      created_at?: string | number;
      allowed_output_formats?: string[];
    };
    server_info?: { timezone?: string };
  }>(buildXtreamApiUrl(creds), "Xtream account", timeoutMs);
  if (auth.user_info?.auth === 0) {
    throw new Error("Xtream Codes login failed. Check username or password.");
  }
  return extractXtreamAccountInfo(auth);
}

export async function fetchXtreamPlaylistSource(
  source: PlaylistSource,
  timeoutMs = 15_000,
): Promise<ParsedM3u & { xtreamAccountInfo?: XtreamAccountInfo }> {
  if (!source.xtream) {
    throw new Error("Missing Xtream Codes credentials.");
  }
  const creds = source.xtream;
  const auth = await fetchJsonWithTimeout<{
    user_info?: {
      auth?: number;
      status?: string;
      exp_date?: string | number | null;
      is_trial?: string | number;
      active_cons?: string | number;
      max_connections?: string | number;
      created_at?: string | number;
      allowed_output_formats?: string[];
    };
    server_info?: { timezone?: string };
  }>(
    buildXtreamApiUrl(creds),
    source.name,
    timeoutMs,
  );
  if (auth.user_info?.auth === 0) {
    throw new Error("Xtream Codes login failed. Check username or password.");
  }
  const xtreamAccountInfo = extractXtreamAccountInfo(auth);

  const results = await Promise.allSettled([
    fetchJsonWithTimeout<XtreamCategory[]>(
      buildXtreamApiUrl(creds, "get_live_categories"),
      `${source.name} live categories`,
      timeoutMs,
    ),
    fetchJsonWithTimeout<XtreamLiveStream[]>(
      buildXtreamApiUrl(creds, "get_live_streams"),
      `${source.name} live streams`,
      timeoutMs,
    ),
    fetchJsonWithTimeout<XtreamCategory[]>(
      buildXtreamApiUrl(creds, "get_vod_categories"),
      `${source.name} VOD categories`,
      timeoutMs,
    ),
    fetchJsonWithTimeout<XtreamVodStream[]>(
      buildXtreamApiUrl(creds, "get_vod_streams"),
      `${source.name} VOD streams`,
      timeoutMs,
    ),
    fetchJsonWithTimeout<XtreamCategory[]>(
      buildXtreamApiUrl(creds, "get_series_categories"),
      `${source.name} series categories`,
      timeoutMs,
    ),
    fetchJsonWithTimeout<XtreamSeriesItem[]>(
      buildXtreamApiUrl(creds, "get_series"),
      `${source.name} series`,
      timeoutMs,
    ),
  ]);

  const readSettledArray = <T,>(result: PromiseSettledResult<T[]>): T[] =>
    result.status === "fulfilled" && Array.isArray(result.value) ? result.value : [];

  const liveStreamsResult = results[1];
  const vodStreamsResult = results[3];
  const seriesResult = results[5];
  const streamFailures = [liveStreamsResult, vodStreamsResult, seriesResult].filter(
    (item): item is PromiseRejectedResult => item.status === "rejected",
  );
  if (streamFailures.length === 3) {
    throw streamFailures[0].reason instanceof Error
      ? streamFailures[0].reason
      : new Error(`Could not load streams for "${source.name}".`);
  }

  const parsed = buildXtreamChannels(source.id, creds, {
    liveCategories: readSettledArray(results[0]),
    liveStreams: readSettledArray(liveStreamsResult),
    vodCategories: readSettledArray(results[2]),
    vodStreams: readSettledArray(vodStreamsResult),
    seriesCategories: readSettledArray(results[4]),
    seriesList: readSettledArray(seriesResult),
  });
  return { ...parsed, ...(xtreamAccountInfo ? { xtreamAccountInfo } : {}) };
}

export type XtreamVodInfo = {
  title?: string;
  plot?: string;
  genre?: string;
  director?: string;
  cast?: string;
  releaseDate?: string;
  rating?: string;
  duration?: string;
  posterUrl?: string;
  backdropUrl?: string;
  trailerUrl?: string;
};

export async function fetchXtreamVodInfo(
  creds: XtreamCredentials,
  vodId: string,
  timeoutMs = 15_000,
): Promise<XtreamVodInfo | null> {
  const payload = await fetchJsonWithTimeout<{
    info?: {
      name?: string;
      plot?: string;
      description?: string;
      genre?: string;
      director?: string;
      actors?: string;
      cast?: string;
      releasedate?: string;
      releaseDate?: string;
      rating?: string | number;
      duration?: string;
      movie_image?: string;
      cover_big?: string;
      backdrop_path?: string[];
      youtube_trailer?: string;
    };
    movie_data?: { name?: string };
  }>(
    buildXtreamApiUrl(creds, "get_vod_info", { vod_id: vodId }),
    "VOD details",
    timeoutMs,
  );
  const info = payload.info;
  if (!info) return null;
  const trailer = info.youtube_trailer?.trim();
  const trailerUrl = trailer
    ? /^https?:\/\//i.test(trailer)
      ? trailer
      : `https://www.youtube.com/watch?v=${encodeURIComponent(trailer)}`
    : undefined;
  return {
    title: info.name?.trim() || payload.movie_data?.name?.trim() || undefined,
    plot: info.plot?.trim() || info.description?.trim() || undefined,
    genre: info.genre?.trim() || undefined,
    director: info.director?.trim() || undefined,
    cast: info.cast?.trim() || info.actors?.trim() || undefined,
    releaseDate: info.releasedate?.trim() || info.releaseDate?.trim() || undefined,
    rating: info.rating !== undefined && String(info.rating).trim() ? String(info.rating).trim() : undefined,
    duration: info.duration?.trim() || undefined,
    posterUrl: info.cover_big?.trim() || info.movie_image?.trim() || undefined,
    backdropUrl: Array.isArray(info.backdrop_path) ? info.backdrop_path[0]?.trim() || undefined : undefined,
    trailerUrl,
  };
}

export type XtreamEpisodeItem = {
  id: string;
  title: string;
  season: number;
  episodeNum: number;
  url: string;
  duration?: string;
  plot?: string;
};

export type XtreamSeriesMetadata = {
  plot?: string;
  genre?: string;
  cast?: string;
  director?: string;
  releaseDate?: string;
  rating?: string;
  coverUrl?: string;
};

export type XtreamSeriesInfoResult = {
  metadata: XtreamSeriesMetadata;
  episodes: XtreamEpisodeItem[];
};

export async function fetchXtreamSeriesInfo(
  creds: XtreamCredentials,
  seriesId: string,
  timeoutMs = 15_000,
): Promise<XtreamSeriesInfoResult> {
  const payload = await fetchJsonWithTimeout<{
    info?: {
      plot?: string;
      genre?: string;
      cast?: string;
      director?: string;
      releaseDate?: string;
      release_date?: string;
      rating?: string | number;
      cover?: string;
    };
    episodes?: Record<
      string,
      {
        id?: string | number;
        episode_num?: string | number;
        title?: string;
        container_extension?: string;
        season?: string | number;
        info?: { duration?: string; plot?: string };
      }[]
    >;
  }>(
    buildXtreamApiUrl(creds, "get_series_info", { series_id: seriesId }),
    "Series episodes",
    timeoutMs,
  );
  const base = normalizeXtreamServerUrl(creds.serverUrl);
  const user = encodeURIComponent(creds.username.trim());
  const pass = encodeURIComponent(creds.password);
  const items: XtreamEpisodeItem[] = [];
  for (const [seasonKey, episodeList] of Object.entries(payload.episodes ?? {})) {
    if (!Array.isArray(episodeList)) continue;
    for (const ep of episodeList) {
      const epId = String(ep.id ?? "");
      if (!epId) continue;
      const ext = (ep.container_extension || "mp4").replace(/^\./, "");
      const rawSeason = ep.season ?? seasonKey;
      const parsedSeason = Number(rawSeason);
      const season =
        rawSeason !== undefined &&
        String(rawSeason).trim() !== "" &&
        Number.isFinite(parsedSeason) &&
        parsedSeason >= 0
          ? parsedSeason
          : 1;
      const rawEpisode = ep.episode_num;
      const parsedEpisode = Number(rawEpisode);
      const episodeNum =
        rawEpisode !== undefined &&
        String(rawEpisode).trim() !== "" &&
        Number.isFinite(parsedEpisode) &&
        parsedEpisode >= 0
          ? parsedEpisode
          : 1;
      items.push({
        id: epId,
        season,
        episodeNum,
        title: ep.title?.trim() || `S${pad2(season)}E${pad2(episodeNum)}`,
        url: `${base}/series/${user}/${pass}/${epId}.${ext}`,
        ...(ep.info?.duration ? { duration: ep.info.duration } : {}),
        ...(ep.info?.plot ? { plot: ep.info.plot } : {}),
      });
    }
  }
  const info = payload.info ?? {};
  return {
    metadata: {
      plot: info.plot?.trim() || undefined,
      genre: info.genre?.trim() || undefined,
      cast: info.cast?.trim() || undefined,
      director: info.director?.trim() || undefined,
      releaseDate: info.releaseDate?.trim() || info.release_date?.trim() || undefined,
      rating: info.rating !== undefined && String(info.rating).trim() ? String(info.rating).trim() : undefined,
      coverUrl: info.cover?.trim() || undefined,
    },
    episodes: items.sort((a, b) => a.season - b.season || a.episodeNum - b.episodeNum),
  };
}

export async function fetchXtreamSeriesEpisodes(
  creds: XtreamCredentials,
  seriesId: string,
  timeoutMs = 15_000,
): Promise<XtreamEpisodeItem[]> {
  const result = await fetchXtreamSeriesInfo(creds, seriesId, timeoutMs);
  return result.episodes;
}
