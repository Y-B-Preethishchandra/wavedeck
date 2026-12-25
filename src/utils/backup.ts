import type { EqualizerSettings } from "../types/equalizer";
import type { GuideSource } from "./iptv/guide";
import type { CustomEqualizerPreset, PlayHistoryEntry, SmartPlaylist } from "../types/music";
import type { PlaylistSource } from "./iptv/playlist";
import {
  type PlayerSettings,
  type ProgrammeReminder,
  isProgrammeReminder,
  isValidGuideSource,
  isValidPlaylistSource,
  parsePlayerSettings,
} from "../services/storage/iptvStorage";

export const BACKUP_SCHEMA_VERSION = 2;

export type AppSettingsBackup = {
  themePreference?: "system" | "light" | "dark";
  playerTheme?: "lime" | "violet" | "sunset" | "ocean";
  gaplessPlayback?: boolean;
  crossfadeSeconds?: number;
  crossfadeCurve?: "linear" | "equalPower";
  fadeOnPlayPause?: boolean;
  sleepTimerFadeOut?: boolean;
  replayGainEnabled?: boolean;
  audioRoutePreference?: "systemDefault" | "speaker" | "earpiece";
  skipIntervalSeconds?: 15 | 30;
  preservesPitch?: boolean;
  visualizerEnabled?: boolean;
  equalizerSettings?: EqualizerSettings & { preampDb?: number };
  aiEnabled?: boolean;
  autoEqEnabled?: boolean;
};

export type UnifiedAppBackup = {
  version: number;
  exportedAt: number;
  fromNewerVersion?: boolean;
  tracks?: unknown[];
  playlists?: unknown[];
  smartPlaylists?: SmartPlaylist[];
  customEqPresets?: CustomEqualizerPreset[];
  playHistory?: PlayHistoryEntry[];
  appSettings?: AppSettingsBackup;
  iptv?: {
    sources: PlaylistSource[];
    guides: GuideSource[];
    favoriteChannelIds: string[];
    settings: PlayerSettings;
    reminders: ProgrammeReminder[];
  };
};

function sanitizeExportSource<
  T extends { cachedContents?: string; cachedAt?: number; xtream?: PlaylistSource["xtream"] },
>(
  source: T,
  includeXtreamCredentials: boolean,
): T {
  const copy = { ...source };
  delete copy.cachedContents;
  delete copy.cachedAt;
  if (!includeXtreamCredentials && copy.xtream) {
    copy.xtream = {
      ...copy.xtream,
      password: "",
    };
  }
  return copy;
}

export function buildUnifiedBackupPayload({
  tracks,
  playlists,
  smartPlaylists,
  customEqPresets,
  playHistory,
  appSettings,
  iptv,
  includeXtreamCredentials = true,
}: {
  tracks: unknown[];
  playlists: unknown[];
  smartPlaylists: SmartPlaylist[];
  customEqPresets: CustomEqualizerPreset[];
  playHistory?: PlayHistoryEntry[];
  appSettings: AppSettingsBackup;
  iptv: {
    sources: PlaylistSource[];
    guides: GuideSource[];
    favoriteChannelIds: string[];
    settings: PlayerSettings;
    reminders: ProgrammeReminder[];
  };
  includeXtreamCredentials?: boolean;
}): UnifiedAppBackup {
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    tracks,
    playlists,
    smartPlaylists: smartPlaylists.filter((item) => !item.builtIn),
    customEqPresets,
    ...(playHistory && playHistory.length > 0 ? { playHistory } : {}),
    appSettings,
    iptv: {
      sources: iptv.sources.map((source) =>
        sanitizeExportSource(source, includeXtreamCredentials),
      ),
      guides: iptv.guides.map((guide) =>
        sanitizeExportSource(guide, includeXtreamCredentials),
      ),
      favoriteChannelIds: iptv.favoriteChannelIds,
      settings: iptv.settings,
      reminders: iptv.reminders,
    },
  };
}

export function parseUnifiedBackupPayload(rawText: string): UnifiedAppBackup {
  const parsed: unknown = JSON.parse(rawText);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Selected file is not a valid WaveDeck backup.");
  }
  const candidate = parsed as Record<string, unknown>;
  const rawVersion = candidate.version;
  const parsedVersion =
    typeof rawVersion === "number"
      ? rawVersion
      : typeof rawVersion === "string" && /^\d+$/.test(rawVersion.trim())
        ? Number(rawVersion.trim())
        : Number.NaN;
  if (!Number.isInteger(parsedVersion) || parsedVersion < 1) {
    throw new Error("Selected file has an unsupported WaveDeck backup version.");
  }

  let sanitizedIptv: UnifiedAppBackup["iptv"];
  if (candidate.iptv && typeof candidate.iptv === "object" && !Array.isArray(candidate.iptv)) {
    const rawIptv = candidate.iptv as Record<string, unknown>;
    sanitizedIptv = {
      sources: Array.isArray(rawIptv.sources)
        ? rawIptv.sources.filter(isValidPlaylistSource)
        : [],
      guides: Array.isArray(rawIptv.guides)
        ? rawIptv.guides.filter(isValidGuideSource)
        : [],
      favoriteChannelIds: Array.isArray(rawIptv.favoriteChannelIds)
        ? rawIptv.favoriteChannelIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [],
      settings: parsePlayerSettings(
        rawIptv.settings ? JSON.stringify(rawIptv.settings) : null,
      ),
      reminders: Array.isArray(rawIptv.reminders)
        ? rawIptv.reminders.filter(isProgrammeReminder)
        : [],
    };
  }

  return {
    version: parsedVersion,
    exportedAt:
      typeof candidate.exportedAt === "number" && Number.isFinite(candidate.exportedAt)
        ? candidate.exportedAt
        : Date.now(),
    ...(parsedVersion > BACKUP_SCHEMA_VERSION ? { fromNewerVersion: true } : {}),
    tracks: Array.isArray(candidate.tracks) ? candidate.tracks : [],
    playlists: Array.isArray(candidate.playlists) ? candidate.playlists : [],
    smartPlaylists: Array.isArray(candidate.smartPlaylists) ? candidate.smartPlaylists : [],
    customEqPresets: Array.isArray(candidate.customEqPresets) ? candidate.customEqPresets : [],
    playHistory: Array.isArray(candidate.playHistory)
      ? candidate.playHistory.filter(
          (entry): entry is PlayHistoryEntry =>
            typeof entry === "object" &&
            entry !== null &&
            typeof (entry as Partial<PlayHistoryEntry>).trackId === "string" &&
            typeof (entry as Partial<PlayHistoryEntry>).playedAt === "number" &&
            Number.isFinite((entry as Partial<PlayHistoryEntry>).playedAt),
        )
      : undefined,
    appSettings:
      candidate.appSettings && typeof candidate.appSettings === "object" && !Array.isArray(candidate.appSettings)
        ? (candidate.appSettings as AppSettingsBackup)
        : undefined,
    iptv: sanitizedIptv,
  };
}
