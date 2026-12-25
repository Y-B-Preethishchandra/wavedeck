import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { removeWebAudio } from '../../services/storage/webAudioLibrary';
import {
  findAudioNearDuplicateGroups,
  findAudioNearDuplicateGroupsAsync,
} from '../../services/musicAi/musicAiRecommendations';
import { type Playlist, type Track } from '../../types/music';
import { errorMessage } from '../../utils/music/musicUtils';
import { pickBestDuplicateKeeper } from '../../utils/music/smartPlaylists';
import reviewHelpers from '../../utils/reviewHelpers.cjs';

interface UseMusicDuplicateReviewParams {
  tracks: Track[];
  currentTrackRef: React.RefObject<Track | null>;
  incomingTrackRef: React.RefObject<Track | null>;
  playbackQueueRef: React.RefObject<Track[]>;
  playbackCurrentTimeRef: React.RefObject<number>;
  playbackPlayingRef: React.RefObject<boolean>;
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
  setNotice: (message: string) => void;
}

function partitionExactDuplicateGroups(tracks: Track[]): {
  exactGroups: Track[][];
  ungrouped: Track[];
  byId: Map<string, Track>;
} {
  const normalized = (value: string) =>
    value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  const groups = new Map<string, Track[]>();
  const byId = new Map<string, Track>();
  const alreadyGroupedIds = new Set<string>();

  for (const track of tracks) {
    byId.set(track.id, track);
    const key = track.sourceUri
      ? `uri:${normalized(track.sourceUri)}`
      : `tag:${normalized(track.title)}:${normalized(track.artist)}:${track.duration ?? 0}`;
    const group = groups.get(key) ?? [];
    group.push(track);
    groups.set(key, group);
  }

  const exactGroups: Track[][] = [];
  for (const group of groups.values()) {
    if (group.length > 1) {
      exactGroups.push(group);
      for (const track of group) alreadyGroupedIds.add(track.id);
    }
  }
  const ungrouped = tracks.filter((track) => !alreadyGroupedIds.has(track.id));
  return { exactGroups, ungrouped, byId };
}

function mapAudioDuplicateGroups(
  audioMatchIdGroups: string[][],
  byId: Map<string, Track>,
): Track[][] {
  return audioMatchIdGroups
    .map((ids) => ids.map((id) => byId.get(id)).filter((t): t is Track => Boolean(t)))
    .filter((group) => group.length > 1);
}

export function useMusicDuplicateReview({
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
}: UseMusicDuplicateReviewParams) {
  const [duplicateReviewGroups, setDuplicateReviewGroups] = useState<Track[][]>([]);
  const [duplicateGroupCount, setDuplicateGroupCount] = useState(0);
  const [resolvingDuplicateGroupKeys, setResolvingDuplicateGroupKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const resolvingDuplicateKeysRef = useRef(new Set<string>());
  const reviewScanAbortRef = useRef<AbortController | null>(null);

  const findDuplicateGroups = useCallback(() => {
    const { exactGroups, ungrouped, byId } = partitionExactDuplicateGroups(tracks);
    const audioMatchIdGroups = findAudioNearDuplicateGroups(ungrouped);
    return [...exactGroups, ...mapAudioDuplicateGroups(audioMatchIdGroups, byId)];
  }, [tracks]);

  const findDuplicateGroupsAsync = useCallback(
    async (signal?: AbortSignal): Promise<{ groups: Track[][]; aborted: boolean }> => {
      const { exactGroups, ungrouped, byId } = partitionExactDuplicateGroups(tracks);
      if (signal?.aborted) return { groups: exactGroups, aborted: true };
      const { groups: audioMatchIdGroups, aborted } =
        await findAudioNearDuplicateGroupsAsync(ungrouped, { signal });
      if (aborted) return { groups: exactGroups, aborted: true };
      return {
        groups: [...exactGroups, ...mapAudioDuplicateGroups(audioMatchIdGroups, byId)],
        aborted: false,
      };
    },
    [tracks],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timerId = setTimeout(() => {
      if (tracks.length < 2) {
        setDuplicateGroupCount(0);
        return;
      }
      void findDuplicateGroupsAsync(controller.signal).then(({ groups, aborted }) => {
        if (!aborted && !controller.signal.aborted) {
          setDuplicateGroupCount(groups.length);
        }
      });
    }, 220);
    return () => {
      controller.abort();
      clearTimeout(timerId);
    };
  }, [findDuplicateGroupsAsync, tracks.length]);

  useEffect(() => () => {
    reviewScanAbortRef.current?.abort();
  }, []);

  const openDuplicateReview = useCallback(() => {
    reviewScanAbortRef.current?.abort();
    const controller = new AbortController();
    reviewScanAbortRef.current = controller;
    void findDuplicateGroupsAsync(controller.signal).then(({ groups, aborted }) => {
      if (reviewScanAbortRef.current === controller) {
        reviewScanAbortRef.current = null;
      }
      if (aborted || controller.signal.aborted) return;
      setDuplicateGroupCount(groups.length);
      if (groups.length === 0) {
        setNotice('No duplicate tracks found.');
        return;
      }
      setDuplicateReviewGroups(groups);
    });
  }, [findDuplicateGroupsAsync, setNotice]);

  const keepDuplicateTrack = useCallback(
    (keeper: Track, group: Track[]): Promise<void> => {
      const groupKey = group.map((track) => track.id).join('|');
      if (resolvingDuplicateKeysRef.current.has(groupKey)) return Promise.resolve();
      const nextResolving = new Set(resolvingDuplicateKeysRef.current);
      nextResolving.add(groupKey);
      resolvingDuplicateKeysRef.current = nextResolving;
      setResolvingDuplicateGroupKeys(nextResolving);
      return (async () => {
        try {
          const duplicateIds = new Set(
            group.filter((track) => track.id !== keeper.id).map((track) => track.id),
          );
          if (duplicateIds.size === 0) return;
          const duplicates = group.filter((track) => duplicateIds.has(track.id));
          const mergedStatistics = reviewHelpers.mergeDuplicateStatistics(
            keeper,
            duplicates,
          ) as {
            playCount: number;
            listeningSeconds: number;
            completedCount: number;
            skippedCount: number;
            firstPlayedAt?: number;
            lastPlayedAt?: number;
            dailyListening: Record<string, number>;
          };
          const mergedFavorite =
            keeper.favorite === true || duplicates.some((duplicate) => duplicate.favorite === true);
          const mergedBookmarks = [...(keeper.bookmarks ?? [])];
          for (const duplicate of duplicates) {
            for (const bookmark of duplicate.bookmarks ?? []) {
              if (
                !mergedBookmarks.some(
                  (existing) =>
                    existing.id === bookmark.id ||
                    Math.abs(existing.position - bookmark.position) < 0.5,
                )
              ) {
                mergedBookmarks.push(bookmark);
              }
            }
          }
          mergedBookmarks.sort((first, second) => first.position - second.position);
          const updatedTracks = await updateLibrary((currentTracks) =>
            currentTracks
              .map((track) => {
                if (track.id !== keeper.id) return track;
                return {
                  ...track,
                  ...mergedStatistics,
                  ...(mergedFavorite ? { favorite: true } : {}),
                  ...(mergedBookmarks.length > 0 ? { bookmarks: mergedBookmarks } : {}),
                };
              })
              .filter((track) => !duplicateIds.has(track.id)),
          );
          syncActiveTrackSnapshots(updatedTracks);
          await updatePlaylists((currentPlaylists) =>
            currentPlaylists.map((playlist) => ({
              ...playlist,
              trackIds: [
                ...new Set(playlist.trackIds.map((id) => (duplicateIds.has(id) ? keeper.id : id))),
              ],
              updatedAt: Date.now(),
            })),
          );
          const updatedKeeper = updatedTracks.find((track) => track.id === keeper.id) ?? keeper;
          const nextQueue = playbackQueueRef.current
            .map((track) => (duplicateIds.has(track.id) ? updatedKeeper : track))
            .filter(
              (track, index, queue) =>
                queue.findIndex((item) => item.id === track.id) === index,
            );
          setPlaybackQueueSynced(nextQueue);
          if (incomingTrackRef.current && duplicateIds.has(incomingTrackRef.current.id)) {
            cancelPendingCrossfade();
          }
          if (currentTrackRef.current && duplicateIds.has(currentTrackRef.current.id)) {
            const keeperFromQueue = nextQueue.find((track) => track.id === keeper.id);
            if (keeperFromQueue) {
              const restoredPosition = reviewHelpers.boundedRestoredPosition(
                playbackCurrentTimeRef.current,
                keeperFromQueue.duration,
              );
              if (playbackPlayingRef.current) {
                if (currentTrackRef.current.id !== keeperFromQueue.id) {
                  playTrack(keeperFromQueue, nextQueue, {
                    initialPositionSec: restoredPosition,
                  });
                }
              } else {
                applyRestoredTrackSession(keeperFromQueue, restoredPosition);
              }
            } else {
              clearCurrentPlayback(false);
            }
          }
          const retainedArtworkUris = new Set(
            updatedTracks.flatMap(
              (item) => [item.artworkUri, item.customArtworkUri].filter(Boolean) as string[],
            ),
          );
          const deleteDuplicateFile = (uri: string | undefined) => {
            if (!uri || retainedArtworkUris.has(uri)) return;
            try {
              const file = new File(uri);
              if (file.exists) file.delete();
            } catch (cleanupError) {
              console.warn(`Could not delete duplicate file: ${errorMessage(cleanupError)}`);
            }
          };
          for (const duplicate of duplicates) {
            if (Platform.OS === 'web') {
              if (duplicate.uri) revokeWebObjectUrl(duplicate.uri);
              if (duplicate.artworkUri && !retainedArtworkUris.has(duplicate.artworkUri)) {
                revokeWebObjectUrl(duplicate.artworkUri);
              }
              if (duplicate.customArtworkUri && !retainedArtworkUris.has(duplicate.customArtworkUri)) {
                revokeWebObjectUrl(duplicate.customArtworkUri);
              }
              await removeWebAudio(duplicate.id);
            } else {
              if (
                duplicate.uri !== duplicate.sourceUri &&
                !updatedTracks.some((item) => item.uri === duplicate.uri)
              ) {
                try {
                  const file = new File(duplicate.uri);
                  if (file.exists) file.delete();
                } catch (cleanupError) {
                  console.warn(`Could not delete duplicate file: ${errorMessage(cleanupError)}`);
                }
              }
              deleteDuplicateFile(duplicate.artworkUri);
              deleteDuplicateFile(duplicate.customArtworkUri);
            }
          }
          setDuplicateReviewGroups((groups) =>
            groups.filter((item) => item.map((track) => track.id).join('|') !== groupKey),
          );
          setNotice(`Kept “${keeper.title}” and removed duplicate entries.`);
        } catch (error: unknown) {
          setNotice(`Could not resolve duplicate group: ${errorMessage(error)}`);
        } finally {
          const remaining = new Set(resolvingDuplicateKeysRef.current);
          remaining.delete(groupKey);
          resolvingDuplicateKeysRef.current = remaining;
          setResolvingDuplicateGroupKeys(remaining);
        }
      })();
    },
    [
      applyRestoredTrackSession,
      cancelPendingCrossfade,
      clearCurrentPlayback,
      currentTrackRef,
      incomingTrackRef,
      playTrack,
      playbackCurrentTimeRef,
      playbackPlayingRef,
      playbackQueueRef,
      revokeWebObjectUrl,
      setNotice,
      setPlaybackQueueSynced,
      syncActiveTrackSnapshots,
      updateLibrary,
      updatePlaylists,
    ],
  );

  const autoPruneDuplicates = useCallback(async () => {
    if (duplicateReviewGroups.length === 0) return;
    const groupsSnapshot = [...duplicateReviewGroups];
    for (const group of groupsSnapshot) {
      const keeper = pickBestDuplicateKeeper(group);
      await keepDuplicateTrack(keeper, group);
    }
    setNotice(
      `Auto-pruned ${groupsSnapshot.length} duplicate ${groupsSnapshot.length === 1 ? 'group' : 'groups'}.`,
    );
  }, [duplicateReviewGroups, keepDuplicateTrack, setNotice]);

  return {
    duplicateReviewGroups,
    setDuplicateReviewGroups,
    duplicateGroupCount,
    resolvingDuplicateGroupKeys,
    findDuplicateGroups,
    findDuplicateGroupsAsync,
    openDuplicateReview,
    keepDuplicateTrack,
    autoPruneDuplicates,
  };
}
