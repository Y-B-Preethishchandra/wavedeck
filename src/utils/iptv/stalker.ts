import {
  type Channel,
  type ParsedM3u,
  type PlaylistSource,
  type StalkerCredentials,
  finalizeM3uChannels,
  validateHttpUrl,
} from "./playlist";

const MAC_ADDRESS_RE = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

export function normalizeMacAddress(mac: string): string {
  const cleaned = mac.trim().replace(/-/g, ":").toUpperCase();
  if (!MAC_ADDRESS_RE.test(cleaned)) {
    throw new Error("Enter a valid MAC address (for example 00:1A:79:12:34:56).");
  }
  return cleaned;
}

export function normalizeStalkerPortalUrl(portalUrl: string): string {
  const validated = validateHttpUrl(portalUrl);
  const parsed = new URL(validated);
  const lower = parsed.pathname.toLowerCase();
  if (lower.endsWith("/portal.php") || lower.endsWith("/server/load.php")) {
    return parsed.href;
  }
  const basePath = parsed.pathname.replace(/\/+$/, "");
  if (basePath.endsWith("/c")) {
    parsed.pathname = `${basePath.slice(0, -2)}/portal.php`;
  } else {
    parsed.pathname = `${basePath}/portal.php`;
  }
  parsed.search = "";
  return parsed.href;
}

export function buildStalkerApiUrl(
  portalUrl: string,
  params: Record<string, string>,
): string {
  const base = normalizeStalkerPortalUrl(portalUrl);
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.href;
}

function buildStalkerHeaders(macAddress: string, token?: string): Record<string, string> {
  const normalizedMac = normalizeMacAddress(macAddress);
  const headers: Record<string, string> = {
    Cookie: `mac=${encodeURIComponent(normalizedMac)}; stb_lang=en; timezone=UTC`,
    "X-User-Agent": "Model: MAG250; Link: WiFi",
    "User-Agent": "Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchStalkerJson<T>(
  portalUrl: string,
  macAddress: string,
  params: Record<string, string>,
  token: string | undefined,
  label: string,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetch(buildStalkerApiUrl(portalUrl, params), {
      headers: buildStalkerHeaders(macAddress, token),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`${label} failed with HTTP ${response.status}.`);
    }
    const payload = (await response.json()) as { js?: T };
    if (payload && typeof payload === "object" && "js" in payload) {
      return payload.js as T;
    }
    return payload as unknown as T;
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === "AbortError")) {
      throw new Error(`Loading "${label}" timed out.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function handshakeStalkerPortal(
  creds: StalkerCredentials,
  timeoutMs = 15_000,
): Promise<string> {
  const js = await fetchStalkerJson<{ token?: string }>(
    creds.portalUrl,
    creds.macAddress,
    { type: "stb", action: "handshake", token: "", JsHttpRequest: "1-xml" },
    undefined,
    "Stalker handshake",
    timeoutMs,
  );
  const token = js?.token?.trim();
  if (!token) {
    throw new Error("Stalker portal handshake did not return an auth token.");
  }
  return token;
}

type StalkerGenre = { id?: string | number; title?: string };
type StalkerItem = {
  id?: string | number;
  name?: string;
  cmd?: string;
  cmds?: { url?: string }[];
  logo?: string;
  screenshot_uri?: string;
  number?: string | number;
  tv_genre_id?: string | number;
  category_id?: string | number;
  xmltv_id?: string;
  enable_tv_archive?: number | string;
  tv_archive_duration?: number | string;
};

export function extractStalkerCmdUrl(cmd: string | undefined): string {
  const trimmed = (cmd ?? "").trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s+/);
  const last = parts[parts.length - 1] ?? "";
  if (/^https?:\/\//i.test(last) || /^rtmp:\/\//i.test(last) || /^srt:\/\//i.test(last)) {
    return last;
  }
  return trimmed;
}

export function buildStalkerChannels(
  sourceId: string,
  creds: StalkerCredentials,
  {
    genres = [],
    liveItems = [],
    vodCategories = [],
    vodItems = [],
  }: {
    genres?: StalkerGenre[];
    liveItems?: StalkerItem[];
    vodCategories?: StalkerGenre[];
    vodItems?: StalkerItem[];
  },
): ParsedM3u {
  const portalBase = normalizeStalkerPortalUrl(creds.portalUrl);
  const genreMap = new Map(
    genres.map((g) => [String(g.id ?? ""), g.title?.trim() || "Live TV"]),
  );
  const vodCatMap = new Map(
    vodCategories.map((g) => [String(g.id ?? ""), g.title?.trim() || "VOD"]),
  );
  const channels: Omit<Channel, "id" | "sourceId" | "fallbackUrls">[] = [];

  for (const item of liveItems) {
    const idStr = item.id == null ? "" : String(item.id).trim();
    const rawCmd = item.cmd || item.cmds?.[0]?.url || "";
    const directUrl = extractStalkerCmdUrl(rawCmd);
    if (!idStr && !directUrl) continue;
    const resolvedUrl = /^https?:\/\//i.test(directUrl) || /^rtmp:\/\//i.test(directUrl)
      ? directUrl
      : `${portalBase}?stalker_itv=${encodeURIComponent(idStr || item.name || "channel")}`;
    const num = Number(item.number);
    const archiveDays = Number(item.tv_archive_duration ?? 0);
    channels.push({
      name: item.name?.trim() || `Channel ${idStr}`,
      url: resolvedUrl,
      logo: item.logo?.trim() || undefined,
      group: genreMap.get(String(item.tv_genre_id ?? "")) || "Live TV",
      tvgId: item.xmltv_id?.trim() || undefined,
      mediaType: "live",
      streamId: idStr || undefined,
      ...(Number.isInteger(num) && num > 0 ? { channelNumber: num } : {}),
      ...(rawCmd ? { stalkerCmd: rawCmd, stalkerType: "itv" as const } : {}),
      ...(Number(item.enable_tv_archive ?? 0) === 1 || archiveDays > 0
        ? { catchup: { mode: "default", days: archiveDays > 0 ? archiveDays : 3 } }
        : {}),
    });
  }

  for (const item of vodItems) {
    const idStr = item.id == null ? "" : String(item.id).trim();
    const rawCmd = item.cmd || item.cmds?.[0]?.url || "";
    const directUrl = extractStalkerCmdUrl(rawCmd);
    if (!idStr && !directUrl) continue;
    const resolvedUrl = /^https?:\/\//i.test(directUrl)
      ? directUrl
      : `${portalBase}?stalker_vod=${encodeURIComponent(idStr || item.name || "vod")}`;
    const cat = vodCatMap.get(String(item.category_id ?? ""));
    channels.push({
      name: item.name?.trim() || `Movie ${idStr}`,
      url: resolvedUrl,
      logo: item.screenshot_uri?.trim() || item.logo?.trim() || undefined,
      group: cat ? `VOD · ${cat}` : "Movies (VOD)",
      mediaType: "vod",
      streamId: idStr || undefined,
      ...(rawCmd ? { stalkerCmd: rawCmd, stalkerType: "vod" as const } : {}),
    });
  }

  if (channels.length === 0) {
    throw new Error("Stalker portal returned no Live TV or VOD channels.");
  }

  return finalizeM3uChannels(channels, sourceId, 0);
}

export async function fetchStalkerPlaylistSource(
  source: PlaylistSource,
  timeoutMs = 15_000,
): Promise<ParsedM3u> {
  if (!source.stalker) {
    throw new Error("Missing Stalker portal credentials.");
  }
  const creds = {
    portalUrl: normalizeStalkerPortalUrl(source.stalker.portalUrl),
    macAddress: normalizeMacAddress(source.stalker.macAddress),
  };
  const token = await handshakeStalkerPortal(creds, timeoutMs);

  const [genresRes, channelsRes, vodCatRes, vodRes] = await Promise.allSettled([
    fetchStalkerJson<StalkerGenre[]>(
      creds.portalUrl,
      creds.macAddress,
      { type: "itv", action: "get_genres", JsHttpRequest: "1-xml" },
      token,
      `${source.name} genres`,
      timeoutMs,
    ),
    fetchStalkerJson<{ data?: StalkerItem[] } | StalkerItem[]>(
      creds.portalUrl,
      creds.macAddress,
      { type: "itv", action: "get_all_channels", JsHttpRequest: "1-xml" },
      token,
      `${source.name} channels`,
      timeoutMs,
    ),
    fetchStalkerJson<StalkerGenre[]>(
      creds.portalUrl,
      creds.macAddress,
      { type: "vod", action: "get_categories", JsHttpRequest: "1-xml" },
      token,
      `${source.name} VOD categories`,
      timeoutMs,
    ),
    fetchStalkerJson<{ data?: StalkerItem[] } | StalkerItem[]>(
      creds.portalUrl,
      creds.macAddress,
      { type: "vod", action: "get_ordered_list", p: "1", JsHttpRequest: "1-xml" },
      token,
      `${source.name} VOD`,
      timeoutMs,
    ),
  ]);

  const readItems = (res: PromiseSettledResult<{ data?: StalkerItem[] } | StalkerItem[]>): StalkerItem[] => {
    if (res.status !== "fulfilled") return [];
    if (Array.isArray(res.value)) return res.value;
    return Array.isArray(res.value?.data) ? res.value.data : [];
  };

  if (channelsRes.status === "rejected" && vodRes.status === "rejected") {
    throw channelsRes.reason instanceof Error
      ? channelsRes.reason
      : new Error(`Could not load Stalker portal "${source.name}".`);
  }

  return buildStalkerChannels(source.id, creds, {
    genres: genresRes.status === "fulfilled" && Array.isArray(genresRes.value) ? genresRes.value : [],
    liveItems: readItems(channelsRes),
    vodCategories: vodCatRes.status === "fulfilled" && Array.isArray(vodCatRes.value) ? vodCatRes.value : [],
    vodItems: readItems(vodRes),
  });
}

export async function resolveStalkerStreamUrl(
  creds: StalkerCredentials,
  cmd: string,
  mediaType: "itv" | "vod" | "series" = "itv",
  timeoutMs = 10_000,
): Promise<string> {
  const token = await handshakeStalkerPortal(creds, timeoutMs);
  const js = await fetchStalkerJson<{ cmd?: string }>(
    creds.portalUrl,
    creds.macAddress,
    {
      type: mediaType,
      action: "create_link",
      cmd,
      forced_storage: "undefined",
      disable_ad: "0",
      JsHttpRequest: "1-xml",
    },
    token,
    "Stalker stream link",
    timeoutMs,
  );
  const resolved = extractStalkerCmdUrl(js?.cmd);
  if (!resolved || !/^https?:|rtmp:|srt:/i.test(resolved)) {
    throw new Error("Stalker portal did not return a playable stream URL.");
  }
  return resolved;
}
