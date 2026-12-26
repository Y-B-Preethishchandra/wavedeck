import { type AudioTagHandle } from 'react-native-audio-api';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from './importHelpers';
import { errorMessage } from './musicUtils';

type UpdateLibraryFn = (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;

/** Persists resumePosition for a track when rememberPosition is enabled. */
export function saveTrackResumePosition(
  updateLibrary: UpdateLibraryFn,
  trackId: string,
  currentTime: number,
): void {
  if (currentTime <= 0) return;
  const savedPos = Math.round(currentTime * 10) / 10;
  void updateLibrary((currentTracks) =>
    currentTracks.map((item) =>
      item.id === trackId ? { ...item, resumePosition: savedPos } : item,
    ),
  ).catch(() => undefined);
}

/** Increments playCount and timestamps when a track starts playing. */
export function recordTrackPlayStart(
  updateLibrary: UpdateLibraryFn,
  trackId: string,
  setNotice: (message: string) => void,
): void {
  const now = Date.now();
  void updateLibrary((currentTracks) =>
    currentTracks.map((track) =>
      track.id === trackId
        ? {
            ...track,
            playCount: (track.playCount ?? 0) + 1,
            lastPlayedAt: now,
            firstPlayedAt: track.firstPlayedAt ?? now,
          }
        : track,
    ),
  ).catch((error: unknown) => {
    setNotice(`Could not save listening history: ${errorMessage(error)}`);
  });
}

/** Increments completedCount and resets resumePosition on track completion. */
export function recordTrackCompletion(
  updateLibrary: UpdateLibraryFn,
  trackId: string,
  setNotice: (message: string) => void,
): void {
  const now = Date.now();
  void updateLibrary((currentTracks) =>
    currentTracks.map((track) =>
      track.id === trackId
        ? {
            ...track,
            completedCount: (track.completedCount ?? 0) + 1,
            ...(track.rememberPosition ? { resumePosition: 0 } : {}),
            lastPlayedAt: now,
            firstPlayedAt: track.firstPlayedAt ?? now,
          }
        : track,
    ),
  ).catch((error: unknown) => {
    setNotice(`Could not save completion statistics: ${errorMessage(error)}`);
  });
}

/** Increments skippedCount when user skips away from an active track. */
export function recordTrackSkipStat(
  updateLibrary: UpdateLibraryFn,
  trackId: string,
  setNotice: (message: string) => void,
): void {
  const now = Date.now();
  void updateLibrary((currentTracks) =>
    currentTracks.map((track) =>
      track.id === trackId
        ? { ...track, skippedCount: (track.skippedCount ?? 0) + 1, lastPlayedAt: now }
        : track,
    ),
  ).catch((error: unknown) => {
    setNotice(`Could not save skip statistics: ${errorMessage(error)}`);
  });
}

/** Marks a track unavailable with a failure reason in the persisted library. */
export function markTrackUnavailable(
  updateLibrary: UpdateLibraryFn,
  trackId: string,
  reason: NonNullable<Track['unavailableReason']>,
): void {
  void updateLibrary((currentTracks) =>
    currentTracks.map((track) =>
      track.id === trackId
        ? { ...track, unavailable: true, unavailableReason: reason }
        : track,
    ),
  ).catch(() => undefined);
}

/** Pauses and mutes both audio slots on a best-effort basis. */
export function stopAndMuteSlots(getSlotHandle: (slot: 'a' | 'b') => AudioTagHandle | null): void {
  try {
    getSlotHandle('a')?.pause();
    getSlotHandle('b')?.pause();
    getSlotHandle('a')?.setVolume(0);
    getSlotHandle('b')?.setVolume(0);
  } catch {
    // Transport slot cleanup is best-effort.
  }
}

/** Applies effective volume to an audio handle on a best-effort basis. */
export function applySafeTrackVolume(
  handle: AudioTagHandle | null,
  playerVolume: number,
  track: Track | null | undefined,
  replayGainEnabled: boolean,
  webGraphConnected = false,
): void {
  try {
    handle?.setVolume(
      effectiveTrackVolume(playerVolume, track, replayGainEnabled, webGraphConnected),
    );
  } catch {
    // Active-slot volume restoration is best-effort.
  }
}

/** Maps classified playback error reasons to human-readable descriptions. */
export function formatUnavailableReason(
  classifiedReason: 'missing' | 'permission' | 'unsupported' | 'network' | 'unknown',
): string {
  if (classifiedReason === 'permission') return 'Source folder access was revoked.';
  if (classifiedReason === 'unsupported') return 'Its audio format is unsupported.';
  return 'The source file is missing or no longer accessible.';
}
