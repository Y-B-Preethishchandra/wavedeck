import type { GuideSource } from "../../utils/iptv/guide";
import type { PlaylistSource } from "../../utils/iptv/playlist";

export const PLAYLISTS_KEY = "@iptv-player/sources";
export const GUIDES_KEY = "@iptv-player/guides";
export const FAVORITES_KEY = "@iptv-player/favorites";
export const SETTINGS_KEY = "@iptv-player/settings";
export const REMINDERS_KEY = "@iptv-player/reminders";
export const RECORDINGS_KEY = "@iptv-player/recordings";
export const STORAGE_SCHEMA_KEY = "@iptv-player/schema-version";
export const STORAGE_SCHEMA_VERSION = 1;
export const MAX_NATIVE_SERIALIZED_IPTV_CHARS = 12_000_000;
export const MAX_WEB_SERIALIZED_IPTV_CHARS = 4_000_000;

export type VideoContentFitMode = "contain" | "cover" | "fill";
export type VideoAspectRatioPreset = "auto" | "16:9" | "4:3" | "21:9" | "1:1";
export type AutoRefreshIntervalHours = 0 | 6 | 24 | -1;
export type ReminderLeadMinutes = 0 | 5 | 10 | 15;
export type VlcNetworkCachingMs = 500 | 1500 | 3000 | 5000;
export type SubtitleFontSize = "small" | "medium" | "large";
export type SubtitleBackgroundMode = "dark" | "transparent";
export type SubtitleTranslateTarget = "off" | "en" | "es" | "fr" | "de" | "pt" | "it";

export type DvrAiChapter = {
  startSec: number;
  endSec: number;
  label: "speech" | "music" | "commercial" | "silence" | "program";
  confidence: number;
};

export type CustomChannelGroup = {
  id: string;
  name: string;
  channelIds: string[];
};

export type ChannelOverride = {
  name?: string;
  group?: string;
  number?: number;
  hidden?: boolean;
};

export type DvrRecording = {
  id: string;
  channelId: string;
  channelName: string;
  title: string;
  fileUri: string;
  startedAt: number;
  durationSeconds: number;
  sizeBytes?: number;
  status: "recording" | "scheduled" | "completed" | "failed";
  scheduledStart?: number;
  scheduledStop?: number;
  streamUrl?: string;
  errorMessage?: string;
  aiChapters?: DvrAiChapter[];
  aiSummary?: string;
};

export type ProgrammeReminder = {
  id: string;
  programmeId: string;
  channelId: string;
  channelName: string;
  title: string;
  start: number;
};

export function hashParentalPin(pin: string): string {
  let hash = 0x811c9dc5;
  const input = `wavedeck-pin:${pin.trim()}`;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function reorderIds(
  ids: readonly string[],
  targetId: string,
  direction: -1 | 1,
): string[] {
  const index = ids.indexOf(targetId);
  if (index < 0) return [...ids];
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= ids.length) return [...ids];
  const reordered = [...ids];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(nextIndex, 0, moved);
  return reordered;
}

export function validateSerializedStorageSize(
  serialized: string,
  label: string,
  maxChars: number,
): void {
  if (serialized.length > maxChars) {
    const limitMb = Math.max(1, Math.round(maxChars / 1_000_000));
    throw new Error(
      `${label} exceed the local storage limit (${limitMb} MB). Remove an older source before adding another.`,
    );
  }
}

export type PlayerSettings = {
  activeSourceId: string;
  selectedChannelId: string | null;
  search: string;
  theme: "light" | "dark";
  hiddenGroups?: string[];
  recentChannelIds?: string[];
  videoContentFit?: VideoContentFitMode;
  aspectRatioPreset?: VideoAspectRatioPreset;
  autoRefreshIntervalHours?: AutoRefreshIntervalHours;
  lastRefreshedAt?: number;
  reminderLeadMinutes?: ReminderLeadMinutes;
  parentalPinHash?: string;
  lockedGroupKeys?: string[];
  lockedSourceIds?: string[];
  vodResumePositions?: Record<string, number>;
  showStreamDiagnostics?: boolean;
  defaultUserAgent?: string;
  channelEpgOverrides?: Record<string, string>;
  epgWatchlistKeywords?: string[];
  customGroups?: CustomChannelGroup[];
  channelOverrides?: Record<string, ChannelOverride>;
  vlcNetworkCachingMs?: VlcNetworkCachingMs;
  vlcHardwareDecoding?: boolean;
  vlcDeinterlace?: boolean;
  audioDelayMs?: number;
  subtitleDelayMs?: number;
  subtitleFontSize?: SubtitleFontSize;
  subtitleBackground?: SubtitleBackgroundMode;
  playerBrightness?: number;
  aiEnabled?: boolean;
  aiSmartEpgEnabled?: boolean;
  aiChannelCategorizeEnabled?: boolean;
  aiSmartFailoverEnabled?: boolean;
  aiSubtitleTranslateLang?: SubtitleTranslateTarget;
  aiAutoLevelAudio?: boolean;
};

export const DEFAULT_SETTINGS: PlayerSettings = {
  activeSourceId: "all",
  selectedChannelId: null,
  search: "",
  theme: "dark",
  hiddenGroups: [],
  recentChannelIds: [],
  videoContentFit: "contain",
  aspectRatioPreset: "auto",
  autoRefreshIntervalHours: 0,
  reminderLeadMinutes: 0,
  lockedGroupKeys: [],
  lockedSourceIds: [],
  vodResumePositions: {},
  showStreamDiagnostics: false,
  channelEpgOverrides: {},
  epgWatchlistKeywords: [],
  customGroups: [],
  channelOverrides: {},
  vlcNetworkCachingMs: 1500,
  vlcHardwareDecoding: true,
  vlcDeinterlace: false,
  audioDelayMs: 0,
  subtitleDelayMs: 0,
  subtitleFontSize: "medium",
  subtitleBackground: "dark",
  playerBrightness: 1,
  aiEnabled: true,
  aiSmartEpgEnabled: true,
  aiChannelCategorizeEnabled: true,
  aiSmartFailoverEnabled: true,
  aiSubtitleTranslateLang: "off",
  aiAutoLevelAudio: false,
};

export type MigratedStorage = {
  sources: PlaylistSource[];
  guides: GuideSource[];
  favoriteChannelIds: string[];
  settings: PlayerSettings;
  writes: Record<string, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function isOptionalHttpUrl(value: unknown): value is string | undefined {
  if (value === undefined) return true;
  if (typeof value !== "string") return false;
  try {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function isOptionalTimestamp(value: unknown): value is number | undefined {
  return value === undefined ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

function validXtream(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.serverUrl) &&
    isOptionalHttpUrl(value.serverUrl) &&
    isNonEmptyString(value.username) &&
    typeof value.password === "string"
  );
}

function validStalker(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.portalUrl) &&
    isOptionalHttpUrl(value.portalUrl) &&
    isNonEmptyString(value.macAddress)
  );
}

function validCustomHeaders(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  if (!isOptionalString(value.userAgent) || !isOptionalString(value.referrer)) {
    return false;
  }
  if (value.headers !== undefined) {
    if (!isRecord(value.headers)) return false;
    for (const v of Object.values(value.headers)) {
      if (typeof v !== "string") return false;
    }
  }
  return true;
}

function validSource(value: unknown): value is PlaylistSource {
  if (!isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.name) ||
    !isOptionalHttpUrl(value.url) ||
    !isOptionalString(value.contents) ||
    !isOptionalString(value.cachedContents) ||
    !isOptionalTimestamp(value.cachedAt) ||
    !validXtream(value.xtream) ||
    !validStalker(value.stalker) ||
    !validCustomHeaders(value.customHeaders)) return false;
  // Legacy URL sources may contain both fields; URL/cache precedence is
  // normalized at load time instead of discarding the whole source.
  return (
    value.url !== undefined ||
    value.contents !== undefined ||
    value.cachedContents !== undefined ||
    value.xtream !== undefined ||
    value.stalker !== undefined
  );
}

function validGuide(value: unknown): value is GuideSource {
  if (!isRecord(value) ||
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.name) ||
    value.xtream !== undefined ||
    !isOptionalHttpUrl(value.url) ||
    !isOptionalString(value.contents) ||
    !isOptionalString(value.cachedContents) ||
    !isOptionalTimestamp(value.cachedAt)) return false;
  return (
    value.url !== undefined ||
    value.contents !== undefined ||
    value.cachedContents !== undefined
  );
}

export const isValidPlaylistSource = validSource;
export const isValidGuideSource = validGuide;

function readArray<T>(
  raw: string | null,
  validate: (value: unknown) => value is T,
): { values: T[]; canonical: string; changed: boolean } {
  let parsed: unknown;
  try {
    parsed = raw === null ? [] : JSON.parse(raw);
  } catch {
    parsed = [];
  }

  const values = Array.isArray(parsed) ? parsed.filter(validate) : [];
  const canonical = JSON.stringify(values);
  return { values, canonical, changed: raw !== canonical };
}

function readStringArray(raw: string | null): {
  values: string[];
  canonical: string;
  changed: boolean;
} {
  let parsed: unknown;
  try {
    parsed = raw === null ? [] : JSON.parse(raw);
  } catch {
    parsed = [];
  }

  const values = Array.isArray(parsed)
    ? [...new Set(parsed.filter(isNonEmptyString))]
    : [];
  const canonical = JSON.stringify(values);
  return { values, canonical, changed: raw !== canonical };
}

function readSettings(raw: string | null): {
  value: PlayerSettings;
  canonical: string;
  changed: boolean;
} {
  let parsed: unknown;
  try {
    parsed = raw === null ? {} : JSON.parse(raw);
  } catch {
    parsed = {};
  }

  const saved = isRecord(parsed) ? parsed : {};
  const optionalStringList = (candidate: unknown): string[] =>
    Array.isArray(candidate)
      ? [...new Set(candidate.filter(isNonEmptyString))]
      : [];
  const videoContentFit: VideoContentFitMode =
    saved.videoContentFit === "contain" ||
    saved.videoContentFit === "cover" ||
    saved.videoContentFit === "fill"
      ? saved.videoContentFit
      : "contain";
  const autoRefreshIntervalHours: AutoRefreshIntervalHours =
    saved.autoRefreshIntervalHours === 0 ||
    saved.autoRefreshIntervalHours === 6 ||
    saved.autoRefreshIntervalHours === 24 ||
    saved.autoRefreshIntervalHours === -1
      ? saved.autoRefreshIntervalHours
      : 0;
  const reminderLeadMinutes: ReminderLeadMinutes =
    saved.reminderLeadMinutes === 0 ||
    saved.reminderLeadMinutes === 5 ||
    saved.reminderLeadMinutes === 10 ||
    saved.reminderLeadMinutes === 15
      ? saved.reminderLeadMinutes
      : 0;
  const aspectRatioPreset: VideoAspectRatioPreset =
    saved.aspectRatioPreset === "auto" ||
    saved.aspectRatioPreset === "16:9" ||
    saved.aspectRatioPreset === "4:3" ||
    saved.aspectRatioPreset === "21:9" ||
    saved.aspectRatioPreset === "1:1"
      ? saved.aspectRatioPreset
      : "auto";
  const vlcNetworkCachingMs: VlcNetworkCachingMs =
    saved.vlcNetworkCachingMs === 500 ||
    saved.vlcNetworkCachingMs === 1500 ||
    saved.vlcNetworkCachingMs === 3000 ||
    saved.vlcNetworkCachingMs === 5000
      ? saved.vlcNetworkCachingMs
      : 1500;
  const subtitleFontSize: SubtitleFontSize =
    saved.subtitleFontSize === "small" ||
    saved.subtitleFontSize === "medium" ||
    saved.subtitleFontSize === "large"
      ? saved.subtitleFontSize
      : "medium";
  const subtitleBackground: SubtitleBackgroundMode =
    saved.subtitleBackground === "dark" ||
    saved.subtitleBackground === "transparent"
      ? saved.subtitleBackground
      : "dark";
  const boundedInt = (candidate: unknown, min: number, max: number, fallback: number): number =>
    typeof candidate === "number" && Number.isFinite(candidate)
      ? Math.max(min, Math.min(max, Math.round(candidate)))
      : fallback;
  const playerBrightness =
    typeof saved.playerBrightness === "number" && Number.isFinite(saved.playerBrightness)
      ? Math.max(0.2, Math.min(1, Math.round(saved.playerBrightness * 20) / 20))
      : 1;
  const aiSubtitleTranslateLang: SubtitleTranslateTarget =
    saved.aiSubtitleTranslateLang === "en" ||
    saved.aiSubtitleTranslateLang === "es" ||
    saved.aiSubtitleTranslateLang === "fr" ||
    saved.aiSubtitleTranslateLang === "de" ||
    saved.aiSubtitleTranslateLang === "pt" ||
    saved.aiSubtitleTranslateLang === "it"
      ? saved.aiSubtitleTranslateLang
      : "off";
  const value: PlayerSettings = {
    activeSourceId: isNonEmptyString(saved.activeSourceId)
      ? saved.activeSourceId
      : DEFAULT_SETTINGS.activeSourceId,
    selectedChannelId: saved.selectedChannelId === null ||
        typeof saved.selectedChannelId === "string"
      ? saved.selectedChannelId
      : DEFAULT_SETTINGS.selectedChannelId,
    search: typeof saved.search === "string"
      ? saved.search
      : DEFAULT_SETTINGS.search,
    theme: saved.theme === "light" || saved.theme === "dark"
      ? saved.theme
      : DEFAULT_SETTINGS.theme,
    hiddenGroups: optionalStringList(saved.hiddenGroups),
    recentChannelIds: optionalStringList(saved.recentChannelIds).slice(0, 12),
    videoContentFit,
    aspectRatioPreset,
    autoRefreshIntervalHours,
    reminderLeadMinutes,
    ...(typeof saved.lastRefreshedAt === "number" &&
        Number.isFinite(saved.lastRefreshedAt) &&
        saved.lastRefreshedAt >= 0
      ? { lastRefreshedAt: saved.lastRefreshedAt }
      : {}),
    ...(isNonEmptyString(saved.parentalPinHash)
      ? { parentalPinHash: saved.parentalPinHash }
      : {}),
    lockedGroupKeys: optionalStringList(saved.lockedGroupKeys),
    lockedSourceIds: optionalStringList(saved.lockedSourceIds),
    vodResumePositions: (() => {
      if (!isRecord(saved.vodResumePositions)) return {};
      const cleaned: Record<string, number> = {};
      for (const [key, pos] of Object.entries(saved.vodResumePositions).slice(-300)) {
        if (isNonEmptyString(key) && typeof pos === "number" && Number.isFinite(pos) && pos >= 0) {
          cleaned[key] = pos;
        }
      }
      return cleaned;
    })(),
    showStreamDiagnostics: saved.showStreamDiagnostics === true,
    ...(isNonEmptyString(saved.defaultUserAgent)
      ? { defaultUserAgent: saved.defaultUserAgent.trim() }
      : {}),
    channelEpgOverrides: (() => {
      if (!isRecord(saved.channelEpgOverrides)) return {};
      const cleaned: Record<string, string> = {};
      for (const [chId, guideKey] of Object.entries(saved.channelEpgOverrides).slice(-500)) {
        if (isNonEmptyString(chId) && isNonEmptyString(guideKey)) {
          cleaned[chId] = guideKey.trim();
        }
      }
      return cleaned;
    })(),
    epgWatchlistKeywords: optionalStringList(saved.epgWatchlistKeywords).slice(0, 50),
    customGroups: (() => {
      if (!Array.isArray(saved.customGroups)) return [];
      const cleaned: CustomChannelGroup[] = [];
      for (const entry of saved.customGroups.slice(0, 50)) {
        if (
          isRecord(entry) &&
          isNonEmptyString(entry.id) &&
          isNonEmptyString(entry.name)
        ) {
          cleaned.push({
            id: entry.id.trim(),
            name: entry.name.trim(),
            channelIds: optionalStringList(entry.channelIds),
          });
        }
      }
      return cleaned;
    })(),
    channelOverrides: (() => {
      if (!isRecord(saved.channelOverrides)) return {};
      const cleaned: Record<string, ChannelOverride> = {};
      for (const [chId, rawOverride] of Object.entries(saved.channelOverrides).slice(-1000)) {
        if (!isNonEmptyString(chId) || !isRecord(rawOverride)) continue;
        const item: ChannelOverride = {};
        if (isNonEmptyString(rawOverride.name)) item.name = rawOverride.name.trim();
        if (isNonEmptyString(rawOverride.group)) item.group = rawOverride.group.trim();
        if (
          typeof rawOverride.number === "number" &&
          Number.isInteger(rawOverride.number) &&
          rawOverride.number > 0 &&
          rawOverride.number <= 99999
        ) {
          item.number = rawOverride.number;
        }
        if (rawOverride.hidden === true) item.hidden = true;
        if (Object.keys(item).length > 0) {
          cleaned[chId] = item;
        }
      }
      return cleaned;
    })(),
    vlcNetworkCachingMs,
    vlcHardwareDecoding: saved.vlcHardwareDecoding !== false,
    vlcDeinterlace: saved.vlcDeinterlace === true,
    audioDelayMs: boundedInt(saved.audioDelayMs, -5000, 5000, 0),
    subtitleDelayMs: boundedInt(saved.subtitleDelayMs, -5000, 5000, 0),
    subtitleFontSize,
    subtitleBackground,
    playerBrightness,
    aiEnabled: saved.aiEnabled !== false,
    aiSmartEpgEnabled: saved.aiSmartEpgEnabled !== false,
    aiChannelCategorizeEnabled: saved.aiChannelCategorizeEnabled !== false,
    aiSmartFailoverEnabled: saved.aiSmartFailoverEnabled !== false,
    aiSubtitleTranslateLang,
    aiAutoLevelAudio: saved.aiAutoLevelAudio === true,
  };
  const canonical = JSON.stringify(value);
  return { value, canonical, changed: raw !== canonical };
}

export function isProgrammeReminder(value: unknown): value is ProgrammeReminder {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.programmeId) &&
    isNonEmptyString(value.channelId) &&
    isNonEmptyString(value.channelName) &&
    isNonEmptyString(value.title) &&
    typeof value.start === "number" &&
    Number.isFinite(value.start) &&
    value.start > 0
  );
}

export function isDvrRecording(value: unknown): value is DvrRecording {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.channelId) &&
    isNonEmptyString(value.channelName) &&
    isNonEmptyString(value.title) &&
    typeof value.fileUri === "string" &&
    typeof value.startedAt === "number" &&
    Number.isFinite(value.startedAt) &&
    typeof value.durationSeconds === "number" &&
    Number.isFinite(value.durationSeconds) &&
    (value.status === "recording" ||
      value.status === "scheduled" ||
      value.status === "completed" ||
      value.status === "failed")
  );
}

export function parsePlayerSettings(raw: string | null): PlayerSettings {
  return readSettings(raw).value;
}

export function migrateStoredData(
  values: Record<string, string | null>,
): MigratedStorage {
  const playlists = readArray(values[PLAYLISTS_KEY] ?? null, validSource);
  const guides = readArray(values[GUIDES_KEY] ?? null, validGuide);
  const favorites = readStringArray(values[FAVORITES_KEY] ?? null);
  const settings = readSettings(values[SETTINGS_KEY] ?? null);
  const rawSchemaVersion = values[STORAGE_SCHEMA_KEY];
  const oldVersion =
    rawSchemaVersion !== null && rawSchemaVersion !== undefined && rawSchemaVersion.trim() !== ""
      ? Number(rawSchemaVersion)
      : 0;
  const isNewerSchema = Number.isInteger(oldVersion) && oldVersion > STORAGE_SCHEMA_VERSION;
  const requiresMigration = !isNewerSchema && oldVersion !== STORAGE_SCHEMA_VERSION;
  const writes: Record<string, string> = {};

  if (!isNewerSchema) {
    if (playlists.changed || requiresMigration) {
      writes[PLAYLISTS_KEY] = playlists.canonical;
    }
    if (guides.changed || requiresMigration) {
      writes[GUIDES_KEY] = guides.canonical;
    }
    if (favorites.changed || requiresMigration) {
      writes[FAVORITES_KEY] = favorites.canonical;
    }
    if (settings.changed || requiresMigration) {
      writes[SETTINGS_KEY] = settings.canonical;
    }
    if (requiresMigration) {
      writes[STORAGE_SCHEMA_KEY] = String(STORAGE_SCHEMA_VERSION);
    }
  }

  return {
    sources: playlists.values,
    guides: guides.values,
    favoriteChannelIds: favorites.values,
    settings: settings.value,
    writes,
  };
}

type RefreshableMediaSource = {
  id: string;
  name: string;
  url?: string;
  contents?: string;
  cachedContents?: string;
  cachedAt?: number;
};

/**
 * Merges asynchronously refreshed source caches onto the latest live source list
 * inside a serialized write transaction without overwriting concurrent additions,
 * deletions, renames, or URL/content edits made while the network fetch ran.
 */
export function mergeRefreshedMediaSources<T extends RefreshableMediaSource>(
  liveSources: readonly T[],
  fetchedSnapshots: readonly T[],
  refreshedSourcesById: ReadonlyMap<string, T>,
): { nextSources: T[]; changed: boolean } {
  const fetchedById = new Map(fetchedSnapshots.map((source) => [source.id, source]));
  let changed = false;
  const nextSources = liveSources.map((liveSource) => {
    const refreshed = refreshedSourcesById.get(liveSource.id);
    const fetchedFrom = fetchedById.get(liveSource.id);
    if (!refreshed || !fetchedFrom) return liveSource;
    if (
      liveSource.url !== fetchedFrom.url ||
      liveSource.contents !== fetchedFrom.contents
    ) {
      return liveSource;
    }
    const merged: T = {
      ...refreshed,
      name: liveSource.name,
    };
    if (
      merged.cachedContents !== liveSource.cachedContents ||
      merged.cachedAt !== liveSource.cachedAt ||
      merged.contents !== liveSource.contents
    ) {
      changed = true;
    }
    return merged;
  });
  return { nextSources, changed };
}
