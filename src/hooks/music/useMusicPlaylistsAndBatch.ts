import { useCallback, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { type MetadataEditorFields } from '../../components/music/modals/MetadataEditorModal';
import {
  type Playlist,
  type SmartPlaylist,
  type Track,
} from '../../types/music';
import { TRACK_METADATA_VERSION } from '../../utils/music/audioMetadata';
import { errorMessage, syncTrackMetadataRecord } from '../../utils/music/musicUtils';
import { lookupOnlineTrackMetadata } from '../../utils/music/onlineTagLookup';
import { useMusicBatchAndSmartPlaylists } from './useMusicBatchAndSmartPlaylists';

interface UseMusicPlaylistsAndBatchParams {
  tracks: Track[];
  playlistsRef: React.RefObject<Playlist[]>;
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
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

const INITIAL_METADATA_FIELDS: MetadataEditorFields = {
  title: '',
  artist: '',
  album: '',
  albumArtist: '',
  composer: '',
  genre: '',
  year: '',
  bpm: '',
  trackNumber: '',
  discNumber: '',
  comments: '',
};

export function useMusicPlaylistsAndBatch(params: UseMusicPlaylistsAndBatchParams) {
  const {
    playlistsRef,
    selectedPlaylistId,
    setSelectedPlaylistId,
    updateLibrary,
    updatePlaylists,
    syncActiveTrackSnapshots,
    setNotice,
  } = params;

  const batchAndSmart = useMusicBatchAndSmartPlaylists(params);
  const {
    selectedTrackIds,
    setSelectionMode,
    setSelectedTrackIds,
    setBatchPlaylistModalOpen,
  } = batchAndSmart;

  const [playlistTrack, setPlaylistTrack] = useState<Track | null>(null);
  const [isPlaylistEditorOpen, setIsPlaylistEditorOpen] = useState(false);
  const [playlistEditorId, setPlaylistEditorId] = useState<string | null>(null);
  const [playlistEditorTrackId, setPlaylistEditorTrackId] = useState<string | null>(null);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistFormError, setPlaylistFormError] = useState('');
  const pendingBatchPlaylistIdsRef = useRef<string[]>([]);

  const [isMetadataEditorOpen, setIsMetadataEditorOpen] = useState(false);
  const [metadataEditorTrack, setMetadataEditorTrack] = useState<Track | null>(null);
  const [metadataEditorFields, setMetadataEditorFields] = useState<MetadataEditorFields>(
    INITIAL_METADATA_FIELDS,
  );
  const [isLookingUpMetadata, setIsLookingUpMetadata] = useState(false);

  const openMetadataEditor = useCallback((track: Track) => {
    setMetadataEditorTrack(track);
    setMetadataEditorFields({
      title: track.title,
      artist: track.artist,
      album: track.album ?? '',
      albumArtist: track.albumArtist ?? '',
      composer: track.composer ?? '',
      genre: track.genre ?? '',
      year: track.year ?? '',
      bpm: track.bpm?.toString() ?? '',
      trackNumber: track.trackNumber?.toString() ?? '',
      discNumber: track.discNumber?.toString() ?? '',
      comments: track.comments ?? '',
    });
    setIsMetadataEditorOpen(true);
  }, []);

  const saveMetadataEditor = useCallback(async () => {
    if (!metadataEditorTrack) return;
    const title = metadataEditorFields.title.trim();
    const artist = metadataEditorFields.artist.trim();
    if (!title || !artist) {
      setNotice('Track title and artist are required.');
      return;
    }
    const year = metadataEditorFields.year.trim();
    if (year && !/^(19|20)\d{2}$/.test(year)) {
      setNotice('Year must be a four-digit year from 1900 onward.');
      return;
    }
    const numericField = (value: string, label: string, max: number) => {
      if (!value) return undefined;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
        throw new Error(`${label} must be a whole number from 1 to ${max}.`);
      }
      return parsed;
    };
    let bpm: number | undefined;
    let trackNumber: number | undefined;
    let discNumber: number | undefined;
    try {
      bpm = numericField(metadataEditorFields.bpm, 'BPM', 300);
      trackNumber = numericField(metadataEditorFields.trackNumber, 'Track number', 999);
      discNumber = numericField(metadataEditorFields.discNumber, 'Disc number', 99);
    } catch (error) {
      setNotice(errorMessage(error));
      return;
    }
    const overrides = {
      title,
      artist,
      album: metadataEditorFields.album.trim() || undefined,
      albumArtist: metadataEditorFields.albumArtist.trim() || undefined,
      composer: metadataEditorFields.composer.trim() || undefined,
      genre: metadataEditorFields.genre.trim() || undefined,
      year: year || undefined,
      bpm,
      trackNumber,
      discNumber,
      comments: metadataEditorFields.comments.trim() || undefined,
    };
    try {
      const updatedTracks = await updateLibrary((currentTracks) =>
        currentTracks.map((track) =>
          track.id === metadataEditorTrack.id
            ? {
                ...track,
                ...overrides,
                metadata: syncTrackMetadataRecord(track.metadata, overrides, {
                  clearMissing: true,
                }),
                metadataOverrides: overrides,
                metadataLoaded: true,
                metadataVersion: TRACK_METADATA_VERSION,
              }
            : track,
        ),
      );
      syncActiveTrackSnapshots(updatedTracks);
      setIsMetadataEditorOpen(false);
      setMetadataEditorTrack(null);
      setNotice('Track metadata updated.');
    } catch (error) {
      setNotice(`Could not update track metadata: ${errorMessage(error)}`);
    }
  }, [metadataEditorFields, metadataEditorTrack, setNotice, syncActiveTrackSnapshots, updateLibrary]);

  const openPlaylistEditor = useCallback((playlist?: Playlist, trackId?: string) => {
    if (playlist || trackId) {
      pendingBatchPlaylistIdsRef.current = [];
    }
    setPlaylistEditorId(playlist?.id ?? null);
    setPlaylistEditorTrackId(trackId ?? null);
    setPlaylistName(playlist?.name ?? '');
    setPlaylistFormError('');
    setPlaylistTrack(null);
    setIsPlaylistEditorOpen(true);
  }, []);

  const openPlaylistEditorFromBatchSelection = useCallback(() => {
    pendingBatchPlaylistIdsRef.current = [...selectedTrackIds];
    setBatchPlaylistModalOpen(false);
    setPlaylistEditorId(null);
    setPlaylistEditorTrackId(null);
    setPlaylistName('');
    setPlaylistFormError('');
    setPlaylistTrack(null);
    setIsPlaylistEditorOpen(true);
  }, [selectedTrackIds, setBatchPlaylistModalOpen]);

  const closePlaylistEditor = useCallback(() => {
    pendingBatchPlaylistIdsRef.current = [];
    setIsPlaylistEditorOpen(false);
  }, []);

  const savePlaylistEditor = useCallback(async () => {
    const name = playlistName.trim();
    if (!name) {
      setPlaylistFormError('Enter a name for this playlist.');
      return;
    }
    if (
      playlistsRef.current.some(
        (playlist) =>
          playlist.id !== playlistEditorId &&
          playlist.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
      )
    ) {
      setPlaylistFormError('A playlist with that name already exists.');
      return;
    }

    const now = Date.now();
    let isNewPlaylist = false;

    try {
      await updatePlaylists((currentPlaylists) => {
        if (
          currentPlaylists.some(
            (playlist) =>
              playlist.id !== playlistEditorId &&
              playlist.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
          )
        ) {
          throw new Error('A playlist with that name already exists.');
        }
        const editingPlaylist = currentPlaylists.find(
          (playlist) => playlist.id === playlistEditorId,
        );
        isNewPlaylist = !editingPlaylist;
        const pendingBatchIds = pendingBatchPlaylistIdsRef.current;
        const updatedPlaylist: Playlist = editingPlaylist
          ? { ...editingPlaylist, name, updatedAt: now }
          : {
              id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
              name,
              trackIds: playlistEditorTrackId
                ? [playlistEditorTrackId]
                : [...new Set(pendingBatchIds)],
              createdAt: now,
              updatedAt: now,
            };
        return editingPlaylist
          ? currentPlaylists.map((playlist) =>
              playlist.id === editingPlaylist.id ? updatedPlaylist : playlist,
            )
          : [...currentPlaylists, updatedPlaylist];
      });
      if (pendingBatchPlaylistIdsRef.current.length > 0) {
        pendingBatchPlaylistIdsRef.current = [];
        setSelectionMode(false);
        setSelectedTrackIds(new Set());
      }
      setIsPlaylistEditorOpen(false);
      setPlaylistEditorId(null);
      setPlaylistEditorTrackId(null);
      setPlaylistName('');
      setPlaylistFormError('');
      if (isNewPlaylist) setNotice(`Playlist “${name}” created.`);
    } catch (error) {
      const message = errorMessage(error);
      setPlaylistFormError(
        message === 'A playlist with that name already exists.'
          ? message
          : `Could not save playlist: ${message}`,
      );
    }
  }, [
    playlistEditorId,
    playlistEditorTrackId,
    playlistName,
    playlistsRef,
    setNotice,
    setSelectedTrackIds,
    setSelectionMode,
    updatePlaylists,
  ]);

  const togglePlaylistTrack = useCallback(
    async (playlist: Playlist, track: Track, updatedAt: number) => {
      try {
        await updatePlaylists((currentPlaylists) => {
          const currentPlaylist = currentPlaylists.find((item) => item.id === playlist.id);
          if (!currentPlaylist) return currentPlaylists;
          const hasTrack = currentPlaylist.trackIds.includes(track.id);
          const updatedPlaylist: Playlist = {
            ...currentPlaylist,
            trackIds: hasTrack
              ? currentPlaylist.trackIds.filter((id) => id !== track.id)
              : [...currentPlaylist.trackIds, track.id],
            updatedAt,
          };
          return currentPlaylists.map((item) =>
            item.id === playlist.id ? updatedPlaylist : item,
          );
        });
      } catch (error) {
        setNotice(`Could not update playlist: ${errorMessage(error)}`);
      }
    },
    [setNotice, updatePlaylists],
  );

  const deletePlaylist = useCallback(
    (playlist: Playlist) => {
      const confirmDelete = () => {
        void (async () => {
          try {
            await updatePlaylists((currentPlaylists) =>
              currentPlaylists.filter((item) => item.id !== playlist.id),
            );
            if (selectedPlaylistId === playlist.id) setSelectedPlaylistId(null);
            setNotice(`Playlist “${playlist.name}” deleted.`);
          } catch (error) {
            setNotice(`Could not delete playlist: ${errorMessage(error)}`);
          }
        })();
      };
      const message = `Delete “${playlist.name}”? Your songs will remain in the library.`;
      if (Platform.OS === 'web') {
        if (globalThis.confirm(message)) confirmDelete();
        return;
      }
      Alert.alert('Delete playlist?', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmDelete },
      ]);
    },
    [selectedPlaylistId, setNotice, setSelectedPlaylistId, updatePlaylists],
  );

  const movePlaylistTrack = useCallback(
    async (playlistId: string, trackId: string, targetIndex: number) => {
      try {
        await updatePlaylists((currentPlaylists) =>
          currentPlaylists.map((playlist) => {
            if (playlist.id !== playlistId) return playlist;
            const sourceIndex = playlist.trackIds.indexOf(trackId);
            if (sourceIndex < 0 || playlist.trackIds.length < 2) return playlist;
            const boundedTarget = Math.max(
              0,
              Math.min(targetIndex, playlist.trackIds.length - 1),
            );
            if (sourceIndex === boundedTarget) return playlist;
            const nextIds = [...playlist.trackIds];
            const [moved] = nextIds.splice(sourceIndex, 1);
            nextIds.splice(boundedTarget, 0, moved);
            return { ...playlist, trackIds: nextIds, updatedAt: Date.now() };
          }),
        );
      } catch (error) {
        setNotice(`Could not reorder playlist: ${errorMessage(error)}`);
      }
    },
    [setNotice, updatePlaylists],
  );

  const duplicatePlaylist = useCallback(
    async (playlist: Playlist) => {
      const baseName = `${playlist.name} (Copy)`;
      let candidateName = baseName;
      let suffix = 2;
      while (
        playlistsRef.current.some(
          (item) => item.name.toLocaleLowerCase() === candidateName.toLocaleLowerCase(),
        )
      ) {
        candidateName = `${baseName} ${suffix}`;
        suffix += 1;
      }
      const now = Date.now();
      const cloned: Playlist = {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        name: candidateName,
        trackIds: [...playlist.trackIds],
        createdAt: now,
        updatedAt: now,
        generatedByAi: false,
      };
      try {
        await updatePlaylists((current) => [...current, cloned]);
        setNotice(`Duplicated playlist as “${candidateName}”.`);
      } catch (error) {
        setNotice(`Could not duplicate playlist: ${errorMessage(error)}`);
      }
    },
    [playlistsRef, setNotice, updatePlaylists],
  );

  const lookupTrackTagsOnline = useCallback(async () => {
    if (!metadataEditorTrack || isLookingUpMetadata) return;
    const title = metadataEditorFields.title.trim();
    const artist = metadataEditorFields.artist.trim();
    if (!title) {
      setNotice('Enter a song title before looking up cover art and lyrics.');
      return;
    }
    setIsLookingUpMetadata(true);
    try {
      const match = await lookupOnlineTrackMetadata({
        title,
        artist,
        album: metadataEditorFields.album.trim() || undefined,
        duration: metadataEditorTrack.duration,
      });
      if (!match.album && !match.year && !match.artworkUrl && !match.lyrics) {
        setNotice('No matching album art or lyrics found online for this track.');
        return;
      }
      setMetadataEditorFields((current) => ({
        ...current,
        album: current.album.trim() || match.album || '',
        year: current.year.trim() || match.year || '',
      }));
      if (match.artworkUrl || match.lyrics) {
        const updatedTracks = await updateLibrary((currentTracks) =>
          currentTracks.map((track) => {
            if (track.id !== metadataEditorTrack.id) return track;
            return {
              ...track,
              ...(match.artworkUrl && !track.customArtworkUri && !track.artworkUri
                ? { artworkUri: match.artworkUrl }
                : {}),
              ...(match.lyrics && !track.lyrics ? { lyrics: match.lyrics } : {}),
            };
          }),
        );
        syncActiveTrackSnapshots(updatedTracks);
      }
      setNotice(
        `Fetched details${match.sourceSummary ? ` from ${match.sourceSummary}` : ''}. Review fields and tap SAVE.`,
      );
    } catch (error) {
      setNotice(`Online lookup failed: ${errorMessage(error)}`);
    } finally {
      setIsLookingUpMetadata(false);
    }
  }, [
    isLookingUpMetadata,
    metadataEditorFields.album,
    metadataEditorFields.artist,
    metadataEditorFields.title,
    metadataEditorTrack,
    setNotice,
    syncActiveTrackSnapshots,
    updateLibrary,
  ]);

  return {
    ...batchAndSmart,
    playlistTrack,
    setPlaylistTrack,
    isPlaylistEditorOpen,
    playlistEditorId,
    playlistName,
    setPlaylistName,
    playlistFormError,
    setPlaylistFormError,
    isMetadataEditorOpen,
    setIsMetadataEditorOpen,
    metadataEditorFields,
    setMetadataEditorFields,
    isLookingUpMetadata,
    openMetadataEditor,
    saveMetadataEditor,
    lookupTrackTagsOnline,
    openPlaylistEditor,
    openPlaylistEditorFromBatchSelection,
    closePlaylistEditor,
    savePlaylistEditor,
    togglePlaylistTrack,
    movePlaylistTrack,
    duplicatePlaylist,
    deletePlaylist,
  };
}
