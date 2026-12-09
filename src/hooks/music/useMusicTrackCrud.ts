import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import { ARTWORK_FOLDER } from '../../constants/music';
import {
  loadWebCustomArtwork,
  removeWebCustomArtwork,
  saveWebCustomArtwork,
} from '../../services/storage/webAudioLibrary';
import { type Playlist, type Track, type TrackBookmark } from '../../types/music';
import { copySourceFileToDestination } from '../../utils/music/importHelpers';
import { errorMessage, formatTime, isPickerCancelled } from '../../utils/music/musicUtils';
import { cleanupRemovedTracksFiles } from '../../utils/music/trackFileCleanup';
import { useMusicDuplicateReview } from './useMusicDuplicateReview';

interface UseMusicTrackCrudParams {
  tracks: Track[];
  currentTrackRef: React.RefObject<Track | null>;
  incomingTrackRef: React.RefObject<Track | null>;
  playbackQueueRef: React.RefObject<Track[]>;
  playbackCurrentTimeRef: React.RefObject<number>;
  playbackPlayingRef: React.RefObject<boolean>;
  isPickingSystemMediaRef: React.RefObject<boolean>;
  dropFolderUri: string | null;
  makeWebObjectUrl: (blob: Blob) => string;
  revokeWebObjectUrl: (uri: string) => void;
  updateLibrary: (updater: (current: Track[]) => Track[]) => Promise<Track[]>;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  syncActiveTrackSnapshots: (updatedTracks: Track[]) => void;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  clearCurrentPlayback: (hideNotifications?: boolean) => void;
  cancelPendingCrossfade: () => void;
  playTrack: (
    track: Track,
    queue?: Track[],
    opts?: { preserveRestore?: boolean; initialPositionSec?: number },
  ) => void;
  applyRestoredTrackSession: (track: Track, pos: number) => void;
  addIgnoredDropSources: (uris: string[]) => Promise<void>;
  setNotice: (message: string) => void;
}

export function useMusicTrackCrud({
  tracks,
  currentTrackRef,
  incomingTrackRef,
  playbackQueueRef,
  playbackCurrentTimeRef,
  playbackPlayingRef,
  isPickingSystemMediaRef,
  dropFolderUri,
  makeWebObjectUrl,
  revokeWebObjectUrl,
  updateLibrary,
  updatePlaylists,
  syncActiveTrackSnapshots,
  setPlaybackQueueSynced,
  clearCurrentPlayback,
  cancelPendingCrossfade,
  playTrack,
  applyRestoredTrackSession,
  addIgnoredDropSources,
  setNotice,
}: UseMusicTrackCrudParams) {
  const duplicateReview = useMusicDuplicateReview({
    tracks,
    currentTrackRef,
    incomingTrackRef,
    playbackQueueRef,
    playbackCurrentTimeRef,
    playbackPlayingRef,
    revokeWebObjectUrl,
    updateLibrary,
    updatePlaylists,
    syncActiveTrackSnapshots,
    setPlaybackQueueSynced,
    clearCurrentPlayback,
    cancelPendingCrossfade,
    playTrack,
    applyRestoredTrackSession,
    setNotice,
  });

  const toggleTrackFavorite = useCallback(
    (track: Track) => {
      const nextFavorite = track.favorite !== true;
      void updateLibrary((currentTracks) =>
        currentTracks.map((item) =>
          item.id === track.id ? { ...item, favorite: nextFavorite } : item,
        ),
      )
        .then((updatedTracks) => {
          syncActiveTrackSnapshots(updatedTracks);
          setNotice(
            nextFavorite
              ? `Added “${track.title}” to favorites.`
              : `Removed “${track.title}” from favorites.`,
          );
        })
        .catch((error: unknown) => {
          setNotice(`Could not update favorite: ${errorMessage(error)}`);
        });
    },
    [setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const toggleTrackRememberPosition = useCallback(
    (track: Track) => {
      const nextRemember = track.rememberPosition !== true;
      void updateLibrary((currentTracks) =>
        currentTracks.map((item) =>
          item.id === track.id
            ? {
                ...item,
                rememberPosition: nextRemember,
                ...(nextRemember && currentTrackRef.current?.id === item.id
                  ? { resumePosition: Math.round(playbackCurrentTimeRef.current * 10) / 10 }
                  : !nextRemember
                    ? { resumePosition: undefined }
                    : {}),
              }
            : item,
        ),
      )
        .then((updatedTracks) => {
          syncActiveTrackSnapshots(updatedTracks);
          setNotice(
            nextRemember
              ? `Enabled long-form position resume for “${track.title}”.`
              : `Disabled long-form position resume for “${track.title}”.`,
          );
        })
        .catch((error: unknown) => {
          setNotice(`Could not update track setting: ${errorMessage(error)}`);
        });
    },
    [currentTrackRef, playbackCurrentTimeRef, setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const addTrackBookmark = useCallback(
    (track: Track, positionSeconds: number, customLabel?: string) => {
      const clampedPos = Math.max(0, Math.round(positionSeconds * 10) / 10);
      const label = customLabel?.trim() || formatTime(clampedPos);
      const nextBookmark: TrackBookmark = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        position: clampedPos,
        label,
        createdAt: Date.now(),
      };
      void updateLibrary((currentTracks) =>
        currentTracks.map((item) => {
          if (item.id !== track.id) return item;
          const nextBookmarks = [...(item.bookmarks ?? []), nextBookmark].sort(
            (first, second) => first.position - second.position,
          );
          return { ...item, bookmarks: nextBookmarks };
        }),
      )
        .then((updatedTracks) => {
          syncActiveTrackSnapshots(updatedTracks);
          setNotice(`Bookmarked “${track.title}” at ${formatTime(clampedPos)}.`);
        })
        .catch((error: unknown) => {
          setNotice(`Could not save bookmark: ${errorMessage(error)}`);
        });
    },
    [setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const deleteTrackBookmark = useCallback(
    (track: Track, bookmarkId: string) => {
      void updateLibrary((currentTracks) =>
        currentTracks.map((item) => {
          if (item.id !== track.id) return item;
          const filtered = (item.bookmarks ?? []).filter((bm) => bm.id !== bookmarkId);
          return { ...item, bookmarks: filtered };
        }),
      )
        .then((updatedTracks) => {
          syncActiveTrackSnapshots(updatedTracks);
        })
        .catch((error: unknown) => {
          setNotice(`Could not remove bookmark: ${errorMessage(error)}`);
        });
    },
    [setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const changeTrackArtwork = useCallback(
    async (track: Track) => {
      try {
        isPickingSystemMediaRef.current = true;
        let result: DocumentPicker.DocumentPickerResult;
        try {
          result = await DocumentPicker.getDocumentAsync({
            type: 'image/*',
            multiple: false,
            copyToCacheDirectory: true,
          });
        } finally {
          isPickingSystemMediaRef.current = false;
        }
        if (result.canceled) return;
        const asset = result.assets[0];
        if (!asset) return;

        let customArtworkUri: string;
        if (Platform.OS === 'web') {
          if (!asset.file) throw new Error('The selected artwork file is unavailable.');
          await saveWebCustomArtwork(track.id, asset.file);
          customArtworkUri = makeWebObjectUrl(asset.file);
        } else {
          if (!asset.uri) throw new Error('The selected artwork file is unavailable.');
          const extension = asset.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
          const artworkDirectory = new Directory(Paths.document, ARTWORK_FOLDER);
          artworkDirectory.create({ intermediates: true, idempotent: true });
          const destination = new File(
            artworkDirectory,
            `${track.id}-custom-${Date.now()}.${extension}`,
          );
          await copySourceFileToDestination(asset.uri, destination);
          if (!destination.exists) throw new Error('The artwork file could not be saved.');
          customArtworkUri = destination.uri;
        }

        try {
          const updatedTracks = await updateLibrary((currentTracks) =>
            currentTracks.map((item) =>
              item.id === track.id ? { ...item, customArtworkUri } : item,
            ),
          );
          syncActiveTrackSnapshots(updatedTracks);
        } catch (error) {
          if (Platform.OS === 'web') await removeWebCustomArtwork(track.id);
          else if (customArtworkUri) {
            try {
              const newFile = new File(customArtworkUri);
              if (newFile.exists) newFile.delete();
            } catch {
              // Best-effort cleanup of failed artwork file.
            }
          }
          throw error;
        }
        if (
          Platform.OS === 'web' &&
          track.customArtworkUri &&
          track.customArtworkUri !== customArtworkUri
        ) {
          revokeWebObjectUrl(track.customArtworkUri);
        } else if (Platform.OS !== 'web' && track.customArtworkUri) {
          try {
            const previousFile = new File(track.customArtworkUri);
            if (previousFile.exists && previousFile.uri !== customArtworkUri) {
              previousFile.delete();
            }
          } catch (cleanupError) {
            console.warn(`Could not delete replaced custom artwork: ${errorMessage(cleanupError)}`);
          }
        }
        setNotice(`Artwork updated for “${track.title}”.`);
      } catch (error) {
        if (!isPickerCancelled(error)) {
          setNotice(`Could not update artwork: ${errorMessage(error)}`);
        }
      }
    },
    [
      isPickingSystemMediaRef,
      makeWebObjectUrl,
      revokeWebObjectUrl,
      setNotice,
      syncActiveTrackSnapshots,
      updateLibrary,
    ],
  );

  const clearTrackArtwork = useCallback(
    async (track: Track) => {
      try {
        let previousWebArtwork: Blob | undefined;
        if (track.customArtworkUri && Platform.OS === 'web') {
          previousWebArtwork = await loadWebCustomArtwork(track.id);
          await removeWebCustomArtwork(track.id);
        }
        try {
          const updatedTracks = await updateLibrary((currentTracks) =>
            currentTracks.map((item) =>
              item.id === track.id ? { ...item, customArtworkUri: undefined } : item,
            ),
          );
          syncActiveTrackSnapshots(updatedTracks);
        } catch (error) {
          if (previousWebArtwork) {
            await saveWebCustomArtwork(track.id, previousWebArtwork);
          }
          throw error;
        }
        if (track.customArtworkUri) {
          if (Platform.OS === 'web') {
            revokeWebObjectUrl(track.customArtworkUri);
          } else {
            const file = new File(track.customArtworkUri);
            if (file.exists) file.delete();
          }
        }
        setNotice(`Custom artwork cleared for “${track.title}”.`);
      } catch (error) {
        setNotice(`Could not clear artwork: ${errorMessage(error)}`);
      }
    },
    [revokeWebObjectUrl, setNotice, syncActiveTrackSnapshots, updateLibrary],
  );

  const removeTrack = useCallback(
    (track: Track) => {
      const removeFromLibrary = (ignoreInDropFolder: boolean) => {
        void (async () => {
          let playlistCleanupWarning: string | null = null;
          let ignoreSaveWarning: string | null = null;
          try {
            const updatedTracks = await updateLibrary((currentTracks) =>
              currentTracks.filter((item) => item.id !== track.id),
            );
            if (ignoreInDropFolder && track.sourceUri) {
              try {
                await addIgnoredDropSources([track.sourceUri]);
              } catch (ignoreError) {
                ignoreSaveWarning =
                  `Song removed, but could not save folder ignore setting: ${errorMessage(ignoreError)}`;
              }
            }
            try {
              await updatePlaylists((currentPlaylists) => {
                const updatedPlaylists = currentPlaylists.map((playlist) => ({
                  ...playlist,
                  trackIds: playlist.trackIds.filter((id) => id !== track.id),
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
                `Song removed, but playlist membership could not be updated: ${errorMessage(error)}`;
            }
            if (currentTrackRef.current?.id === track.id) {
              clearCurrentPlayback(true);
            } else if (incomingTrackRef.current?.id === track.id) {
              cancelPendingCrossfade();
            }
            const nextQueue = playbackQueueRef.current.filter((item) => item.id !== track.id);
            setPlaybackQueueSynced(nextQueue);
            try {
              await cleanupRemovedTracksFiles([track], updatedTracks, revokeWebObjectUrl);
            } catch (error) {
              setNotice(`Song removed, but its local file could not be deleted: ${errorMessage(error)}`);
              return;
            }
            setNotice(
              playlistCleanupWarning ??
                ignoreSaveWarning ??
                'Song removed from your offline library.',
            );
          } catch (error) {
            setNotice(`Could not remove this song: ${errorMessage(error)}`);
          }
        })();
      };

      if (Platform.OS === 'web') {
        if (globalThis.confirm(`${track.title} will be removed from WaveDeck.`)) {
          removeFromLibrary(Boolean(track.sourceUri && dropFolderUri));
        }
        return;
      }

      if (dropFolderUri && track.sourceUri) {
        Alert.alert(
          'Remove this song?',
          `${track.title} will be removed from WaveDeck. You can also ignore its folder file so automatic folder scans skip it.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove only', onPress: () => removeFromLibrary(false) },
            {
              text: 'Remove & ignore',
              style: 'destructive',
              onPress: () => removeFromLibrary(true),
            },
          ],
        );
        return;
      }

      Alert.alert('Remove this song?', `${track.title} will be removed from WaveDeck.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => removeFromLibrary(false) },
      ]);
    },
    [
      addIgnoredDropSources,
      cancelPendingCrossfade,
      clearCurrentPlayback,
      currentTrackRef,
      dropFolderUri,
      incomingTrackRef,
      playbackQueueRef,
      revokeWebObjectUrl,
      setNotice,
      setPlaybackQueueSynced,
      updateLibrary,
      updatePlaylists,
    ],
  );

  return {
    ...duplicateReview,
    toggleTrackFavorite,
    toggleTrackRememberPosition,
    addTrackBookmark,
    deleteTrackBookmark,
    changeTrackArtwork,
    clearTrackArtwork,
    removeTrack,
  };
}
