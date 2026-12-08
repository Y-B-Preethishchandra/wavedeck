import { useMemo, useState } from 'react';
import { type AdvancedFilterMode } from '../../components/music/LibraryView';
import { BROWSE_MODES, SORT_OPTIONS } from '../../constants/music';
import {
  type BrowseMode,
  type CollectionMode,
  type LibraryGroup,
  type LibraryListItem,
  type Playlist,
  type SmartPlaylist,
  type SortMode,
  type Track,
} from '../../types/music';
import {
  compareMetadataValues,
  compareSortValues,
  findActiveLrcIndex,
  getTrackArtworkUri,
  groupDetails,
  groupSortValue,
  parseLrcLyrics,
  trackSortValue,
} from '../../utils/music/musicUtils';
import {
  DEFAULT_SMART_PLAYLISTS,
  evaluateSmartPlaylist,
} from '../../utils/music/smartPlaylists';

interface UseMusicLibraryViewParams {
  tracks: Track[];
  playlists: Playlist[];
  smartPlaylists: SmartPlaylist[];
  currentTrack: Track | null;
  playbackCurrentTime: number;
  isIptvTab: boolean;
  isSettingsOpen: boolean;
}

export function useMusicLibraryView({
  tracks,
  playlists,
  smartPlaylists,
  currentTrack,
  playbackCurrentTime,
  isIptvTab,
  isSettingsOpen,
}: UseMusicLibraryViewParams) {
  const [search, setSearch] = useState('');
  const [advancedFilter, setAdvancedFilter] = useState<AdvancedFilterMode>('all');
  const [browseMode, setBrowseMode] = useState<BrowseMode>('songs');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [sortDirection, setSortDirection] = useState<'ascending' | 'descending'>('ascending');
  const [selectedGroup, setSelectedGroup] = useState<LibraryGroup | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedSmartPlaylistId, setSelectedSmartPlaylistId] = useState<string | null>(null);

  const visibleTracks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    let playableTracks =
      advancedFilter === 'unavailable'
        ? tracks.filter((track) => track.unavailable === true)
        : tracks.filter((track) => track.unavailable !== true);
    if (advancedFilter === 'lyrics') {
      playableTracks = playableTracks.filter(
        (track) => Boolean(track.lyrics || track.metadata?.Lyrics),
      );
    }
    if (advancedFilter === 'favorites') playableTracks = playableTracks.filter((track) => track.favorite === true);
    if (advancedFilter === 'unplayed') playableTracks = playableTracks.filter((track) => (track.playCount ?? 0) === 0);
    if (advancedFilter === 'ai') playableTracks = playableTracks.filter((track) => (track.aiTags?.length ?? 0) > 0);
    if (!query) return playableTracks;
    return playableTracks.filter(
      (track) =>
        track.title.toLocaleLowerCase().includes(query) ||
        track.artist.toLocaleLowerCase().includes(query) ||
        track.album?.toLocaleLowerCase().includes(query) ||
        track.albumArtist?.toLocaleLowerCase().includes(query) ||
        track.composer?.toLocaleLowerCase().includes(query) ||
        track.genre?.toLocaleLowerCase().includes(query) ||
        track.aiTags?.some(({ category, label }) =>
          `${category} ${label}`.toLocaleLowerCase().includes(query),
        ) ||
        track.fileName.toLocaleLowerCase().includes(query) ||
        Object.entries(track.metadata ?? {}).some(([field, value]) =>
          `${field} ${value}`.toLocaleLowerCase().includes(query),
        ),
    );
  }, [advancedFilter, search, tracks]);

  const tracksById = useMemo(
    () => new Map(tracks.map((track) => [track.id, track])),
    [tracks],
  );

  const unsortedGroups = useMemo(() => {
    if (
      browseMode === 'songs' ||
      browseMode === 'recent' ||
      browseMode === 'mostPlayed' ||
      browseMode === 'playlists'
    ) {
      return [];
    }

    const groups = new Map<string, LibraryGroup>();
    for (const track of visibleTracks) {
      const details = groupDetails(track, browseMode);
      if (!details) continue;
      const existing = groups.get(details.id);
      if (existing) {
        existing.count += 1;
        existing.tracks.push(track);
        existing.newestAddedAt = Math.max(existing.newestAddedAt, track.addedAt);
        existing.oldestAddedAt = Math.min(existing.oldestAddedAt, track.addedAt);
        if (!existing.artworkUri) existing.artworkUri = getTrackArtworkUri(track);
      } else {
        groups.set(details.id, {
          ...details,
          count: 1,
          tracks: [track],
          newestAddedAt: track.addedAt,
          oldestAddedAt: track.addedAt,
          metadata: track.metadata ?? {},
          artworkUri: getTrackArtworkUri(track),
        });
      }
    }

    return [...groups.values()];
  }, [browseMode, visibleTracks]);

  const groupedLibrary = useMemo(
    () =>
      unsortedGroups
        .map((group) => ({
          group,
          sortValue: groupSortValue(group, sortMode, browseMode),
        }))
        .sort((first, second) => {
          if (sortMode === 'dateAdded') {
            const comparison = first.group.newestAddedAt - second.group.newestAddedAt;
            return (
              comparison * (sortDirection === 'ascending' ? 1 : -1) ||
              compareMetadataValues(first.group.title, second.group.title)
            );
          }
          return (
            compareSortValues(first.sortValue, second.sortValue, sortMode, sortDirection) ||
            compareMetadataValues(first.group.title, second.group.title) *
              (sortDirection === 'ascending' ? 1 : -1)
          );
        })
        .map(({ group }) => group),
    [browseMode, sortDirection, sortMode, unsortedGroups],
  );

  const listingGroups =
    browseMode !== 'songs' &&
    browseMode !== 'recent' &&
    browseMode !== 'mostPlayed' &&
    browseMode !== 'playlists' &&
    selectedGroup === null;

  const allSmartPlaylists = useMemo(
    () => [...DEFAULT_SMART_PLAYLISTS, ...smartPlaylists],
    [smartPlaylists],
  );

  const selectedSmartPlaylist = useMemo(
    () => allSmartPlaylists.find((item) => item.id === selectedSmartPlaylistId) ?? null,
    [allSmartPlaylists, selectedSmartPlaylistId],
  );

  const tracksForList = useMemo(() => {
    if (browseMode === 'recent') {
      return [...visibleTracks]
        .sort((first, second) => (second.lastPlayedAt ?? 0) - (first.lastPlayedAt ?? 0))
        .filter((track) => (track.lastPlayedAt ?? 0) > 0);
    }
    if (browseMode === 'mostPlayed') {
      return [...visibleTracks]
        .sort(
          (first, second) =>
            (second.playCount ?? 0) - (first.playCount ?? 0) ||
            (second.lastPlayedAt ?? 0) - (first.lastPlayedAt ?? 0),
        )
        .filter((track) => (track.playCount ?? 0) > 0);
    }
    if (selectedSmartPlaylist !== null) {
      return evaluateSmartPlaylist(selectedSmartPlaylist, visibleTracks);
    }
    if (selectedPlaylistId !== null) {
      const playlist = playlists.find((item) => item.id === selectedPlaylistId);
      if (!playlist) return [];
      const playlistTrackIds = new Set(playlist.trackIds);
      return visibleTracks.filter((track) => playlistTrackIds.has(track.id));
    }
    if (selectedGroup && browseMode !== 'songs' && browseMode !== 'playlists') {
      const collectionMode: CollectionMode = browseMode;
      return visibleTracks.filter(
        (track) => groupDetails(track, collectionMode)?.id === selectedGroup.id,
      );
    }
    return visibleTracks;
  }, [browseMode, playlists, selectedGroup, selectedPlaylistId, selectedSmartPlaylist, visibleTracks]);

  const sortedTracks = useMemo(() => {
    if (browseMode === 'recent') {
      return [...tracksForList].sort(
        (first, second) => (second.lastPlayedAt ?? 0) - (first.lastPlayedAt ?? 0),
      );
    }
    if (browseMode === 'mostPlayed') {
      return [...tracksForList].sort(
        (first, second) =>
          (second.playCount ?? 0) - (first.playCount ?? 0) ||
          (second.lastPlayedAt ?? 0) - (first.lastPlayedAt ?? 0),
      );
    }
    return tracksForList
      .map((track) => ({
        track,
        sortValue: trackSortValue(track, sortMode),
      }))
      .sort((first, second) => {
        if (sortMode === 'dateAdded') {
          const comparison = first.track.addedAt - second.track.addedAt;
          return (
            comparison * (sortDirection === 'ascending' ? 1 : -1) ||
            compareMetadataValues(first.track.title, second.track.title)
          );
        }
        return (
          compareSortValues(first.sortValue, second.sortValue, sortMode, sortDirection) ||
          compareMetadataValues(first.track.title, second.track.title) *
            (sortDirection === 'ascending' ? 1 : -1)
        );
      })
      .map(({ track }) => track);
  }, [browseMode, sortDirection, sortMode, tracksForList]);

  const selectedPlaylist =
    playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null;

  const listingPlaylists =
    browseMode === 'playlists' && selectedPlaylist === null && selectedSmartPlaylist === null;

  const visiblePlaylists = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return playlists
      .filter((playlist) => !query || playlist.name.toLocaleLowerCase().includes(query))
      .sort((first, second) => {
        const comparison =
          sortMode === 'dateAdded'
            ? first.createdAt - second.createdAt
            : compareMetadataValues(first.name, second.name);
        return comparison * (sortDirection === 'ascending' ? 1 : -1);
      });
  }, [playlists, search, sortDirection, sortMode]);

  const libraryItems = useMemo<LibraryListItem[]>(() => {
    if (listingPlaylists) {
      return visiblePlaylists.map((playlist) => ({ kind: 'playlist', playlist }));
    }
    if (listingGroups) return groupedLibrary.map((group) => ({ kind: 'group', group }));
    return sortedTracks.map((track) => ({ kind: 'track', track }));
  }, [groupedLibrary, listingGroups, listingPlaylists, sortedTracks, visiblePlaylists]);

  const activeModeLabel =
    selectedPlaylist?.name ??
    BROWSE_MODES.find((mode) => mode.id === browseMode)?.label ??
    'Songs';

  const activeBrowseMode =
    BROWSE_MODES.find((mode) => mode.id === browseMode) ?? BROWSE_MODES[0];
  const isBrowseSelected = !isIptvTab && !isSettingsOpen && browseMode !== 'playlists';
  const isPlaylistsSelected = !isIptvTab && !isSettingsOpen && browseMode === 'playlists';
  const currentCount = listingPlaylists
    ? visiblePlaylists.length
    : listingGroups
      ? groupedLibrary.length
      : tracksForList.length;
  const fixedHistoryView = browseMode === 'recent' || browseMode === 'mostPlayed';

  const sortOptionsForView = useMemo(() => {
    const knownSortFields = new Set([
      'Title',
      'Artist',
      'Album',
      'Album artist',
      'Composer',
      'Genre',
      'Date',
      'Track',
      'Disc',
      'BPM',
    ]);
    const availableSortOptions = [
      ...SORT_OPTIONS,
      ...[...new Set(tracks.flatMap((track) => Object.keys(track.metadata ?? {})))]
        .filter((field) => !knownSortFields.has(field))
        .sort(compareMetadataValues)
        .map((field) => ({
          id: `metadata:${field}` as const,
          label: field,
        })),
    ];
    return listingPlaylists
      ? SORT_OPTIONS.filter((option) => option.id === 'name' || option.id === 'dateAdded')
      : availableSortOptions;
  }, [listingPlaylists, tracks]);

  const currentLrcLines = useMemo(
    () => parseLrcLyrics(currentTrack?.lyrics ?? currentTrack?.metadata?.Lyrics ?? ''),
    [currentTrack?.lyrics, currentTrack?.metadata?.Lyrics],
  );

  const activeLrcIndex = useMemo(
    () => findActiveLrcIndex(currentLrcLines, playbackCurrentTime),
    [currentLrcLines, playbackCurrentTime],
  );

  return {
    search,
    setSearch,
    advancedFilter,
    setAdvancedFilter,
    browseMode,
    setBrowseMode,
    sortMode,
    setSortMode,
    sortDirection,
    setSortDirection,
    selectedGroup,
    setSelectedGroup,
    selectedPlaylistId,
    setSelectedPlaylistId,
    selectedSmartPlaylistId,
    setSelectedSmartPlaylistId,
    visibleTracks,
    tracksById,
    groupedLibrary,
    listingGroups,
    allSmartPlaylists,
    selectedSmartPlaylist,
    tracksForList,
    sortedTracks,
    selectedPlaylist,
    listingPlaylists,
    visiblePlaylists,
    libraryItems,
    activeModeLabel,
    activeBrowseMode,
    isBrowseSelected,
    isPlaylistsSelected,
    currentCount,
    fixedHistoryView,
    sortOptionsForView,
    currentLrcLines,
    activeLrcIndex,
  };
}
