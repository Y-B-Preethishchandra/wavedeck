import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { type Playlist, type Track } from '../../types/music';
import {
  epochTime,
  errorMessage,
  isPickerCancelled,
  matchM3uLibraryEntryDetailed,
  monotonicWallTime,
  parseLocalDayTimestamp,
} from '../../utils/music/musicUtils';

interface UseMusicAnalyticsAndM3uParams {
  tracks: Track[];
  tracksRef: React.RefObject<Track[]>;
  playlistsRef: React.RefObject<Playlist[]>;
  isPickingSystemMediaRef: React.RefObject<boolean>;
  updateLibrary: (updater: (current: Track[]) => Track[]) => Promise<Track[]>;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  setNotice: (message: string) => void;
}

export function useMusicAnalyticsAndM3u({
  tracks,
  tracksRef,
  playlistsRef,
  isPickingSystemMediaRef,
  updateLibrary,
  updatePlaylists,
  setNotice,
}: UseMusicAnalyticsAndM3uParams) {
  const [analyticsRange, setAnalyticsRange] = useState<'all' | 'month' | 'week'>('all');
  const [nowEpochMs, setNowEpochMs] = useState(() => epochTime());

  useEffect(() => {
    const interval = setInterval(() => {
      setNowEpochMs(epochTime());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  const analyticsTracks = useMemo(() => {
    if (analyticsRange === 'all') return tracks;
    const cutoff =
      analyticsRange === 'week'
        ? nowEpochMs - 7 * 24 * 60 * 60_000
        : nowEpochMs - 30 * 24 * 60 * 60_000;
    const results: Track[] = [];
    for (const track of tracks) {
      let windowSeconds = 0;
      let hasDailyBuckets = false;
      for (const [day, seconds] of Object.entries(track.dailyListening ?? {})) {
        hasDailyBuckets = true;
        const timestamp = parseLocalDayTimestamp(day);
        if (timestamp !== null && timestamp + 86_400_000 > cutoff) {
          windowSeconds += seconds;
        }
      }
      if (windowSeconds > 0 || (track.lastPlayedAt ?? 0) >= cutoff) {
        results.push(
          hasDailyBuckets
            ? { ...track, listeningSeconds: windowSeconds }
            : track,
        );
      }
    }
    return results;
  }, [analyticsRange, nowEpochMs, tracks]);

  const dailyListeningBuckets = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const track of tracks) {
      for (const [day, seconds] of Object.entries(track.dailyListening ?? {})) {
        buckets.set(day, (buckets.get(day) ?? 0) + seconds);
      }
    }
    return [...buckets.entries()].sort(([first], [second]) => first.localeCompare(second));
  }, [tracks]);

  const listeningHistorySummary = useMemo(() => {
    const totals = { week: 0, month: 0 };
    const weekCutoff = nowEpochMs - 7 * 24 * 60 * 60_000;
    const monthCutoff = nowEpochMs - 30 * 24 * 60 * 60_000;
    for (const [day, seconds] of dailyListeningBuckets) {
      const timestamp = parseLocalDayTimestamp(day);
      if (timestamp === null) continue;
      if (timestamp + 86_400_000 > weekCutoff) totals.week += seconds;
      if (timestamp + 86_400_000 > monthCutoff) totals.month += seconds;
    }
    return totals;
  }, [dailyListeningBuckets, nowEpochMs]);

  const exportAnalytics = useCallback(async () => {
    const analytics = {
      range: analyticsRange,
      listeningSeconds: analyticsTracks.reduce(
        (total, track) => total + (track.listeningSeconds ?? 0),
        0,
      ),
      playCount: analyticsTracks.reduce(
        (total, track) => total + (track.playCount ?? 0),
        0,
      ),
      tracks: analyticsTracks.map((track) => ({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        playCount: track.playCount ?? 0,
        listeningSeconds: track.listeningSeconds ?? 0,
        dailyListening: track.dailyListening ?? {},
        lastPlayedAt: track.lastPlayedAt,
        firstPlayedAt: track.firstPlayedAt,
        completedCount: track.completedCount ?? 0,
        skippedCount: track.skippedCount ?? 0,
      })),
    };
    const content = JSON.stringify(analytics, null, 2);
    try {
      if (Platform.OS === 'web') {
        const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `wavedeck-analytics-${analyticsRange}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, `wavedeck-analytics-${analyticsRange}.json`);
        file.create({ overwrite: true, intermediates: true });
        await file.write(content);
        await File.preview(file);
      }
      setNotice('Listening analytics exported.');
    } catch (error) {
      setNotice(`Could not export analytics: ${errorMessage(error)}`);
    }
  }, [analyticsRange, analyticsTracks, setNotice]);

  const resetAnalytics = useCallback(() => {
    const reset = () => {
      void updateLibrary((currentTracks) =>
        currentTracks.map((track) => ({
          ...track,
          playCount: 0,
          listeningSeconds: 0,
          dailyListening: {},
          lastPlayedAt: undefined,
          firstPlayedAt: undefined,
          completedCount: 0,
          skippedCount: 0,
        })),
      )
        .then(() => setNotice('Listening analytics reset.'))
        .catch((error: unknown) => {
          setNotice(`Could not reset analytics: ${errorMessage(error)}`);
        });
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm('Reset all listening statistics?')) reset();
      return;
    }
    Alert.alert(
      'Reset listening statistics?',
      'This clears play counts, listening time, and last-played history on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: reset },
      ],
    );
  }, [setNotice, updateLibrary]);

  const exportM3u8 = useCallback(
    async (playlist?: Playlist) => {
      const exportedPlaylist = playlist ?? {
        id: 'library',
        name: 'WaveDeck Library',
        trackIds: tracks.map((track) => track.id),
        createdAt: monotonicWallTime(),
        updatedAt: monotonicWallTime(),
      };
      const lines = [
        '#EXTM3U',
        `#PLAYLIST:${exportedPlaylist.name}`,
        ...exportedPlaylist.trackIds
          .map((id) => tracks.find((track) => track.id === id))
          .filter((track): track is Track => Boolean(track))
          .flatMap((track) => [
            `#EXTINF:${Math.max(0, Math.round(track.duration ?? 0))},${track.artist} - ${track.title}`,
            track.sourceUri ?? track.uri,
          ]),
      ];
      const content = `${lines.join('\n')}\n`;
      try {
        if (Platform.OS === 'web') {
          const blob = new Blob([content], { type: 'audio/x-mpegurl;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `${exportedPlaylist.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'playlist'}.m3u8`;
          anchor.click();
          URL.revokeObjectURL(url);
        } else {
          const file = new File(
            Paths.cache,
            `${exportedPlaylist.name.replace(/[^a-z0-9]+/gi, '-') || 'playlist'}.m3u8`,
          );
          file.create({ overwrite: true, intermediates: true });
          await file.write(content);
          await File.preview(file);
        }
        setNotice(`Playlist exported: ${exportedPlaylist.name}`);
      } catch (error) {
        setNotice(`Could not export playlist: ${errorMessage(error)}`);
      }
    },
    [setNotice, tracks],
  );

  const importM3u8 = useCallback(async () => {
    try {
      isPickingSystemMediaRef.current = true;
      let result: DocumentPicker.DocumentPickerResult;
      try {
        result = await DocumentPicker.getDocumentAsync({
          type: ['audio/x-mpegurl', 'application/vnd.apple.mpegurl', 'text/plain', '*/*'],
          multiple: false,
          copyToCacheDirectory: true,
        });
      } finally {
        isPickingSystemMediaRef.current = false;
      }
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      const content =
        Platform.OS === 'web'
          ? asset.file
            ? await asset.file.text()
            : ''
          : await new File(asset.uri).text();
      if (!content) throw new Error('The playlist file is empty.');
      const playlistNameLine = content
        .split(/\r?\n/)
        .find((line) => line.startsWith('#PLAYLIST:'));
      const importedName = playlistNameLine?.replace('#PLAYLIST:', '').trim() || 'Imported playlist';
      const rawLines = content.split(/\r?\n/).map((line) => line.trim());
      const entries: { uri: string; extinfTitle?: string }[] = [];
      let pendingExtinfTitle: string | undefined;
      for (const rawLine of rawLines) {
        if (!rawLine) continue;
        if (rawLine.startsWith('#EXTINF:')) {
          const commaIndex = rawLine.indexOf(',');
          pendingExtinfTitle =
            commaIndex >= 0 ? rawLine.slice(commaIndex + 1).trim() || undefined : undefined;
          continue;
        }
        if (rawLine.startsWith('#')) continue;
        entries.push({ uri: rawLine, extinfTitle: pendingExtinfTitle });
        pendingExtinfTitle = undefined;
      }
      const matchedIds: string[] = [];
      const missing: string[] = [];
      const ambiguous: string[] = [];
      const duplicates: string[] = [];
      const unsupported: string[] = [];
      for (const entry of entries) {
        const res = matchM3uLibraryEntryDetailed(
          entry.uri,
          tracksRef.current,
          entry.extinfTitle,
        );
        if (res.track) {
          if (matchedIds.includes(res.track.id)) {
            duplicates.push(entry.uri);
          } else if (res.track.unavailable === true) {
            unsupported.push(entry.uri);
          } else {
            matchedIds.push(res.track.id);
          }
        } else if (res.matchType === 'ambiguous') {
          ambiguous.push(entry.uri);
        } else {
          missing.push(entry.uri);
        }
      }
      if (matchedIds.length === 0) {
        setNotice(
          `No library tracks matched this playlist.${missing.length ? ` ${missing.length} missing.` : ''}${
            ambiguous.length
              ? ` ${ambiguous.length} ambiguous filename match${ambiguous.length === 1 ? '' : 'es'} skipped (use JSON Library Backup for exact matches).`
              : ''
          }`,
        );
        return;
      }
      let finalName = importedName;
      let suffix = 2;
      while (
        playlistsRef.current.some(
          (playlist) => playlist.name.toLocaleLowerCase() === finalName.toLocaleLowerCase(),
        )
      ) {
        finalName = `${importedName} (${suffix})`;
        suffix += 1;
      }
      await updatePlaylists((currentPlaylists) => [
        ...currentPlaylists,
        {
          id: `playlist-m3u-${Date.now()}`,
          name: finalName,
          trackIds: matchedIds,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ]);
      setNotice(
        `Imported ${matchedIds.length} track${matchedIds.length === 1 ? '' : 's'}${missing.length ? `; ${missing.length} missing` : ''}${ambiguous.length ? `; ${ambiguous.length} ambiguous skipped` : ''}${duplicates.length ? `; ${duplicates.length} duplicate` : ''}${unsupported.length ? `; ${unsupported.length} unavailable/unsupported` : ''}.`,
      );
    } catch (error) {
      if (isPickerCancelled(error)) return;
      setNotice(`Could not import playlist: ${errorMessage(error)}`);
    }
  }, [isPickingSystemMediaRef, playlistsRef, setNotice, tracksRef, updatePlaylists]);

  return {
    analyticsRange,
    setAnalyticsRange,
    analyticsTracks,
    listeningHistorySummary,
    exportAnalytics,
    resetAnalytics,
    exportM3u8,
    importM3u8,
  };
}
