import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { Appearance, Platform } from 'react-native';
import { triggerWebBlobDownload } from '../platformCompat';
import { EQUALIZER_BANDS, isEqualizerSettings } from '../../components/music/equalizer/EqualizerSheet';
import { type PlayerThemeId } from '../../constants/music';
import { type ThemeMode } from '../../constants/theme';
import {
  MUSIC_AI_AUTO_EQ_KEY,
  MUSIC_AI_ENABLED_KEY,
} from '../../services/musicAi/musicAi';
import {
  FAVORITES_KEY as IPTV_FAVORITES_KEY,
  GUIDES_KEY as IPTV_GUIDES_KEY,
  PLAYLISTS_KEY as IPTV_PLAYLISTS_KEY,
  REMINDERS_KEY as IPTV_REMINDERS_KEY,
  SETTINGS_KEY as IPTV_SETTINGS_KEY,
  isProgrammeReminder,
  parsePlayerSettings,
  type PlayerSettings,
} from '../../services/storage/iptvStorage';
import { readPersistentValue, writePersistentValue } from '../../services/storage/persistentStorage';
import { type EqualizerSettings } from '../../types/equalizer';
import {
  type CustomEqualizerPreset,
  type PlayHistoryEntry,
  type Playlist,
  type SmartPlaylist,
  type Track,
} from '../../types/music';
import { buildUnifiedBackupPayload, type UnifiedAppBackup } from '../../utils/backup';
import { type GuideSource } from '../iptv/guide';
import { type PlaylistSource } from '../iptv/playlist';
import {
  isPlaylist,
  isTrackBookmark,
  sanitizeMetadataOverrides,
  syncTrackMetadataRecord,
} from './musicUtils';
import { isSmartPlaylist } from './smartPlaylists';

function safeParseArray<T = unknown>(raw: string | null): T[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function finiteNonNeg(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export interface BackupExportContext {
  tracks: Track[];
  playlists: Playlist[];
  smartPlaylists: SmartPlaylist[];
  customEqPresets: CustomEqualizerPreset[];
  playHistory?: PlayHistoryEntry[];
  theme: ThemeMode;
  playerTheme: PlayerThemeId;
  gaplessPlayback: boolean;
  crossfadeSeconds: number;
  crossfadeCurve?: 'linear' | 'equalPower';
  fadeOnPlayPause?: boolean;
  sleepTimerFadeOut?: boolean;
  replayGainEnabled: boolean;
  audioRoutePreference: 'systemDefault' | 'speaker' | 'earpiece';
  skipIntervalSeconds: 15 | 30;
  preservesPitch?: boolean;
  visualizerEnabled: boolean;
  equalizerSettings: EqualizerSettings;
  aiEnabled: boolean;
  autoEqEnabled?: boolean;
}

export interface PreparedBackupSnapshot {
  hasXtreamPassword: boolean;
  createBackupJson: (includeXtreamCredentials: boolean) => string;
}

/** Reads IPTV storage slices and prepares unified backup JSON serialization. */
export async function prepareUnifiedBackupExport(
  context: BackupExportContext,
): Promise<PreparedBackupSnapshot> {
  const [rawSources, rawGuides, rawFavorites, rawIptvSettings, rawReminders] = await Promise.all([
    readPersistentValue(AsyncStorage, IPTV_PLAYLISTS_KEY),
    readPersistentValue(AsyncStorage, IPTV_GUIDES_KEY),
    AsyncStorage.getItem(IPTV_FAVORITES_KEY),
    AsyncStorage.getItem(IPTV_SETTINGS_KEY),
    AsyncStorage.getItem(IPTV_REMINDERS_KEY),
  ]);
  const parsedSources = safeParseArray<PlaylistSource>(rawSources);
  const hasXtreamPassword = parsedSources.some(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { xtream?: { password?: unknown } }).xtream?.password === 'string' &&
      ((item as { xtream?: { password?: string } }).xtream?.password?.length ?? 0) > 0,
  );
  const parsedGuides = safeParseArray<GuideSource>(rawGuides);
  const favoriteChannelIds = safeParseArray(rawFavorites).filter(
    (id): id is string => typeof id === 'string',
  );
  const iptvSettings = parsePlayerSettings(rawIptvSettings);
  const reminders = safeParseArray(rawReminders).filter(isProgrammeReminder);

  const createBackupJson = (includeXtreamCredentials: boolean) => {
    const backup = buildUnifiedBackupPayload({
      tracks: context.tracks.map((track) => ({
        id: track.id,
        sourceUri: track.sourceUri,
        fileName: track.fileName,
        favorite: track.favorite === true,
        rememberPosition: track.rememberPosition === true,
        resumePosition: track.resumePosition,
        bookmarks: track.bookmarks ?? [],
        replayGainDb: track.replayGainDb,
        metadataOverrides: track.metadataOverrides,
        ...(track.aiTags?.length ? { aiTags: track.aiTags } : {}),
        ...(track.aiProfile ? { aiProfile: track.aiProfile } : {}),
        ...(track.aiAnalyzedAt !== undefined ? { aiAnalyzedAt: track.aiAnalyzedAt } : {}),
        ...(track.aiAnalysisVersion !== undefined
          ? { aiAnalysisVersion: track.aiAnalysisVersion }
          : {}),
        playCount: track.playCount ?? 0,
        listeningSeconds: track.listeningSeconds ?? 0,
        dailyListening: track.dailyListening ?? {},
        completedCount: track.completedCount ?? 0,
        skippedCount: track.skippedCount ?? 0,
        firstPlayedAt: track.firstPlayedAt,
        lastPlayedAt: track.lastPlayedAt,
      })),
      playlists: context.playlists
        .filter((playlist) => !playlist.generatedByAi)
        .map((playlist) => ({
          id: playlist.id,
          name: playlist.name,
          trackIds: playlist.trackIds,
          createdAt: playlist.createdAt,
          updatedAt: playlist.updatedAt,
        })),
      smartPlaylists: context.smartPlaylists,
      customEqPresets: context.customEqPresets,
      playHistory: context.playHistory,
      appSettings: {
        themePreference: context.theme,
        playerTheme: context.playerTheme,
        gaplessPlayback: context.gaplessPlayback,
        crossfadeSeconds: context.crossfadeSeconds,
        crossfadeCurve: context.crossfadeCurve,
        fadeOnPlayPause: context.fadeOnPlayPause,
        sleepTimerFadeOut: context.sleepTimerFadeOut,
        replayGainEnabled: context.replayGainEnabled,
        audioRoutePreference: context.audioRoutePreference,
        skipIntervalSeconds: context.skipIntervalSeconds,
        preservesPitch: context.preservesPitch,
        visualizerEnabled: context.visualizerEnabled,
        equalizerSettings: context.equalizerSettings,
        aiEnabled: context.aiEnabled,
        ...(context.autoEqEnabled !== undefined ? { autoEqEnabled: context.autoEqEnabled } : {}),
      },
      iptv: {
        sources: parsedSources,
        guides: parsedGuides,
        favoriteChannelIds,
        settings: iptvSettings,
        reminders,
      },
      includeXtreamCredentials,
    });
    return JSON.stringify(backup, null, 2);
  };

  return { hasXtreamPassword, createBackupJson };
}

/** Saves or previews exported JSON backup content on web and native platforms. */
export async function shareJsonBackupFile(content: string, fileName: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    triggerWebBlobDownload(blob, fileName);
    return;
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true, intermediates: true });
  await file.write(content);
  await File.preview(file);
}

/** Merges backed-up track state, overrides, bookmarks, and stats into existing library tracks. */
export function mergeTracksFromBackup(
  currentTracks: Track[],
  backedTracks: unknown[],
): { updatedTracks: Track[]; matchedTracksCount: number; remappedTrackId: Map<string, string> } {
  const byId = new Map(currentTracks.map((track) => [track.id, track]));
  const bySourceUri = new Map<string, Track>();
  const byFileName = new Map<string, Track>();
  for (const track of currentTracks) {
    if (track.sourceUri) bySourceUri.set(track.sourceUri, track);
    byFileName.set(track.fileName.toLocaleLowerCase(), track);
  }

  let matchedTracksCount = 0;
  const remappedTrackId = new Map<string, string>();
  const updatesById = new Map<string, Track>();

  for (const rawEntry of backedTracks) {
    if (typeof rawEntry !== 'object' || rawEntry === null) continue;
    const entry = rawEntry as Record<string, unknown>;
    const backedId = typeof entry.id === 'string' ? entry.id : '';
    const backedSource = typeof entry.sourceUri === 'string' ? entry.sourceUri : '';
    const backedFile = typeof entry.fileName === 'string' ? entry.fileName.toLocaleLowerCase() : '';
    const target =
      (backedId && byId.get(backedId)) ||
      (backedSource && bySourceUri.get(backedSource)) ||
      (backedFile && byFileName.get(backedFile));
    if (!target) continue;

    matchedTracksCount += 1;
    if (backedId) remappedTrackId.set(backedId, target.id);

    const backedBookmarks = Array.isArray(entry.bookmarks)
      ? entry.bookmarks.filter(isTrackBookmark)
      : [];
    const mergedBookmarks = [...(target.bookmarks ?? [])];
    for (const bm of backedBookmarks) {
      if (
        !mergedBookmarks.some(
          (existing) => existing.id === bm.id || Math.abs(existing.position - bm.position) < 0.5,
        )
      ) {
        mergedBookmarks.push(bm);
      }
    }
    mergedBookmarks.sort((first, second) => first.position - second.position);

    const mergedDailyListening: Record<string, number> = { ...(target.dailyListening ?? {}) };
    if (typeof entry.dailyListening === 'object' && entry.dailyListening !== null) {
      for (const [day, seconds] of Object.entries(entry.dailyListening as Record<string, unknown>)) {
        if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0) {
          mergedDailyListening[day] = Math.max(mergedDailyListening[day] ?? 0, seconds);
        }
      }
    }

    const overrides = sanitizeMetadataOverrides(entry.metadataOverrides);
    const backedFirstPlayed = finiteNonNeg(entry.firstPlayedAt);
    const backedLastPlayed = finiteNonNeg(entry.lastPlayedAt);
    const backedResume = finiteNonNeg(entry.resumePosition);

    const mergedOverrides = overrides ?? target.metadataOverrides;
    const syncedMetadata = mergedOverrides
      ? syncTrackMetadataRecord(target.metadata, mergedOverrides)
      : target.metadata;

    updatesById.set(target.id, {
      ...target,
      favorite: typeof entry.favorite === 'boolean' ? entry.favorite : target.favorite,
      rememberPosition:
        typeof entry.rememberPosition === 'boolean'
          ? entry.rememberPosition
          : target.rememberPosition,
      resumePosition: backedResume ?? target.resumePosition,
      bookmarks: mergedBookmarks.length > 0 ? mergedBookmarks : undefined,
      replayGainDb:
        typeof entry.replayGainDb === 'number' &&
        Number.isFinite(entry.replayGainDb) &&
        entry.replayGainDb >= -30 &&
        entry.replayGainDb <= 24
          ? entry.replayGainDb
          : target.replayGainDb,
      ...(Array.isArray(entry.aiTags) && target.aiTags === undefined
        ? { aiTags: entry.aiTags as Track['aiTags'] }
        : {}),
      ...(entry.aiProfile && typeof entry.aiProfile === 'object' && !target.aiProfile
        ? { aiProfile: entry.aiProfile as Track['aiProfile'] }
        : {}),
      ...(finiteNonNeg(entry.aiAnalyzedAt) !== undefined && target.aiAnalyzedAt === undefined
        ? { aiAnalyzedAt: finiteNonNeg(entry.aiAnalyzedAt) }
        : {}),
      ...(finiteNonNeg(entry.aiAnalysisVersion) !== undefined && target.aiAnalysisVersion === undefined
        ? { aiAnalysisVersion: finiteNonNeg(entry.aiAnalysisVersion) }
        : {}),
      metadata: syncedMetadata,
      metadataOverrides: mergedOverrides,
      title: overrides?.title?.trim() || target.title,
      artist: overrides?.artist?.trim() || target.artist,
      album: overrides?.album ?? target.album,
      albumArtist: overrides?.albumArtist ?? target.albumArtist,
      composer: overrides?.composer ?? target.composer,
      genre: overrides?.genre ?? target.genre,
      year: overrides?.year ?? target.year,
      bpm: overrides?.bpm ?? target.bpm,
      trackNumber: overrides?.trackNumber ?? target.trackNumber,
      discNumber: overrides?.discNumber ?? target.discNumber,
      comments: overrides?.comments ?? target.comments,
      playCount: Math.max(target.playCount ?? 0, finiteNonNeg(entry.playCount) ?? 0),
      listeningSeconds: Math.max(
        target.listeningSeconds ?? 0,
        finiteNonNeg(entry.listeningSeconds) ?? 0,
      ),
      completedCount: Math.max(target.completedCount ?? 0, finiteNonNeg(entry.completedCount) ?? 0),
      skippedCount: Math.max(target.skippedCount ?? 0, finiteNonNeg(entry.skippedCount) ?? 0),
      dailyListening:
        Object.keys(mergedDailyListening).length > 0 ? mergedDailyListening : undefined,
      firstPlayedAt:
        target.firstPlayedAt !== undefined && backedFirstPlayed !== undefined
          ? Math.min(target.firstPlayedAt, backedFirstPlayed)
          : target.firstPlayedAt ?? backedFirstPlayed,
      lastPlayedAt:
        target.lastPlayedAt !== undefined && backedLastPlayed !== undefined
          ? Math.max(target.lastPlayedAt, backedLastPlayed)
          : target.lastPlayedAt ?? backedLastPlayed,
    });
  }

  return {
    updatedTracks: currentTracks.map((track) => updatesById.get(track.id) ?? track),
    matchedTracksCount,
    remappedTrackId,
  };
}

export interface RestoreBackupCallbacks {
  updateLibrary: (updater: (current: Track[]) => Track[]) => Promise<Track[]>;
  syncActiveTrackSnapshots: (tracks: Track[]) => void;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  setSmartPlaylists: React.Dispatch<React.SetStateAction<SmartPlaylist[]>>;
  setCustomEqPresets: React.Dispatch<React.SetStateAction<CustomEqualizerPreset[]>>;
  setPlayHistory?: React.Dispatch<React.SetStateAction<PlayHistoryEntry[]>>;
  setTheme: (theme: ThemeMode) => void;
  setPlayerTheme: (theme: PlayerThemeId) => void;
  setGaplessPlayback: (val: boolean) => void;
  setCrossfadeSeconds: (val: number) => void;
  setCrossfadeCurve?: (val: 'linear' | 'equalPower') => void;
  setFadeOnPlayPause?: (val: boolean) => void;
  setSleepTimerFadeOut?: (val: boolean) => void;
  setReplayGainEnabled: (val: boolean) => void;
  setAudioRoutePreference: (val: 'systemDefault' | 'speaker' | 'earpiece') => void;
  setSkipIntervalSeconds: (val: 15 | 30) => void;
  setPreservesPitch?: (val: boolean) => void;
  setVisualizerEnabled: (val: boolean) => void;
  applyEqualizerSettings: (settings: EqualizerSettings) => void;
  setAiEnabled: (val: boolean) => void;
  setAutoEqEnabled?: (val: boolean) => void;
  setIptvSettings: (settings: PlayerSettings) => void;
  onIptvRestored: () => void;
}

/** Applies a parsed unified backup payload to Music library, playlists, settings, and IPTV storage. */
export async function applyUnifiedBackupPayload(
  backup: UnifiedAppBackup,
  callbacks: RestoreBackupCallbacks,
): Promise<{ matchedTracksCount: number; restoredPlaylistsCount: number; iptvRestored: boolean }> {
  let matchedTracksCount = 0;
  let remappedTrackId = new Map<string, string>();
  const updatedTracks = await callbacks.updateLibrary((currentTracks) => {
    const merged = mergeTracksFromBackup(currentTracks, backup.tracks ?? []);
    matchedTracksCount = merged.matchedTracksCount;
    remappedTrackId = merged.remappedTrackId;
    return merged.updatedTracks;
  });
  callbacks.syncActiveTrackSnapshots(updatedTracks);
  const availableTrackIds = new Set(updatedTracks.map((track) => track.id));

  let restoredPlaylistsCount = 0;
  if (Array.isArray(backup.playlists)) {
    await callbacks.updatePlaylists((currentPlaylists) => {
      const existingNames = new Set(
        currentPlaylists.map((playlist) => playlist.name.toLocaleLowerCase()),
      );
      const additions: Playlist[] = [];
      for (const rawPlaylist of backup.playlists ?? []) {
        if (!isPlaylist(rawPlaylist)) continue;
        const mappedIds = rawPlaylist.trackIds
          .map((id) => remappedTrackId.get(id) ?? id)
          .filter((id) => availableTrackIds.has(id));
        if (existingNames.has(rawPlaylist.name.toLocaleLowerCase())) continue;
        existingNames.add(rawPlaylist.name.toLocaleLowerCase());
        additions.push({
          ...rawPlaylist,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          trackIds: mappedIds,
          generatedByAi: false,
        });
        restoredPlaylistsCount += 1;
      }
      return additions.length > 0 ? [...currentPlaylists, ...additions] : currentPlaylists;
    });
  }

  if (Array.isArray(backup.smartPlaylists)) {
    const validSmart = backup.smartPlaylists.filter(isSmartPlaylist);
    if (validSmart.length > 0) {
      callbacks.setSmartPlaylists((current) => {
        const seen = new Set(current.map((sp) => sp.name.toLocaleLowerCase()));
        const additions = validSmart.filter((sp) => !seen.has(sp.name.toLocaleLowerCase()));
        return additions.length > 0 ? [...current, ...additions] : current;
      });
    }
  }

  if (Array.isArray(backup.customEqPresets)) {
    const validEq = backup.customEqPresets.filter((item): item is CustomEqualizerPreset => {
      if (typeof item !== 'object' || item === null) return false;
      const candidate = item as Partial<CustomEqualizerPreset>;
      return (
        typeof candidate.id === 'string' &&
        typeof candidate.name === 'string' &&
        Array.isArray(candidate.bands) &&
        candidate.bands.length === EQUALIZER_BANDS.length &&
        candidate.bands.every((b) => typeof b === 'number' && Number.isFinite(b) && b >= -12 && b <= 12) &&
        (candidate.preampDb === undefined ||
          (typeof candidate.preampDb === 'number' &&
            Number.isFinite(candidate.preampDb) &&
            candidate.preampDb >= -12 &&
            candidate.preampDb <= 12)) &&
        (candidate.routeName === undefined || typeof candidate.routeName === 'string')
      );
    });
    if (validEq.length > 0) {
      callbacks.setCustomEqPresets((current) => {
        const seen = new Set(current.map((p) => p.name.toLocaleLowerCase()));
        const merged = [...current];
        for (const preset of validEq) {
          if (!seen.has(preset.name.toLocaleLowerCase())) {
            seen.add(preset.name.toLocaleLowerCase());
            merged.push(preset);
          }
        }
        return merged;
      });
    }
  }

  if (backup.appSettings) {
    const app = backup.appSettings;
    if (app.themePreference === 'light' || app.themePreference === 'dark') {
      callbacks.setTheme(app.themePreference);
    } else if (app.themePreference === 'system') {
      callbacks.setTheme(Appearance.getColorScheme() === 'light' ? 'light' : 'dark');
    }
    if (
      app.playerTheme === 'lime' ||
      app.playerTheme === 'violet' ||
      app.playerTheme === 'sunset' ||
      app.playerTheme === 'ocean'
    ) {
      callbacks.setPlayerTheme(app.playerTheme);
    }
    if (typeof app.gaplessPlayback === 'boolean') callbacks.setGaplessPlayback(app.gaplessPlayback);
    if (typeof app.crossfadeSeconds === 'number' && [0, 3, 6, 9].includes(app.crossfadeSeconds)) {
      callbacks.setCrossfadeSeconds(app.crossfadeSeconds);
    }
    if (
      callbacks.setCrossfadeCurve &&
      (app.crossfadeCurve === 'linear' || app.crossfadeCurve === 'equalPower')
    ) {
      callbacks.setCrossfadeCurve(app.crossfadeCurve);
    }
    if (callbacks.setFadeOnPlayPause && typeof app.fadeOnPlayPause === 'boolean') {
      callbacks.setFadeOnPlayPause(app.fadeOnPlayPause);
    }
    if (callbacks.setSleepTimerFadeOut && typeof app.sleepTimerFadeOut === 'boolean') {
      callbacks.setSleepTimerFadeOut(app.sleepTimerFadeOut);
    }
    if (typeof app.replayGainEnabled === 'boolean') {
      callbacks.setReplayGainEnabled(app.replayGainEnabled);
    }
    if (
      app.audioRoutePreference === 'systemDefault' ||
      app.audioRoutePreference === 'speaker' ||
      app.audioRoutePreference === 'earpiece'
    ) {
      callbacks.setAudioRoutePreference(app.audioRoutePreference);
    }
    if (app.skipIntervalSeconds === 15 || app.skipIntervalSeconds === 30) {
      callbacks.setSkipIntervalSeconds(app.skipIntervalSeconds);
    }
    if (callbacks.setPreservesPitch && typeof app.preservesPitch === 'boolean') {
      callbacks.setPreservesPitch(app.preservesPitch);
    }
    if (typeof app.visualizerEnabled === 'boolean') {
      callbacks.setVisualizerEnabled(app.visualizerEnabled);
    }
    if (app.equalizerSettings && isEqualizerSettings(app.equalizerSettings)) {
      callbacks.applyEqualizerSettings(app.equalizerSettings);
    }
    if (typeof app.aiEnabled === 'boolean') {
      callbacks.setAiEnabled(app.aiEnabled);
      await AsyncStorage.setItem(MUSIC_AI_ENABLED_KEY, app.aiEnabled ? 'true' : 'false');
    }
    if (typeof app.autoEqEnabled === 'boolean') {
      callbacks.setAutoEqEnabled?.(app.autoEqEnabled);
      await AsyncStorage.setItem(MUSIC_AI_AUTO_EQ_KEY, app.autoEqEnabled ? 'true' : 'false');
    }
  }

  if (callbacks.setPlayHistory && Array.isArray(backup.playHistory) && backup.playHistory.length > 0) {
    const validEntries = backup.playHistory
      .map((entry) => ({
        trackId: remappedTrackId.get(entry.trackId) ?? entry.trackId,
        playedAt: entry.playedAt,
      }))
      .filter((entry) => availableTrackIds.has(entry.trackId));
    if (validEntries.length > 0) {
      callbacks.setPlayHistory((current) => {
        const seen = new Set(current.map((item) => `${item.trackId}:${item.playedAt}`));
        const merged = [...current];
        for (const entry of validEntries) {
          const key = `${entry.trackId}:${entry.playedAt}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(entry);
          }
        }
        return merged.sort((a, b) => b.playedAt - a.playedAt).slice(0, 200);
      });
    }
  }

  let iptvRestored = false;
  if (backup.iptv) {
    await Promise.all([
      writePersistentValue(AsyncStorage, IPTV_PLAYLISTS_KEY, JSON.stringify(backup.iptv.sources)),
      writePersistentValue(AsyncStorage, IPTV_GUIDES_KEY, JSON.stringify(backup.iptv.guides)),
      AsyncStorage.setItem(IPTV_FAVORITES_KEY, JSON.stringify(backup.iptv.favoriteChannelIds)),
      AsyncStorage.setItem(IPTV_SETTINGS_KEY, JSON.stringify(backup.iptv.settings)),
      AsyncStorage.setItem(IPTV_REMINDERS_KEY, JSON.stringify(backup.iptv.reminders)),
    ]);
    callbacks.setIptvSettings(backup.iptv.settings);
    callbacks.onIptvRestored();
    iptvRestored = true;
  }

  return { matchedTracksCount, restoredPlaylistsCount, iptvRestored };
}
