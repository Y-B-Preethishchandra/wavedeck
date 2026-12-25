import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import {
  LIBRARY_KEY,
  MUSIC_LIBRARY_SCHEMA_KEY,
  MUSIC_LIBRARY_SCHEMA_VERSION,
} from '../../constants/music';
import { withMusicStorageLock } from '../../services/musicAi/musicAi';
import {
  getWebStorageEstimate,
  isWebTrackUri,
  loadWebArtwork,
  loadWebAudio,
  loadWebCustomArtwork,
  reconcileWebAudioLibrary,
  webArtworkUri,
  webCustomArtworkUri,
} from '../../services/storage/webAudioLibrary';
import { type Track } from '../../types/music';
import { TRACK_METADATA_VERSION } from '../../utils/music/audioMetadata';
import { yieldToUi } from '../../utils/music/importHelpers';
import { errorMessage, isTrack } from '../../utils/music/musicUtils';

export interface MusicLibraryRestoreResult {
  retainedTracks: Track[];
  migratedTrackIds: Set<string>;
  pendingMetadataItems: { track: Track; metadataFile: File | Blob }[];
  notices: string[];
}

export async function restoreMusicLibraryFromStorage({
  makeWebObjectUrl,
  saveLibrary,
}: {
  makeWebObjectUrl: (blob: Blob) => string;
  saveLibrary: (library: Track[]) => Promise<void>;
}): Promise<MusicLibraryRestoreResult> {
  const [saved, savedSchema] = await Promise.all([
    AsyncStorage.getItem(LIBRARY_KEY),
    AsyncStorage.getItem(MUSIC_LIBRARY_SCHEMA_KEY),
  ]);
  const parsed: unknown = saved ? JSON.parse(saved) : [];
  if (!Array.isArray(parsed)) {
    throw new Error('Your saved music library could not be read.');
  }

  const validTracks = parsed.filter(isTrack);
  const droppedTracksCount = parsed.length - validTracks.length;
  const availableTracks: { track: Track; audio: File | Blob }[] = [];
  for (let index = 0; index < validTracks.length; index += 1) {
    const track = validTracks[index];
    if (index > 0 && index % 16 === 0) await yieldToUi();
    if (Platform.OS === 'web') {
      if (!isWebTrackUri(track.uri)) continue;
      const audio = await loadWebAudio(track.id);
      if (audio) availableTracks.push({ track, audio });
      continue;
    }
    try {
      const file = new File(track.uri);
      if (file.exists) availableTracks.push({ track, audio: file });
    } catch {
      // Skip inaccessible paths cleanly on startup.
    }
  }

  const pendingMetadataItems: { track: Track; metadataFile: File | Blob }[] = [];
  const migratedTracks: Track[] = [];
  for (let index = 0; index < availableTracks.length; index += 1) {
    const { track, audio } = availableTracks[index];
    if (index > 0 && index % 16 === 0) await yieldToUi();
    let artworkUri = track.artworkUri;
    if (Platform.OS === 'web' && track.artworkUri === webArtworkUri(track.id)) {
      const artworkBlob = await loadWebArtwork(track.id);
      artworkUri = artworkBlob ? makeWebObjectUrl(artworkBlob) : undefined;
    }
    let customArtworkUri = track.customArtworkUri;
    if (Platform.OS === 'web' && track.customArtworkUri === webCustomArtworkUri(track.id)) {
      const customArtworkBlob = await loadWebCustomArtwork(track.id);
      customArtworkUri = customArtworkBlob ? makeWebObjectUrl(customArtworkBlob) : undefined;
    }
    if (Platform.OS !== 'web' && customArtworkUri) {
      try {
        if (!new File(customArtworkUri).exists) {
          customArtworkUri = undefined;
        }
      } catch {
        customArtworkUri = undefined;
      }
    }
    const playableTrack: Track = {
      ...track,
      unavailable: false,
      uri: Platform.OS === 'web' ? makeWebObjectUrl(audio as Blob) : track.uri,
      artworkUri,
      customArtworkUri,
      lyrics: track.lyrics ?? track.metadata?.Lyrics,
    };
    migratedTracks.push(playableTrack);
    if (!track.metadataLoaded || track.metadataVersion !== TRACK_METADATA_VERSION) {
      pendingMetadataItems.push({ track: playableTrack, metadataFile: audio });
    }
  }

  const migratedTracksById = new Map(migratedTracks.map((track) => [track.id, track]));
  const retainedTracks = validTracks.map((track) => {
    const migratedTrack = migratedTracksById.get(track.id);
    if (migratedTrack) return migratedTrack;
    return {
      ...track,
      unavailable: true,
      unavailableReason: track.sourceUri ? ('permission' as const) : ('missing' as const),
    };
  });

  const unavailableTrackCount = validTracks.length - availableTracks.length;
  const notices: string[] = [];

  if (Platform.OS === 'web') {
    try {
      await reconcileWebAudioLibrary(validTracks.map((track) => track.id));
      const estimate = await getWebStorageEstimate();
      if (estimate.quota > 0 && estimate.usage / estimate.quota > 0.9) {
        notices.push(
          'Browser music storage is nearly full. Remove unused songs or free browser storage.',
        );
      }
    } catch (error) {
      notices.push(`Could not reconcile browser music storage: ${errorMessage(error)}`);
    }
  }

  const savedTracksById = new Map(validTracks.map((track) => [track.id, track]));
  const libraryChanged =
    retainedTracks.some((track) => {
      const savedTrack = savedTracksById.get(track.id);
      return (
        !savedTrack ||
        track.uri !== savedTrack.uri ||
        track.customArtworkUri !== savedTrack.customArtworkUri ||
        (track.unavailable === true) !== (savedTrack.unavailable === true) ||
        track.unavailableReason !== savedTrack.unavailableReason
      );
    }) || droppedTracksCount > 0;
  const parsedSchema =
    savedSchema !== null && savedSchema.trim() !== '' ? Number(savedSchema) : 0;
  const isNewerSchema =
    Number.isInteger(parsedSchema) && parsedSchema > MUSIC_LIBRARY_SCHEMA_VERSION;
  const schemaNeedsMigration =
    !isNewerSchema && parsedSchema !== MUSIC_LIBRARY_SCHEMA_VERSION;
  if (libraryChanged || schemaNeedsMigration) {
    await withMusicStorageLock(async () => {
      if (libraryChanged) await saveLibrary(retainedTracks);
      if (schemaNeedsMigration) {
        await AsyncStorage.setItem(
          MUSIC_LIBRARY_SCHEMA_KEY,
          String(MUSIC_LIBRARY_SCHEMA_VERSION),
        );
      }
    });
  }

  if (droppedTracksCount > 0) {
    notices.push(
      `${droppedTracksCount} corrupted or unsupported saved ${
        droppedTracksCount === 1 ? 'song record was' : 'song records were'
      } skipped during library migration.`,
    );
  } else if (unavailableTrackCount > 0) {
    notices.push(
      `${unavailableTrackCount} saved ${
        unavailableTrackCount === 1 ? 'song is' : 'songs are'
      } currently inaccessible. They remain in your library; scan their folder again to restore access.`,
    );
  }

  return {
    retainedTracks,
    migratedTrackIds: new Set(migratedTracksById.keys()),
    pendingMetadataItems,
    notices,
  };
}
