import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LoadedGuide, LoadedSource } from '../../constants/iptv';
import { type GuideSource, parseXmltv } from '../../utils/iptv/guide';
import type { PlaylistSource } from '../../utils/iptv/playlist';
import { loadPlaylist } from '../../utils/iptv/videoSource';
import {
  FAVORITES_KEY,
  GUIDES_KEY,
  isProgrammeReminder,
  migrateStoredData,
  type PlayerSettings,
  PLAYLISTS_KEY,
  type ProgrammeReminder,
  REMINDERS_KEY,
  SETTINGS_KEY,
  STORAGE_SCHEMA_KEY,
} from './iptvStorage';
import {
  cleanupOrphanPersistentChunks,
  readPersistentValue,
  writePersistentValue,
} from './persistentStorage';

export interface RestoredIptvState {
  restoredSources: PlaylistSource[];
  restoredGuides: GuideSource[];
  favoriteChannelIds: string[];
  normalizedSettings: PlayerSettings;
  cachedPlaylists: LoadedSource[];
  cachedGuides: LoadedGuide[];
  upcomingReminders: ProgrammeReminder[] | null;
  cacheFailures: string[];
  shouldAutoRefresh: boolean;
}

export async function restoreSavedIptvState(restoreVersion: number): Promise<RestoredIptvState> {
  const [playlists, guides, favorites, settings, schemaVersion, storedReminders] = await Promise.all([
    readPersistentValue(AsyncStorage, PLAYLISTS_KEY),
    readPersistentValue(AsyncStorage, GUIDES_KEY),
    readPersistentValue(AsyncStorage, FAVORITES_KEY),
    AsyncStorage.getItem(SETTINGS_KEY),
    AsyncStorage.getItem(STORAGE_SCHEMA_KEY),
    readPersistentValue(AsyncStorage, REMINDERS_KEY),
  ]);
  await cleanupOrphanPersistentChunks(AsyncStorage, [
    PLAYLISTS_KEY,
    GUIDES_KEY,
    FAVORITES_KEY,
  ]).catch(() => undefined);

  const migrated = migrateStoredData({
    [PLAYLISTS_KEY]: playlists,
    [GUIDES_KEY]: guides,
    [FAVORITES_KEY]: favorites,
    [SETTINGS_KEY]: settings,
    [STORAGE_SCHEMA_KEY]: schemaVersion,
  });

  const migrationFailures: string[] = [];
  for (const [key, value] of Object.entries(migrated.writes)) {
    try {
      await writePersistentValue(AsyncStorage, key, value);
    } catch {
      migrationFailures.push('Could not save migrated data.');
    }
  }

  const restoredSources = migrated.sources;
  const restoredGuides = migrated.guides;
  const restoredSettings = migrated.settings;
  const cachedPlaylists: LoadedSource[] = [];
  const cachedGuides: LoadedGuide[] = [];
  const cacheFailures: string[] = migrationFailures;

  const cachedPlaylistResults = await Promise.allSettled(
    restoredSources.map((source) => {
      const contents = source.contents ?? source.cachedContents;
      return contents === undefined ? Promise.resolve(null) : loadPlaylist(source);
    }),
  );
  for (let index = 0; index < cachedPlaylistResults.length; index += 1) {
    const result = cachedPlaylistResults[index];
    const source = restoredSources[index];
    if (result.status === 'fulfilled') {
      if (result.value) cachedPlaylists.push(result.value);
    } else {
      const cacheError = result.reason;
      cacheFailures.push(
        cacheError instanceof Error
          ? `Saved playlist "${source.name}" could not be loaded: ${cacheError.message}`
          : `Saved playlist "${source.name}" could not be loaded.`,
      );
    }
  }

  for (const source of restoredGuides) {
    const contents = source.contents ?? source.cachedContents;
    if (contents === undefined) continue;
    try {
      cachedGuides.push({
        source,
        ...parseXmltv(contents, source.id),
      });
    } catch (cacheError) {
      cacheFailures.push(
        cacheError instanceof Error
          ? `Saved guide "${source.name}" could not be loaded: ${cacheError.message}`
          : `Saved guide "${source.name}" could not be loaded.`,
      );
    }
  }

  const lockedSourceSetOnStartup = restoredSettings.parentalPinHash
    ? new Set(restoredSettings.lockedSourceIds ?? [])
    : new Set<string>();
  const lockedGroupSetOnStartup = restoredSettings.parentalPinHash
    ? new Set(
        (restoredSettings.lockedGroupKeys ?? []).map((group) => group.toLocaleLowerCase()),
      )
    : new Set<string>();
  const restoredLoadedChannelIds = new Set(
    cachedPlaylists.flatMap((loaded) =>
      loaded.channels
        .filter(
          (channel) =>
            !lockedSourceSetOnStartup.has(channel.sourceId) &&
            (!channel.group || !lockedGroupSetOnStartup.has(channel.group.toLocaleLowerCase())),
        )
        .map((channel) => channel.id),
    ),
  );

  const normalizedSettings: PlayerSettings = {
    ...restoredSettings,
    activeSourceId:
      restoredSettings.activeSourceId === 'all' ||
      restoredSources.some((source) => source.id === restoredSettings.activeSourceId)
        ? restoredSettings.activeSourceId
        : 'all',
    selectedChannelId:
      restoredSettings.selectedChannelId &&
      restoredLoadedChannelIds.has(restoredSettings.selectedChannelId)
        ? restoredSettings.selectedChannelId
        : null,
  };

  let upcomingReminders: ProgrammeReminder[] | null = null;
  if (storedReminders) {
    try {
      const parsedReminders: unknown = JSON.parse(storedReminders);
      if (Array.isArray(parsedReminders)) {
        upcomingReminders = parsedReminders
          .filter(isProgrammeReminder)
          .filter((item) => item.start > Date.now() - 60_000);
      }
    } catch {
      // Corrupt reminders should not block playlist restoration.
    }
  }

  const intervalHours = normalizedSettings.autoRefreshIntervalHours ?? 0;
  const hasUncachedRemoteSources =
    restoredSources.some(
      (source) =>
        (source.url || source.xtream) &&
        source.contents === undefined &&
        source.cachedContents === undefined,
    ) ||
    restoredGuides.some(
      (source) =>
        source.url &&
        source.contents === undefined &&
        source.cachedContents === undefined,
    );
  const shouldAutoRefresh =
    intervalHours === 0 ||
    (restoreVersion > 0 && hasUncachedRemoteSources) ||
    (intervalHours > 0 &&
      Date.now() - (normalizedSettings.lastRefreshedAt ?? 0) >= intervalHours * 3_600_000);

  return {
    restoredSources,
    restoredGuides,
    favoriteChannelIds: migrated.favoriteChannelIds,
    normalizedSettings,
    cachedPlaylists,
    cachedGuides,
    upcomingReminders,
    cacheFailures,
    shouldAutoRefresh,
  };
}
