import { useCallback, useMemo, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { type BatchTagDraft } from '../../components/music/modals/BatchMetadataModal';
import {
  type Playlist,
  type SmartPlaylist,
  type SmartPlaylistRule,
  type SmartPlaylistSortBy,
  type Track,
} from '../../types/music';
import {
  errorMessage,
  sanitizeMetadataOverrides,
  syncTrackMetadataRecord,
} from '../../utils/music/musicUtils';
import {
  duplicateSmartPlaylistAsCustom,
  SMART_PLAYLIST_FIELDS,
} from '../../utils/music/smartPlaylists';
import {
  applyBatchTagCleanup,
  type BatchTagCleanupAction,
} from '../../utils/music/tagCleanup';
import { cleanupRemovedTracksFiles } from '../../utils/music/trackFileCleanup';

interface UseMusicBatchAndSmartPlaylistsParams {
  tracks: Track[];
  setSmartPlaylists: React.Dispatch<React.SetStateAction<SmartPlaylist[]>>;
  dropFolderUri: string | null;
  currentTrackRef: React.RefObject<Track | null>;
  incomingTrackRef: React.RefObject<Track | null>;
  playbackQueueRef: React.RefObject<Track[]>;
  updateLibrary: (updater: (current: Track[]) => Track[]) => Promise<Track[]>;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  syncActiveTrackSnapshots: (tracks: Track[]) => void;
  addTracksToQueue: (tracksToAdd: Track[], label: string) => void;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  clearCurrentPlayback: (hideNotifications?: boolean) => void;
  cancelPendingCrossfade: () => void;
  revokeWebObjectUrl: (uri: string) => void;
  addIgnoredDropSources: (uris: string[]) => Promise<void>;
  setNotice: (message: string) => void;
}

export function useMusicBatchAndSmartPlaylists({
  tracks,
  setSmartPlaylists,
  dropFolderUri,
  currentTrackRef,
  incomingTrackRef,
  playbackQueueRef,
  updateLibrary,
  updatePlaylists,
  syncActiveTrackSnapshots,
  addTracksToQueue,
  setPlaybackQueueSynced,
  clearCurrentPlayback,
  cancelPendingCrossfade,
  revokeWebObjectUrl,
  addIgnoredDropSources,
  setNotice,
}: UseMusicBatchAndSmartPlaylistsParams) {
  const [isSmartBuilderOpen, setIsSmartBuilderOpen] = useState(false);
  const [editingSmartPlaylistId, setEditingSmartPlaylistId] = useState<string | null>(null);
  const [smartBuilderName, setSmartBuilderName] = useState('');
  const [smartBuilderMatchAll, setSmartBuilderMatchAll] = useState(true);
  const [smartBuilderRules, setSmartBuilderRules] = useState<SmartPlaylistRule[]>([
    { field: 'genre', value: '' },
  ]);
  const [smartBuilderSortBy, setSmartBuilderSortBy] = useState<SmartPlaylistSortBy>('default');
  const [smartBuilderSortDirection, setSmartBuilderSortDirection] = useState<
    'ascending' | 'descending'
  >('descending');
  const [smartBuilderLimit, setSmartBuilderLimit] = useState('');

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedTrackIds, setSelectedTrackIds] = useState<Set<string>>(() => new Set());
  const [batchPlaylistModalOpen, setBatchPlaylistModalOpen] = useState(false);
  const [batchMetadataModalOpen, setBatchMetadataModalOpen] = useState(false);
  const [batchTagDraft, setBatchTagDraft] = useState<BatchTagDraft>({
    artist: '',
    album: '',
    genre: '',
    year: '',
  });

  const selectedTracksList = useMemo(
    () => tracks.filter((track) => selectedTrackIds.has(track.id)),
    [selectedTrackIds, tracks],
  );

  const toggleTrackSelected = useCallback((trackId: string) => {
    setSelectedTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  }, []);

  const startSelectionForTrack = useCallback((trackId: string) => {
    setSelectionMode(true);
    setSelectedTrackIds(new Set([trackId]));
  }, []);

  const toggleSelectionMode = useCallback(() => {
    setSelectionMode((active) => {
      if (active) setSelectedTrackIds(new Set());
      return !active;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedTrackIds(new Set());
  }, []);

  const batchEnqueueSelected = useCallback(() => {
    if (selectedTracksList.length === 0) return;
    addTracksToQueue(selectedTracksList, `${selectedTracksList.length} selected songs`);
    clearSelection();
  }, [addTracksToQueue, clearSelection, selectedTracksList]);

  const batchFavoriteSelected = useCallback(
    (makeFavorite: boolean) => {
      if (selectedTrackIds.size === 0) return;
      const ids = new Set(selectedTrackIds);
      void updateLibrary((currentTracks) =>
        currentTracks.map((track) =>
          ids.has(track.id) ? { ...track, favorite: makeFavorite } : track,
        ),
      )
        .then((updatedTracks) => {
          syncActiveTrackSnapshots(updatedTracks);
          setNotice(
            `${makeFavorite ? 'Favorited' : 'Unfavorited'} ${ids.size} ${
              ids.size === 1 ? 'song' : 'songs'
            }.`,
          );
          clearSelection();
        })
        .catch((error: unknown) => {
          setNotice(`Could not update favorites: ${errorMessage(error)}`);
        });
    },
    [clearSelection, selectedTrackIds, setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const batchAddToPlaylist = useCallback(
    async (playlist: Playlist) => {
      if (selectedTrackIds.size === 0) return;
      try {
        const idsToAdd = [...selectedTrackIds];
        await updatePlaylists((currentPlaylists) =>
          currentPlaylists.map((item) => {
            if (item.id !== playlist.id) return item;
            const merged = [...new Set([...item.trackIds, ...idsToAdd])];
            return { ...item, trackIds: merged, updatedAt: Date.now() };
          }),
        );
        setBatchPlaylistModalOpen(false);
        clearSelection();
        setNotice(`Added ${idsToAdd.length} songs to “${playlist.name}”.`);
      } catch (error) {
        setNotice(`Could not add songs to playlist: ${errorMessage(error)}`);
      }
    },
    [clearSelection, selectedTrackIds, setNotice, updatePlaylists],
  );

  const saveBatchMetadata = useCallback(async () => {
    if (selectedTrackIds.size === 0) return;
    const year = batchTagDraft.year.trim();
    if (year && !/^(19|20)\d{2}$/.test(year)) {
      setNotice('Year must be a four-digit year from 1900 onward.');
      return;
    }
    const ids = new Set(selectedTrackIds);
    const artistVal = batchTagDraft.artist.trim();
    const albumVal = batchTagDraft.album.trim();
    const genreVal = batchTagDraft.genre.trim();
    try {
      const updatedTracks = await updateLibrary((currentTracks) =>
        currentTracks.map((track) => {
          if (!ids.has(track.id)) return track;
          const patch = {
            ...(artistVal ? { artist: artistVal } : {}),
            ...(albumVal ? { album: albumVal } : {}),
            ...(genreVal ? { genre: genreVal } : {}),
            ...(year ? { year } : {}),
          };
          const nextOverrides = sanitizeMetadataOverrides({
            ...(track.metadataOverrides ?? {}),
            ...patch,
          });
          return {
            ...track,
            artist: artistVal || track.artist,
            album: albumVal || track.album,
            genre: genreVal || track.genre,
            year: year || track.year,
            metadata: syncTrackMetadataRecord(track.metadata, patch),
            metadataOverrides: nextOverrides,
          };
        }),
      );
      syncActiveTrackSnapshots(updatedTracks);
      setBatchMetadataModalOpen(false);
      setBatchTagDraft({ artist: '', album: '', genre: '', year: '' });
      clearSelection();
      setNotice(`Updated metadata on ${ids.size} songs.`);
    } catch (error) {
      setNotice(`Could not update batch metadata: ${errorMessage(error)}`);
    }
  }, [
    batchTagDraft,
    clearSelection,
    selectedTrackIds,
    setNotice,
    syncActiveTrackSnapshots,
    updateLibrary,
  ]);

  const batchCleanupTags = useCallback(
    async (action: BatchTagCleanupAction) => {
      if (selectedTrackIds.size === 0) return;
      const ids = new Set(selectedTrackIds);
      let changedCount = 0;
      try {
        const updatedTracks = await updateLibrary((currentTracks) =>
          currentTracks.map((track) => {
            if (!ids.has(track.id)) return track;
            const cleaned = applyBatchTagCleanup(track, action);
            if (cleaned !== track) changedCount += 1;
            return cleaned;
          }),
        );
        syncActiveTrackSnapshots(updatedTracks);
        setBatchMetadataModalOpen(false);
        clearSelection();
        setNotice(
          changedCount > 0
            ? `Cleaned tags on ${changedCount} ${changedCount === 1 ? 'song' : 'songs'}.`
            : 'No tag changes were needed for the selected songs.',
        );
      } catch (error) {
        setNotice(`Could not clean batch tags: ${errorMessage(error)}`);
      }
    },
    [clearSelection, selectedTrackIds, setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const batchRemoveSelected = useCallback(() => {
    if (selectedTracksList.length === 0) return;
    const targets = [...selectedTracksList];
    const targetIds = new Set(targets.map((track) => track.id));
    const count = targets.length;
    const hasDropSources = Boolean(
      dropFolderUri && targets.some((track) => Boolean(track.sourceUri)),
    );

    const executeBatchRemoval = (ignoreInDropFolder: boolean) => {
      void (async () => {
        let playlistCleanupWarning: string | null = null;
        let ignoreSaveWarning: string | null = null;
        try {
          const updatedTracks = await updateLibrary((currentTracks) =>
            currentTracks.filter((item) => !targetIds.has(item.id)),
          );
          if (ignoreInDropFolder) {
            const sourceUris = targets
              .map((track) => track.sourceUri)
              .filter((uri): uri is string => Boolean(uri));
            if (sourceUris.length > 0) {
              try {
                await addIgnoredDropSources(sourceUris);
              } catch (ignoreError) {
                ignoreSaveWarning =
                  `Songs removed, but could not save folder ignore setting: ${errorMessage(ignoreError)}`;
              }
            }
          }
          try {
            await updatePlaylists((currentPlaylists) => {
              const updatedPlaylists = currentPlaylists.map((playlist) => ({
                ...playlist,
                trackIds: playlist.trackIds.filter((id) => !targetIds.has(id)),
              }));
              return updatedPlaylists.some(
                (playlist, index) =>
                  playlist.trackIds.length !== currentPlaylists[index].trackIds.length,
              )
                ? updatedPlaylists
                : currentPlaylists;
            });
          } catch (error) {
            playlistCleanupWarning =
              `Songs removed, but playlist membership could not be updated: ${errorMessage(error)}`;
          }
          if (currentTrackRef.current && targetIds.has(currentTrackRef.current.id)) {
            clearCurrentPlayback(true);
          } else if (incomingTrackRef.current && targetIds.has(incomingTrackRef.current.id)) {
            cancelPendingCrossfade();
          }
          const nextQueue = playbackQueueRef.current.filter((item) => !targetIds.has(item.id));
          setPlaybackQueueSynced(nextQueue);
          try {
            await cleanupRemovedTracksFiles(targets, updatedTracks, revokeWebObjectUrl);
          } catch (error) {
            clearSelection();
            setNotice(`Songs removed, but some local files could not be deleted: ${errorMessage(error)}`);
            return;
          }
          clearSelection();
          setNotice(
            playlistCleanupWarning ??
              ignoreSaveWarning ??
              `Removed ${count} ${count === 1 ? 'song' : 'songs'}.`,
          );
        } catch (error) {
          setNotice(`Could not remove selected songs: ${errorMessage(error)}`);
        }
      })();
    };

    if (Platform.OS === 'web') {
      if (globalThis.confirm(`Remove ${count} selected songs from library?`)) {
        executeBatchRemoval(hasDropSources);
      }
      return;
    }
    if (hasDropSources) {
      Alert.alert(
        'Remove selected songs?',
        `${count} selected songs will be removed from WaveDeck. You can also ignore folder files so automatic scans skip them.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove only', onPress: () => executeBatchRemoval(false) },
          {
            text: 'Remove & ignore',
            style: 'destructive',
            onPress: () => executeBatchRemoval(true),
          },
        ],
      );
      return;
    }
    Alert.alert('Remove selected songs?', `Remove ${count} selected songs from your library?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => executeBatchRemoval(false) },
    ]);
  }, [
    addIgnoredDropSources,
    cancelPendingCrossfade,
    clearCurrentPlayback,
    clearSelection,
    currentTrackRef,
    dropFolderUri,
    incomingTrackRef,
    playbackQueueRef,
    revokeWebObjectUrl,
    selectedTracksList,
    setNotice,
    setPlaybackQueueSynced,
    updateLibrary,
    updatePlaylists,
  ]);

  const openSmartPlaylistBuilder = useCallback((existing?: SmartPlaylist) => {
    if (existing) {
      setEditingSmartPlaylistId(existing.builtIn ? null : existing.id);
      setSmartBuilderName(existing.builtIn ? `${existing.name} (Custom)` : existing.name);
      setSmartBuilderMatchAll(existing.matchAll);
      setSmartBuilderRules(existing.rules.map((r) => ({ ...r })));
      setSmartBuilderSortBy(existing.sortBy ?? 'default');
      setSmartBuilderSortDirection(existing.sortDirection ?? 'descending');
      setSmartBuilderLimit(existing.limit ? String(existing.limit) : '');
    } else {
      setEditingSmartPlaylistId(null);
      setSmartBuilderName('');
      setSmartBuilderMatchAll(true);
      setSmartBuilderRules([{ field: 'genre', value: '' }]);
      setSmartBuilderSortBy('default');
      setSmartBuilderSortDirection('descending');
      setSmartBuilderLimit('');
    }
    setIsSmartBuilderOpen(true);
  }, []);

  const duplicateSmartPlaylist = useCallback(
    (source: SmartPlaylist) => {
      const copy = duplicateSmartPlaylistAsCustom(source);
      setSmartPlaylists((prev) => [...prev, copy]);
      setNotice(`Duplicated “${source.name}” as “${copy.name}”.`);
    },
    [setNotice, setSmartPlaylists],
  );

  const saveSmartPlaylist = useCallback(() => {
    const trimmed = smartBuilderName.trim();
    if (!trimmed) {
      setNotice('Enter a name for this smart playlist.');
      return;
    }
    const cleanRules = smartBuilderRules.filter((rule) => {
      const meta = SMART_PLAYLIST_FIELDS.find((f) => f.field === rule.field);
      if (!meta) return false;
      if (meta.kind === 'flag') return true;
      if (meta.kind === 'number') return Number.isFinite(Number(rule.value)) && Number(rule.value) > 0;
      return typeof rule.value === 'string' && rule.value.trim().length > 0;
    });
    if (cleanRules.length === 0) {
      setNotice('Add at least one valid smart playlist rule.');
      return;
    }
    const parsedLimit = Number(smartBuilderLimit.trim());
    const limit =
      smartBuilderLimit.trim().length > 0 && Number.isInteger(parsedLimit) && parsedLimit > 0
        ? parsedLimit
        : undefined;
    const now = Date.now();

    if (editingSmartPlaylistId) {
      setSmartPlaylists((prev) =>
        prev.map((item) =>
          item.id === editingSmartPlaylistId
            ? {
                ...item,
                name: trimmed,
                matchAll: smartBuilderMatchAll,
                rules: cleanRules,
                sortBy: smartBuilderSortBy,
                sortDirection: smartBuilderSortDirection,
                limit,
                updatedAt: now,
              }
            : item,
        ),
      );
      setNotice(`Updated smart playlist “${trimmed}”.`);
    } else {
      const created: SmartPlaylist = {
        id: `smart-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        matchAll: smartBuilderMatchAll,
        rules: cleanRules,
        sortBy: smartBuilderSortBy,
        sortDirection: smartBuilderSortDirection,
        limit,
        createdAt: now,
        updatedAt: now,
      };
      setSmartPlaylists((prev) => [...prev, created]);
      setNotice(`Created smart playlist “${trimmed}”.`);
    }
    setIsSmartBuilderOpen(false);
    setEditingSmartPlaylistId(null);
    setSmartBuilderName('');
    setSmartBuilderRules([{ field: 'genre', value: '' }]);
    setSmartBuilderSortBy('default');
    setSmartBuilderSortDirection('descending');
    setSmartBuilderLimit('');
  }, [
    editingSmartPlaylistId,
    setNotice,
    setSmartPlaylists,
    smartBuilderLimit,
    smartBuilderMatchAll,
    smartBuilderName,
    smartBuilderRules,
    smartBuilderSortBy,
    smartBuilderSortDirection,
  ]);

  return {
    isSmartBuilderOpen,
    setIsSmartBuilderOpen,
    editingSmartPlaylistId,
    openSmartPlaylistBuilder,
    duplicateSmartPlaylist,
    smartBuilderName,
    setSmartBuilderName,
    smartBuilderMatchAll,
    setSmartBuilderMatchAll,
    smartBuilderRules,
    setSmartBuilderRules,
    smartBuilderSortBy,
    setSmartBuilderSortBy,
    smartBuilderSortDirection,
    setSmartBuilderSortDirection,
    smartBuilderLimit,
    setSmartBuilderLimit,
    selectionMode,
    setSelectionMode,
    selectedTrackIds,
    setSelectedTrackIds,
    batchPlaylistModalOpen,
    setBatchPlaylistModalOpen,
    batchMetadataModalOpen,
    setBatchMetadataModalOpen,
    batchTagDraft,
    setBatchTagDraft,
    toggleTrackSelected,
    startSelectionForTrack,
    toggleSelectionMode,
    clearSelection,
    batchEnqueueSelected,
    batchFavoriteSelected,
    batchAddToPlaylist,
    saveBatchMetadata,
    batchCleanupTags,
    batchRemoveSelected,
    saveSmartPlaylist,
  };
}
