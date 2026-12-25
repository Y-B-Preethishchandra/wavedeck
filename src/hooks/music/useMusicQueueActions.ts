import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, LayoutAnimation, Platform } from 'react-native';
import { orderTracksSmoothlyAsync } from '../../services/musicAi/musicAiRecommendations';
import { type Playlist, type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import {
  errorMessage,
  insertTrackNextInQueue,
  shuffleTracks,
} from '../../utils/music/musicUtils';

interface UseMusicQueueActionsParams {
  currentTrack: Track | null;
  currentTrackRef: React.RefObject<Track | null>;
  playbackQueueRef: React.RefObject<Track[]>;
  sortedTracks: Track[];
  playlistsRef: React.RefObject<Playlist[]>;
  isShuffling: boolean;
  setIsShuffling: (value: boolean) => void;
  reduceMotion: boolean;
  playerVolume: number;
  replayGainEnabledRef: React.RefObject<boolean>;
  pauseInactiveSlot: () => void;
  getActiveVolumeTarget: () => { setVolume: (v: number) => void } | null;
  setPlaybackQueueSynced: (queue: Track[]) => void;
  replacePlaybackQueue: (queue: Track[]) => void;
  playTrack: (track: Track, queue?: Track[]) => void;
  resetActiveCrossfade: () => void;
  cancelPendingCrossfade: () => void;
  clearCurrentPlayback: (hideNotifications?: boolean) => void;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  setNotice: (message: string) => void;
}

export interface QueueUndoSnapshot {
  queue: Track[];
  currentTrack: Track | null;
  label: string;
}

export function useMusicQueueActions({
  currentTrack,
  currentTrackRef,
  playbackQueueRef,
  sortedTracks,
  playlistsRef,
  isShuffling,
  setIsShuffling,
  reduceMotion,
  playerVolume,
  replayGainEnabledRef,
  pauseInactiveSlot,
  getActiveVolumeTarget,
  setPlaybackQueueSynced,
  replacePlaybackQueue,
  playTrack,
  resetActiveCrossfade,
  cancelPendingCrossfade,
  clearCurrentPlayback,
  updatePlaylists,
  setNotice,
}: UseMusicQueueActionsParams) {
  const [queueRowOffsets, setQueueRowOffsets] = useState(
    () => new Map<string, Animated.Value>(),
  );
  const [previousQueueSnapshot, setPreviousQueueSnapshot] =
    useState<QueueUndoSnapshot | null>(null);

  const saveQueueUndoSnapshot = useCallback(
    (label: string) => {
      const queue = [...playbackQueueRef.current];
      const active = currentTrackRef.current;
      if (queue.length === 0 && !active) return;
      setPreviousQueueSnapshot({ queue, currentTrack: active, label });
    },
    [currentTrackRef, playbackQueueRef],
  );

  const undoQueueChange = useCallback(() => {
    if (!previousQueueSnapshot) return;
    const { queue, currentTrack: savedTrack } = previousQueueSnapshot;
    setPreviousQueueSnapshot(null);
    if (queue.length === 0) return;
    resetActiveCrossfade();
    if (savedTrack && queue.some((item) => item.id === savedTrack.id)) {
      playTrack(savedTrack, queue);
    } else {
      setPlaybackQueueSynced(queue);
    }
    setNotice('Restored previous playback queue.');
  }, [playTrack, previousQueueSnapshot, resetActiveCrossfade, setNotice, setPlaybackQueueSynced]);

  const dismissQueueUndo = useCallback(() => {
    setPreviousQueueSnapshot(null);
  }, []);

  const startShuffle = useCallback(
    (queue: Track[]) => {
      if (queue.length === 0) return;
      saveQueueUndoSnapshot('shuffle');
      const shuffledQueue = shuffleTracks(queue);
      setIsShuffling(true);
      playTrack(shuffledQueue[0], shuffledQueue);
    },
    [playTrack, saveQueueUndoSnapshot, setIsShuffling],
  );

  const toggleShuffle = useCallback(() => {
    resetActiveCrossfade();
    if (isShuffling) {
      setIsShuffling(false);
      const restoredQueue = currentTrack
        ? [currentTrack, ...sortedTracks.filter((track) => track.id !== currentTrack.id)]
        : sortedTracks;
      setPlaybackQueueSynced(restoredQueue);
      return;
    }

    const queue = playbackQueueRef.current.length > 0 ? playbackQueueRef.current : sortedTracks;
    const remainingTracks = queue.filter((track) => track.id !== currentTrack?.id);
    setPlaybackQueueSynced(
      currentTrack
        ? [currentTrack, ...shuffleTracks(remainingTracks)]
        : shuffleTracks(queue),
    );
    setIsShuffling(true);
  }, [
    currentTrack,
    isShuffling,
    playbackQueueRef,
    resetActiveCrossfade,
    setIsShuffling,
    setPlaybackQueueSynced,
    sortedTracks,
  ]);

  const addTracksToQueue = useCallback(
    (tracksToAdd: Track[], label: string) => {
      const availableInputs = tracksToAdd.filter((track) => track.unavailable !== true);
      if (availableInputs.length === 0) {
        setNotice(
          tracksToAdd.length === 1
            ? `${label} is unavailable.`
            : 'Selected songs are unavailable.',
        );
        return;
      }
      const queue = playbackQueueRef.current;
      const queuedIds = new Set(queue.map((track) => track.id));
      const additions = availableInputs.filter((track) => {
        if (queuedIds.has(track.id)) return false;
        queuedIds.add(track.id);
        return true;
      });
      if (additions.length === 0) {
        setNotice(`${label} is already in the playback queue.`);
        return;
      }
      setPlaybackQueueSynced([...queue, ...additions]);
      setNotice(
        `${additions.length} ${additions.length === 1 ? 'song' : 'songs'} added to the playback queue.`,
      );
    },
    [playbackQueueRef, setNotice, setPlaybackQueueSynced],
  );

  const playTrackNext = useCallback(
    (track: Track) => {
      if (track.unavailable === true) {
        setNotice('This track is unavailable.');
        return;
      }
      const nextQueue = insertTrackNextInQueue(
        playbackQueueRef.current,
        currentTrackRef.current?.id ?? null,
        track,
      );
      if (!currentTrackRef.current) {
        playTrack(track, nextQueue);
        return;
      }
      resetActiveCrossfade();
      setPlaybackQueueSynced(nextQueue);
      setNotice(`Playing “${track.title}” next.`);
    },
    [currentTrackRef, playTrack, playbackQueueRef, resetActiveCrossfade, setNotice, setPlaybackQueueSynced],
  );

  const saveQueueAsPlaylist = useCallback(async () => {
    const queueIds = playbackQueueRef.current.map((track) => track.id);
    if (queueIds.length === 0) return;
    const baseName = `Queue ${new Date().toLocaleDateString()}`;
    let candidateName = baseName;
    let suffix = 2;
    while (
      playlistsRef.current.some(
        (playlist) =>
          playlist.name.toLocaleLowerCase() === candidateName.toLocaleLowerCase(),
      )
    ) {
      candidateName = `${baseName} (${suffix})`;
      suffix += 1;
    }
    const now = Date.now();
    const newPlaylist: Playlist = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      name: candidateName,
      trackIds: queueIds,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await updatePlaylists((current) => [...current, newPlaylist]);
      setNotice(`Saved queue as playlist “${candidateName}”.`);
    } catch (error) {
      setNotice(`Could not save queue as playlist: ${errorMessage(error)}`);
    }
  }, [playbackQueueRef, playlistsRef, setNotice, updatePlaylists]);

  const moveQueueTrack = useCallback(
    (trackId: string, targetIndex: number) => {
      const queue = playbackQueueRef.current;
      const sourceIndex = queue.findIndex((track) => track.id === trackId);
      if (sourceIndex < 0 || queue.length < 2) return;
      const boundedTarget = Math.max(0, Math.min(targetIndex, queue.length - 1));
      if (sourceIndex === boundedTarget) return;
      const reordered = [...queue];
      const [movedTrack] = reordered.splice(sourceIndex, 1);
      reordered.splice(boundedTarget, 0, movedTrack);
      resetActiveCrossfade();
      if (reduceMotion) {
        replacePlaybackQueue(reordered);
        return;
      }
      if (Platform.OS === 'web') {
        const nextOffsets = new Map(queueRowOffsets);
        const activeAnimations: Animated.CompositeAnimation[] = [];
        queue.forEach((track, previousIndex) => {
          const nextIndex = reordered.findIndex((item) => item.id === track.id);
          if (previousIndex === nextIndex) return;
          const offset = nextOffsets.get(track.id) ?? new Animated.Value(0);
          nextOffsets.set(track.id, offset);
          offset.stopAnimation();
          offset.setValue((previousIndex - nextIndex) * 65);
          activeAnimations.push(
            Animated.timing(offset, {
              toValue: 0,
              duration: 240,
              useNativeDriver: false,
            }),
          );
        });
        setQueueRowOffsets(nextOffsets);
        requestAnimationFrame(() => Animated.parallel(activeAnimations).start());
      } else {
        LayoutAnimation.configureNext({
          duration: 240,
          update: {
            type: LayoutAnimation.Types.spring,
            springDamping: 0.8,
          },
        });
      }
      replacePlaybackQueue(reordered);
    },
    [playbackQueueRef, queueRowOffsets, reduceMotion, replacePlaybackQueue, resetActiveCrossfade],
  );

  const removeQueueTrack = useCallback(
    (track: Track, index: number) => {
      const updatedQueue = playbackQueueRef.current.filter((item) => item.id !== track.id);
      replacePlaybackQueue(updatedQueue);
      cancelPendingCrossfade();
      try {
        pauseInactiveSlot();
        getActiveVolumeTarget()?.setVolume(
          effectiveTrackVolume(
            playerVolume,
            currentTrackRef.current,
            replayGainEnabledRef.current,
          ),
        );
      } catch {
        // Queue cleanup is best-effort.
      }
      if (currentTrackRef.current?.id !== track.id) return;

      if (updatedQueue.length > 0) {
        playTrack(updatedQueue[Math.min(index, updatedQueue.length - 1)]);
        return;
      }

      clearCurrentPlayback(true);
    },
    [
      cancelPendingCrossfade,
      clearCurrentPlayback,
      currentTrackRef,
      getActiveVolumeTarget,
      pauseInactiveSlot,
      playTrack,
      playbackQueueRef,
      playerVolume,
      replacePlaybackQueue,
      replayGainEnabledRef,
    ],
  );

  const smoothOrderAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    smoothOrderAbortRef.current?.abort();
  }, []);

  const smoothOrderQueue = useCallback(() => {
    const queue = playbackQueueRef.current;
    if (queue.length < 3) {
      setNotice('Need at least 3 queued songs for AI Smooth Mix ordering.');
      return;
    }
    smoothOrderAbortRef.current?.abort();
    const controller = new AbortController();
    smoothOrderAbortRef.current = controller;
    const queueSnapshot = [...queue];
    const active = currentTrackRef.current;
    const input =
      active && queueSnapshot.some((t) => t.id === active.id)
        ? [active, ...queueSnapshot.filter((t) => t.id !== active.id)]
        : queueSnapshot;

    void (async () => {
      try {
        const { ordered, aborted } = await orderTracksSmoothlyAsync(input, {
          signal: controller.signal,
        });
        if (aborted || controller.signal.aborted) return;
        saveQueueUndoSnapshot('smooth order');
        resetActiveCrossfade();
        setPlaybackQueueSynced(ordered);
        setNotice('Reordered queue smoothly by harmonic key, BPM, and energy.');
      } finally {
        if (smoothOrderAbortRef.current === controller) {
          smoothOrderAbortRef.current = null;
        }
      }
    })();
  }, [
    currentTrackRef,
    playbackQueueRef,
    resetActiveCrossfade,
    saveQueueUndoSnapshot,
    setNotice,
    setPlaybackQueueSynced,
  ]);

  return {
    queueRowOffsets,
    previousQueueSnapshot,
    saveQueueUndoSnapshot,
    undoQueueChange,
    dismissQueueUndo,
    startShuffle,
    toggleShuffle,
    addTracksToQueue,
    playTrackNext,
    saveQueueAsPlaylist,
    moveQueueTrack,
    removeQueueTrack,
    smoothOrderQueue,
  };
}
