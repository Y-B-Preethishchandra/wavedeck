import type { EqualizerSettings } from "../EqualizerSheet";
import type { GuideSource } from "./guide";
import type { CustomEqualizerPreset, SmartPlaylist } from "./musicTypes";
import type { PlaylistSource } from "./playlist";
import {
  type PlayerSettings,
  type ProgrammeReminder,
  isProgrammeReminder,
  parsePlayerSettings,
} from "./storage";

export const BACKUP_SCHEMA_VERSION = 2;

export type AppSettingsBackup = {
  themePreference?: "system" | "light" | "dark";
  playerTheme?: "lime" | "violet" | "sunset" | "ocean";
  gaplessPlayback?: boolean;
  crossfadeSeconds?: number;
  replayGainEnabled?: boolean;
  audioRoutePreference?: "systemDefault" | "speaker" | "earpiece";
  skipIntervalSeconds?: 15 | 30;
  visualizerEnabled?: boolean;
  equalizerSettings?: EqualizerSettings & { preampDb?: number };
  aiEnabled?: boolean;
};

export type UnifiedAppBackup = {
  version: 1 | 2;
  exportedAt: number;
  tracks?: unknown[];
  playlists?: unknown[];
  smartPlaylists?: SmartPlaylist[];
  customEqPresets?: CustomEqualizerPreset[];
  appSettings?: AppSettingsBackup;
  iptv?: {
    sources: PlaylistSource[];
    guides: GuideSource[];
    favoriteChannelIds: string[];
    settings: PlayerSettings;
    reminders: ProgrammeReminder[];
  };
};

function stripCachedMediaSource<T extends { cachedContents?: string; cachedAt?: number }>(
  source: T,
): T {
  const copy = { ...source };
  delete copy.cachedContents;
  delete copy.cachedAt;
  return copy;
}

export function buildUnifiedBackupPayload({
  tracks,
  playlists,
  smartPlaylists,
  customEqPresets,
  appSettings,
  iptv,
}: {
  tracks: unknown[];
  playlists: unknown[];
  smartPlaylists: SmartPlaylist[];
  customEqPresets: CustomEqualizerPreset[];
  appSettings: AppSettingsBackup;
  iptv: {
    sources: PlaylistSource[];
    guides: GuideSource[];
    favoriteChannelIds: string[];
    settings: PlayerSettings;
    reminders: ProgrammeReminder[];
  };
}): UnifiedAppBackup {
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    tracks,
    playlists,
    smartPlaylists: smartPlaylists.filter((item) => !item.builtIn),
    customEqPresets,
    appSettings,
    iptv: {
      sources: iptv.sources.map(stripCachedMediaSource),
      guides: iptv.guides.map(stripCachedMediaSource),
      favoriteChannelIds: iptv.favoriteChannelIds,
      settings: iptv.settings,
      reminders: iptv.reminders,
    },
  };
}

export function parseUnifiedBackupPayload(rawText: string): UnifiedAppBackup {
  const parsed: unknown = JSON.parse(rawText);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Selected file is not a valid WaveDeck backup.");
  }
  const candidate = parsed as Partial<UnifiedAppBackup>;
  if (candidate.version !== 1 && candidate.version !== 2) {
    throw new Error("Selected file has an unsupported WaveDeck backup version.");
  }

  let sanitizedIptv: UnifiedAppBackup["iptv"];
  if (candidate.iptv && typeof candidate.iptv === "object") {
    const rawIptv = candidate.iptv as Record<string, unknown>;
    const validMediaEntry = (item: unknown): item is PlaylistSource =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as { id?: unknown }).id === "string" &&
      typeof (item as { name?: unknown }).name === "string";
    sanitizedIptv = {
      sources: Array.isArray(rawIptv.sources) ? rawIptv.sources.filter(validMediaEntry) : [],
      guides: Array.isArray(rawIptv.guides) ? rawIptv.guides.filter(validMediaEntry) : [],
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
    version: candidate.version,
    exportedAt: typeof candidate.exportedAt === "number" ? candidate.exportedAt : Date.now(),
    tracks: Array.isArray(candidate.tracks) ? candidate.tracks : [],
    playlists: Array.isArray(candidate.playlists) ? candidate.playlists : [],
    smartPlaylists: Array.isArray(candidate.smartPlaylists) ? candidate.smartPlaylists : [],
    customEqPresets: Array.isArray(candidate.customEqPresets) ? candidate.customEqPresets : [],
    appSettings:
      candidate.appSettings && typeof candidate.appSettings === "object"
        ? candidate.appSettings
        : undefined,
    iptv: sanitizedIptv,
  };
}
