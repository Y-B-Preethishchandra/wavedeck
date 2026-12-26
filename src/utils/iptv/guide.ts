import { XMLParser, XMLValidator } from "fast-xml-parser";

export type GuideSource = {
  id: string;
  name: string;
  url?: string;
  contents?: string;
  cachedContents?: string;
  cachedAt?: number;
};

export type GuideChannel = {
  id: string;
  sourceId: string;
  name: string;
};

export type Programme = {
  id: string;
  sourceId: string;
  channelId: string;
  start: number;
  stop: number;
  title: string;
  description?: string;
};

export type ParsedGuide = {
  channels: GuideChannel[];
  programmes: Programme[];
};

function normalizeIdentity(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function identityVariants(value: string): string[] {
  return value.split(/[|;]/).map(normalizeIdentity).filter(Boolean);
}

export function normalizeGuideIdentity(value: string): string {
  return identityVariants(value)[0] ?? "";
}

export type GuideMatchResolution = {
  matches: GuideChannel[];
  matchType: "manual" | "exact-id" | "variant-id" | "name" | "none";
  ambiguous: boolean;
};

/**
 * Resolves XMLTV guide channels with explicit priority:
 * 0) Manual user override (`channelEpgOverrides[channel.id]`)
 * 1) Exact normalized `tvgId` === `guideChannel.id`
 * 2) Normalized ID variant overlap
 * 3) Normalized channel name overlap (flagging multi-ID ambiguity)
 */
export function findGuideChannelMatches(
  playlistChannel: { id?: string; name: string; tvgId?: string },
  guideChannels: readonly GuideChannel[],
  channelEpgOverrides?: Readonly<Record<string, string>>,
): GuideMatchResolution {
  if (guideChannels.length === 0) {
    return { matches: [], matchType: "none", ambiguous: false };
  }

  const overrideKey = playlistChannel.id && channelEpgOverrides
    ? channelEpgOverrides[playlistChannel.id]
    : undefined;
  if (overrideKey) {
    const manualMatches = guideChannels.filter(
      (guideChannel) => `${guideChannel.sourceId}:${guideChannel.id}` === overrideKey,
    );
    if (manualMatches.length > 0) {
      return {
        matches: manualMatches,
        matchType: "manual",
        ambiguous: false,
      };
    }
  }

  const playlistId = playlistChannel.tvgId
    ? normalizeIdentity(playlistChannel.tvgId)
    : "";
  if (playlistId) {
    const exactIdMatches = guideChannels.filter((guideChannel) =>
      normalizeIdentity(guideChannel.id) === playlistId
    );
    if (exactIdMatches.length > 0) {
      return {
        matches: exactIdMatches,
        matchType: "exact-id",
        ambiguous: false,
      };
    }

    const playlistIdVariants = new Set(identityVariants(playlistChannel.tvgId ?? ""));
    const variantIdMatches = guideChannels.filter((guideChannel) =>
      identityVariants(guideChannel.id).some((idVariant) =>
        playlistIdVariants.has(idVariant)
      )
    );
    if (variantIdMatches.length > 0) {
      const distinctIds = new Set(
        variantIdMatches.map((channel) => normalizeIdentity(channel.id)),
      );
      return {
        matches: variantIdMatches,
        matchType: "variant-id",
        ambiguous: distinctIds.size > 1,
      };
    }
  }

  const playlistNames = new Set(identityVariants(playlistChannel.name));
  if (playlistNames.size > 0) {
    const nameMatches = guideChannels.filter((guideChannel) =>
      identityVariants(guideChannel.name).some((name) =>
        playlistNames.has(name)
      )
    );
    if (nameMatches.length > 0) {
      const distinctIds = new Set(
        nameMatches.map((channel) => normalizeIdentity(channel.id)),
      );
      return {
        matches: nameMatches,
        matchType: "name",
        ambiguous: distinctIds.size > 1,
      };
    }
  }

  return { matches: [], matchType: "none", ambiguous: false };
}

/** Pre-indexes guide channels for O(1) exact/normalized match checks across large playlists. */
export function buildGuideExactMatchChecker(
  guideChannels: readonly GuideChannel[],
  channelEpgOverrides?: Readonly<Record<string, string>>,
): (channel: { id?: string; name: string; tvgId?: string }) => boolean {
  if (guideChannels.length === 0) return () => false;
  const exactIds = new Set<string>();
  const variantIds = new Set<string>();
  const variantNames = new Set<string>();
  const overrideKeys = new Set<string>();

  for (let i = 0; i < guideChannels.length; i += 1) {
    const gc = guideChannels[i];
    overrideKeys.add(`${gc.sourceId}:${gc.id}`);
    const normId = normalizeIdentity(gc.id);
    if (normId) exactIds.add(normId);
    for (const v of identityVariants(gc.id)) variantIds.add(v);
    for (const v of identityVariants(gc.name)) variantNames.add(v);
  }

  return (channel) => {
    const overrideKey = channel.id && channelEpgOverrides ? channelEpgOverrides[channel.id] : undefined;
    if (overrideKey && overrideKeys.has(overrideKey)) return true;
    if (channel.tvgId) {
      const pid = normalizeIdentity(channel.tvgId);
      if (pid && exactIds.has(pid)) return true;
      for (const pv of identityVariants(channel.tvgId)) {
        if (variantIds.has(pv)) return true;
      }
    }
    for (const pn of identityVariants(channel.name)) {
      if (variantNames.has(pn)) return true;
    }
    return false;
  };
}

export function guideChannelMatches(
  playlistChannel: { name: string; tvgId?: string },
  guideChannel: GuideChannel,
): boolean {
  const playlistId = playlistChannel.tvgId
    ? normalizeIdentity(playlistChannel.tvgId)
    : "";
  const guideId = normalizeIdentity(guideChannel.id);
  if (playlistId && guideId && playlistId === guideId) return true;
  const playlistNames = new Set(identityVariants(playlistChannel.name));
  return identityVariants(guideChannel.name).some((name) =>
    playlistNames.has(name)
  );
}

const MAX_GUIDE_CHARS = 5_000_000;

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
      (entity, value: string) => {
        if (value[0] !== "#") {
          const named: Record<string, string> = {
            amp: "&",
            lt: "<",
            gt: ">",
            quot: '"',
            apos: "'",
          };
          return named[value.toLowerCase()] ?? entity;
        }

        const codePoint = value[1].toLowerCase() === "x"
          ? Number.parseInt(value.slice(2), 16)
          : Number.parseInt(value.slice(1), 10);
        if (
          !Number.isInteger(codePoint) || codePoint < 0 ||
          codePoint > 0x10ffff ||
          (codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) return entity;
        return String.fromCodePoint(codePoint);
      },
    )
    .trim();
}

function parseXmltvDate(value: string | undefined): number | undefined {
  const match = value?.trim().match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(?::?(\d{2}))?)?$/,
  );
  if (!match) return undefined;

  const [
    ,
    year,
    month,
    day,
    hour,
    minute,
    second,
    sign,
    offsetHour,
    offsetMinute,
  ] = match;
  const offsetHours = Number(offsetHour ?? 0);
  const offsetMinutes = Number(offsetMinute ?? 0);
  if (offsetHours > 23 || offsetMinutes > 59) return undefined;
  const timestamp = sign
    ? Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    )
    : new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ).getTime();
  const date = new Date(timestamp);
  if (sign) {
    if (
      date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() !== Number(month) - 1 ||
      date.getUTCDate() !== Number(day) ||
      date.getUTCHours() !== Number(hour) ||
      date.getUTCMinutes() !== Number(minute) ||
      date.getUTCSeconds() !== Number(second)
    ) return undefined;
  } else if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day) ||
    date.getHours() !== Number(hour) ||
    date.getMinutes() !== Number(minute) ||
    date.getSeconds() !== Number(second)
  ) return undefined;

  const offset = (Number(offsetHour ?? 0) * 60 + Number(offsetMinute ?? 0)) *
    60_000;
  return timestamp + (sign === "+" ? -offset : offset);
}

export function parseXmltv(contents: string, sourceId: string): ParsedGuide {
  if (contents.length > MAX_GUIDE_CHARS) {
    throw new Error("This guide is too large to import (maximum 5 MB).");
  }
  if (XMLValidator.validate(contents) !== true) {
    throw new Error("The guide is not valid XML.");
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    removeNSPrefix: true,
    trimValues: true,
    parseTagValue: false,
  });
  const tv = parser.parse(contents)?.tv;
  if (!tv || typeof tv !== "object") {
    throw new Error("No XMLTV <tv> root found in this guide.");
  }

  const rawChannels = Array.isArray(tv.channel)
    ? tv.channel
    : tv.channel ? [tv.channel] : [];
  const channels: GuideChannel[] = [];
  for (const channel of rawChannels) {
    if (!channel || typeof channel !== "object") continue;
    const id = typeof channel.id === "string" ? channel.id.trim() : "";
    const names = Array.isArray(channel["display-name"])
      ? channel["display-name"]
      : channel["display-name"] ? [channel["display-name"]] : [];
    const name = names.map((value: unknown) => {
      if (typeof value === "string") return decodeXml(value);
      if (value && typeof value === "object") {
        const text = (value as { "#text"?: unknown })["#text"];
        return typeof text === "string" ? decodeXml(text) : "";
      }
      return "";
    }).find((value: string) => value.trim());
    if (id && name) channels.push({ id, sourceId, name: name.trim() });
  }

  const textValue = (value: unknown): string => {
    if (typeof value === "string") return decodeXml(value).trim();
    if (value && typeof value === "object") {
      const text = (value as { "#text"?: unknown })["#text"];
      if (typeof text === "string") return decodeXml(text).trim();
    }
    return "";
  };
  const firstValue = (value: unknown): string =>
    textValue(Array.isArray(value) ? value[0] : value);
  const rawProgrammes = Array.isArray(tv.programme)
    ? tv.programme
    : tv.programme ? [tv.programme] : [];
  const programmes: Programme[] = [];
  for (const programme of rawProgrammes) {
    if (!programme || typeof programme !== "object") continue;
    const channelId = typeof programme.channel === "string"
      ? programme.channel.trim()
      : "";
    const start = parseXmltvDate(
      typeof programme.start === "string" ? programme.start : undefined,
    );
    const stop = parseXmltvDate(
      typeof programme.stop === "string" ? programme.stop : undefined,
    );
    const title = firstValue(programme.title);
    if (!channelId || start === undefined || stop === undefined ||
      stop <= start || !title) continue;
    programmes.push({
      id: `${sourceId}-${programmes.length}`,
      sourceId,
      channelId,
      start,
      stop,
      title,
      description: firstValue(programme.desc) || undefined,
    });
  }

  if (channels.length === 0 && programmes.length === 0) {
    throw new Error("No XMLTV channels or programmes found in this guide.");
  }
  return { channels, programmes };
}

export type LiveProgrammeEntry = {
  channel: { id: string; name: string; tvgId?: string; group?: string; sourceId: string };
  programme: Programme;
};

export function getLiveProgrammesNow(
  loadedGuides: { channels: GuideChannel[]; programmes: Programme[] }[],
  channels: { id: string; name: string; tvgId?: string; group?: string; sourceId: string; streamError?: string }[],
  now = Date.now(),
  channelEpgOverrides?: Readonly<Record<string, string>>,
): LiveProgrammeEntry[] {
  if (loadedGuides.length === 0 || channels.length === 0) return [];
  const activeProgrammesByGuideChannel = new Map<string, Programme>();
  for (const guide of loadedGuides) {
    for (const programme of guide.programmes) {
      if (programme.start <= now && programme.stop > now) {
        const key = `${programme.sourceId}:${programme.channelId}`;
        if (!activeProgrammesByGuideChannel.has(key)) {
          activeProgrammesByGuideChannel.set(key, programme);
        }
      }
    }
  }
  if (activeProgrammesByGuideChannel.size === 0) return [];

  const entries: LiveProgrammeEntry[] = [];
  for (const channel of channels) {
    if (channel.streamError) continue;
    let matchedProgramme: Programme | undefined;
    for (const guide of loadedGuides) {
      const resolution = findGuideChannelMatches(
        channel,
        guide.channels,
        channelEpgOverrides,
      );
      for (const matchedGuideChannel of resolution.matches) {
        matchedProgramme = activeProgrammesByGuideChannel.get(
          `${matchedGuideChannel.sourceId}:${matchedGuideChannel.id}`,
        );
        if (matchedProgramme) break;
      }
      if (matchedProgramme) break;
    }
    if (matchedProgramme) {
      entries.push({ channel, programme: matchedProgramme });
    }
  }
  return entries.sort((a, b) => a.channel.name.localeCompare(b.channel.name));
}

export type ScheduleSearchEntry = {
  channel: { id: string; name: string; tvgId?: string; group?: string; sourceId: string; streamError?: string };
  programme: Programme;
  matchedKeyword?: string;
};

export function searchProgrammesSchedule(
  loadedGuides: { channels: GuideChannel[]; programmes: Programme[] }[],
  channels: { id: string; name: string; tvgId?: string; group?: string; sourceId: string; streamError?: string }[],
  {
    query = "",
    watchlistKeywords = [],
    channelEpgOverrides,
    now = Date.now(),
    horizonMs = 72 * 3_600_000,
    limit = 120,
  }: {
    query?: string;
    watchlistKeywords?: readonly string[];
    channelEpgOverrides?: Readonly<Record<string, string>>;
    now?: number;
    horizonMs?: number;
    limit?: number;
  } = {},
): ScheduleSearchEntry[] {
  if (loadedGuides.length === 0 || channels.length === 0) return [];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const normalizedKeywords = watchlistKeywords
    .map((k) => k.trim().toLocaleLowerCase())
    .filter(Boolean);

  const allGuideChannels = loadedGuides.flatMap((g) => g.channels);
  const channelKeysMap = new Map<string, typeof channels[number]>();
  for (const channel of channels) {
    if (channel.streamError) continue;
    const resolution = findGuideChannelMatches(
      channel,
      allGuideChannels,
      channelEpgOverrides,
    );
    for (const match of resolution.matches) {
      const key = `${match.sourceId}:${match.id}`;
      if (!channelKeysMap.has(key)) {
        channelKeysMap.set(key, channel);
      }
    }
  }
  if (channelKeysMap.size === 0) return [];

  const maxStop = now + horizonMs;
  const results: ScheduleSearchEntry[] = [];
  const seenProgrammeIds = new Set<string>();
  for (const guide of loadedGuides) {
    for (const programme of guide.programmes) {
      if (programme.stop <= now || programme.start > maxStop) continue;
      if (seenProgrammeIds.has(programme.id)) continue;
      const channel = channelKeysMap.get(`${programme.sourceId}:${programme.channelId}`);
      if (!channel) continue;

      const titleLower = programme.title.toLocaleLowerCase();
      const descLower = programme.description?.toLocaleLowerCase() ?? "";
      const chLower = channel.name.toLocaleLowerCase();
      const groupLower = channel.group?.toLocaleLowerCase() ?? "";

      const matchedKeyword = normalizedKeywords.find(
        (kw) => titleLower.includes(kw) || descLower.includes(kw),
      );
      if (normalizedQuery) {
        const matchesQuery =
          titleLower.includes(normalizedQuery) ||
          descLower.includes(normalizedQuery) ||
          chLower.includes(normalizedQuery) ||
          groupLower.includes(normalizedQuery);
        if (!matchesQuery) continue;
      } else if (normalizedKeywords.length > 0 && !matchedKeyword) {
        continue;
      }

      seenProgrammeIds.add(programme.id);
      results.push({ channel, programme, ...(matchedKeyword ? { matchedKeyword } : {}) });
    }
  }

  results.sort((a, b) => a.programme.start - b.programme.start);
  return results.slice(0, limit);
}
