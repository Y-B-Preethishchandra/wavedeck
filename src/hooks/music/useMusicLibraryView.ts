import { useCallback, useMemo, useState } from 'react';
import { type AdvancedFilterMode } from '../../components/music/LibraryView';
import { BROWSE_MODES, SORT_OPTIONS } from '../../constants/music';
import {
  type BrowseMode,
  type CollectionMode,
  type LibraryGroup,
  type LibraryListItem,
  type PlayHistoryEntry,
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
  playHistory?: PlayHistoryEntry[];
  currentTrack: Track | null;
  playbackCurrentTime: number;
  isIptvTab: boolean;
  isSettingsOpen: boolean;
}

export function useMusicLibraryView({
  tracks,
  playlists,
  smartPlaylists,
  playHistory = [],
  currentTrack,
  playbackCurrentTime,
  isIptvTab,
  isSettingsOpen,
}: UseMusicLibraryViewParams) {
  const [search, setSearch] = useState('');
  const [advancedFilter, setAdvancedFilter] = useState<AdvancedFilterMode>('all');
  const [browseMode, setBrowseMode] = useState<BrowseMode>('songs');
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [playlistSortOverride, setPlaylistSortOverride] = useState<SortMode | null>(null);
  const [albumSortOverride, setAlbumSortOverride] = useState<SortMode | null>(null);
  const [sortDirection, setSortDirection] = useState<'ascending' | 'descending'>('ascending');
  const [selectedGroup, setSelectedGroup] = useState<LibraryGroup | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedSmartPlaylistId, setSelectedSmartPlaylistId] = useState<string | null>(null);
  const [recentViewMode, setRecentViewMode] = useState<'unique' | 'sessions'>('unique');

  const selectGroup = useCallback((group: LibraryGroup | null) => {
    setSelectedGroup(group);
    setAlbumSortOverride(null);
  }, []);

  const selectPlaylistId = useCallback((id: string | null) => {
    setSelectedPlaylistId(id);
    setPlaylistSortOverride(null);
  }, []);

  const effectiveSortMode: SortMode =
    selectedPlaylistId !== null
      ? (playlistSortOverride ?? 'playlistOrder')
      : browseMode === 'albums' && selectedGroup !== null
        ? (albumSortOverride ?? 'albumOrder')
        : sortMode;

  const handleSortModeChange = useCallback(
    (nextMode: SortMode) => {
      if (selectedPlaylistId !== null) {
        setPlaylistSortOverride(nextMode);
      } else if (browseMode === 'albums' && selectedGroup !== null) {
        setAlbumSortOverride(nextMode);
      } else {
        setSortMode(nextMode);
      }
    },
    [browseMode, selectedGroup, selectedPlaylistId],
  );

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
    if (advancedFilter === 'ai') {
      playableTracks = playableTracks.filter(
        (track) => (track.aiTags?.length ?? 0) > 0 || track.aiProfile !== undefined,
      );
    }
    if (advancedFilter === 'spoken') {
      playableTracks = playableTracks.filter((track) => track.aiProfile?.isSpokenWord === true);
    }
    if (advancedFilter === 'instrumental') {
      playableTracks = playableTracks.filter((track) => track.aiProfile?.isInstrumental === true);
    }
    if (!query) return playableTracks;
    return playableTracks.filter(
      (track) =>
        track.title.toLocaleLowerCase().includes(query) ||
        track.artist.toLocaleLowerCase().includes(query) ||
        track.album?.toLocaleLowerCase().includes(query) ||
        track.albumArtist?.toLocaleLowerCase().includes(query) ||
        track.composer?.toLocaleLowerCase().includes(query) ||
        track.genre?.toLocaleLowerCase().includes(query) ||
        track.aiProfile?.keyLabel?.toLocaleLowerCase().includes(query) ||
        track.aiProfile?.recommendedEqPreset?.toLocaleLowerCase().includes(query) ||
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

  const latestHistoryByTrackId = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of playHistory) {
      const existing = map.get(entry.trackId) ?? 0;
      if (entry.playedAt > existing) {
        map.set(entry.trackId, entry.playedAt);
      }
    }
    return map;
  }, [playHistory]);

  const tracksForList = useMemo(() => {
    if (browseMode === 'recent') {
      return [...visibleTracks]
        .filter((track) => (latestHistoryByTrackId.get(track.id) ?? track.lastPlayedAt ?? 0) > 0)
        .sort(
          (first, second) =>
            (latestHistoryByTrackId.get(second.id) ?? second.lastPlayedAt ?? 0) -
            (latestHistoryByTrackId.get(first.id) ?? first.lastPlayedAt ?? 0),
        );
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
      const visibleById = new Map(visibleTracks.map((track) => [track.id, track]));
      return playlist.trackIds
        .map((id) => visibleById.get(id))
        .filter((track): track is Track => track !== undefined);
    }
    if (selectedGroup && browseMode !== 'songs' && browseMode !== 'playlists') {
      const collectionMode: CollectionMode = browseMode;
      return visibleTracks.filter(
        (track) => groupDetails(track, collectionMode)?.id === selectedGroup.id,
      );
    }
    return visibleTracks;
  }, [
    browseMode,
    latestHistoryByTrackId,
    playlists,
    selectedGroup,
    selectedPlaylistId,
    selectedSmartPlaylist,
    visibleTracks,
  ]);

  const sortedTracks = useMemo(() => {
    if (browseMode === 'recent') {
      return [...tracksForList].sort(
        (first, second) =>
          (latestHistoryByTrackId.get(second.id) ?? second.lastPlayedAt ?? 0) -
          (latestHistoryByTrackId.get(first.id) ?? first.lastPlayedAt ?? 0),
      );
    }
    if (browseMode === 'mostPlayed') {
      return [...tracksForList].sort(
        (first, second) =>
          (second.playCount ?? 0) - (first.playCount ?? 0) ||
          (second.lastPlayedAt ?? 0) - (first.lastPlayedAt ?? 0),
      );
    }
    if (selectedSmartPlaylist !== null) {
      return tracksForList;
    }
    if (selectedPlaylistId !== null && effectiveSortMode === 'playlistOrder') {
      return sortDirection === 'descending' ? [...tracksForList].reverse() : tracksForList;
    }
    if (browseMode === 'albums' && selectedGroup !== null && effectiveSortMode === 'albumOrder') {
      const dir = sortDirection === 'ascending' ? 1 : -1;
      return [...tracksForList].sort((first, second) => {
        const discDiff = (first.discNumber ?? 1) - (second.discNumber ?? 1);
        if (discDiff !== 0) return discDiff * dir;
        const firstTrackNum = first.trackNumber ?? Number.MAX_SAFE_INTEGER;
        const secondTrackNum = second.trackNumber ?? Number.MAX_SAFE_INTEGER;
        if (firstTrackNum !== secondTrackNum) return (firstTrackNum - secondTrackNum) * dir;
        return compareMetadataValues(first.title, second.title) * dir;
      });
    }
    return tracksForList
      .map((track) => ({
        track,
        sortValue: trackSortValue(track, effectiveSortMode),
      }))
      .sort((first, second) => {
        if (effectiveSortMode === 'dateAdded') {
          const comparison = first.track.addedAt - second.track.addedAt;
          return (
            comparison * (sortDirection === 'ascending' ? 1 : -1) ||
            compareMetadataValues(first.track.title, second.track.title)
          );
        }
        return (
          compareSortValues(first.sortValue, second.sortValue, effectiveSortMode, sortDirection) ||
          compareMetadataValues(first.track.title, second.track.title) *
            (sortDirection === 'ascending' ? 1 : -1)
        );
      })
      .map(({ track }) => track);
  }, [
    browseMode,
    effectiveSortMode,
    latestHistoryByTrackId,
    selectedGroup,
    selectedPlaylistId,
    selectedSmartPlaylist,
    sortDirection,
    tracksForList,
  ]);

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
    if (browseMode === 'recent' && recentViewMode === 'sessions' && playHistory.length > 0) {
      const visibleById = new Map(visibleTracks.map((track) => [track.id, track]));
      const sessionItems: LibraryListItem[] = [];
      playHistory.forEach((entry, idx) => {
        const track = visibleById.get(entry.trackId);
        if (!track) return;
        sessionItems.push({
          kind: 'track',
          track,
          displayIndex: sessionItems.length,
          playedAt: entry.playedAt,
          historyKey: `${entry.trackId}:${entry.playedAt}:${idx}`,
        });
      });
      return sessionItems;
    }
    if (browseMode === 'recent') {
      return sortedTracks.map((track, idx) => ({
        kind: 'track',
        track,
        displayIndex: idx,
        playedAt: latestHistoryByTrackId.get(track.id) ?? track.lastPlayedAt,
      }));
    }
    if (browseMode === 'albums' && selectedGroup !== null && effectiveSortMode === 'albumOrder') {
      const distinctDiscs = new Set(sortedTracks.map((t) => t.discNumber ?? 1));
      if (distinctDiscs.size > 1) {
        const items: LibraryListItem[] = [];
        let lastDisc: number | null = null;
        sortedTracks.forEach((track, idx) => {
          const disc = track.discNumber ?? 1;
          if (disc !== lastDisc) {
            items.push({ kind: 'discHeader', id: `disc-header-${disc}`, discNumber: disc });
            lastDisc = disc;
          }
          items.push({ kind: 'track', track, displayIndex: idx });
        });
        return items;
      }
    }
    return sortedTracks.map((track, idx) => ({ kind: 'track', track, displayIndex: idx }));
  }, [
    browseMode,
    effectiveSortMode,
    groupedLibrary,
    latestHistoryByTrackId,
    listingGroups,
    listingPlaylists,
    playHistory,
    recentViewMode,
    selectedGroup,
    sortedTracks,
    visiblePlaylists,
    visibleTracks,
  ]);

  const fixedHistoryView =
    browseMode === 'recent' || browseMode === 'mostPlayed' || selectedSmartPlaylist !== null;

  const alphaIndexEntries = useMemo(() => {
    const alphaSortModes = new Set<SortMode>([
      'name',
      'artist',
      'album',
      'albumArtist',
      'composer',
      'genre',
    ]);
    if (
      fixedHistoryView ||
      selectedSmartPlaylist !== null ||
      !alphaSortModes.has(effectiveSortMode) ||
      libraryItems.length < 15
    ) {
      return [];
    }
    const seen = new Set<string>();
    const entries: { letter: string; itemIndex: number }[] = [];
    libraryItems.forEach((item, idx) => {
      if (item.kind === 'discHeader') return;
      const rawLabel =
        item.kind === 'group'
          ? groupSortValue(item.group, effectiveSortMode, browseMode)
          : item.kind === 'playlist'
            ? item.playlist.name
            : trackSortValue(item.track, effectiveSortMode);
      const firstChar = rawLabel.trim().charAt(0).toLocaleUpperCase();
      const letter = /^[A-Z]$/.test(firstChar) ? firstChar : '#';
      if (!seen.has(letter)) {
        seen.add(letter);
        entries.push({ letter, itemIndex: idx });
      }
    });
    return entries.length >= 3 ? entries : [];
  }, [browseMode, effectiveSortMode, fixedHistoryView, libraryItems, selectedSmartPlaylist]);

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
    if (selectedPlaylistId !== null) {
      return [{ id: 'playlistOrder' as const, label: 'Playlist order' }, ...availableSortOptions];
    }
    if (browseMode === 'albums' && selectedGroup !== null) {
      return [{ id: 'albumOrder' as const, label: 'Track / Disc' }, ...availableSortOptions];
    }
    return listingPlaylists
      ? SORT_OPTIONS.filter((option) => option.id === 'name' || option.id === 'dateAdded')
      : availableSortOptions;
  }, [browseMode, listingPlaylists, selectedGroup, selectedPlaylistId, tracks]);

  const navigateToArtist = useCallback(
    (track: Track) => {
      const details = groupDetails(track, 'artists');
      if (!details) return;
      setSearch('');
      setAdvancedFilter('all');
      setSelectedPlaylistId(null);
      setSelectedSmartPlaylistId(null);
      setBrowseMode('artists');
      selectGroup({
        ...details,
        count: 1,
        tracks: [track],
        newestAddedAt: track.addedAt,
        oldestAddedAt: track.addedAt,
        metadata: track.metadata ?? {},
        artworkUri: getTrackArtworkUri(track),
      });
    },
    [selectGroup],
  );

  const navigateToAlbum = useCallback(
    (track: Track) => {
      const details = groupDetails(track, 'albums');
      if (!details) return;
      setSearch('');
      setAdvancedFilter('all');
      setSelectedPlaylistId(null);
      setSelectedSmartPlaylistId(null);
      setBrowseMode('albums');
      selectGroup({
        ...details,
        count: 1,
        tracks: [track],
        newestAddedAt: track.addedAt,
        oldestAddedAt: track.addedAt,
        metadata: track.metadata ?? {},
        artworkUri: getTrackArtworkUri(track),
      });
    },
    [selectGroup],
  );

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
    sortMode: effectiveSortMode,
    setSortMode: handleSortModeChange,
    sortDirection,
    setSortDirection,
    selectedGroup,
    setSelectedGroup: selectGroup,
    selectedPlaylistId,
    setSelectedPlaylistId: selectPlaylistId,
    selectedSmartPlaylistId,
    setSelectedSmartPlaylistId,
    recentViewMode,
    setRecentViewMode,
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
    alphaIndexEntries,
    activeModeLabel,
    activeBrowseMode,
    isBrowseSelected,
    isPlaylistsSelected,
    currentCount,
    fixedHistoryView,
    sortOptionsForView,
    currentLrcLines,
    activeLrcIndex,
    navigateToArtist,
    navigateToAlbum,
  };
}
