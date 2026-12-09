import type { VideoPlayer } from 'expo-video';
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import type { PlayerSettings } from '../../services/storage/iptvStorage';
import type { Channel } from '../../utils/iptv/playlist';

interface UseIptvVodResumeParams {
  selectedChannel: Channel | null;
  activeEpisodePlayback: {
    channelId: string;
    episodeId: string;
    title: string;
    url: string;
  } | null;
  isUsingVlc: boolean;
  status: string;
  nativeIsPlaying: boolean;
  currentTime: number;
  playerRef: MutableRefObject<VideoPlayer>;
  settingsRef: MutableRefObject<PlayerSettings>;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
}

export function useIptvVodResume({
  selectedChannel,
  activeEpisodePlayback,
  isUsingVlc,
  status,
  nativeIsPlaying,
  currentTime,
  playerRef,
  settingsRef,
  updateSettings,
}: UseIptvVodResumeParams) {
  const restoredVodChannelRef = useRef<string | null>(null);
  const lastVodSaveSecondRef = useRef<number>(0);
  const prevVodKeyRef = useRef<string | null>(null);
  const awaitingFreshLoadRef = useRef(false);
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const vodResumeKey = useMemo(() => {
    if (!selectedChannel) return null;
    if (selectedChannel.mediaType === 'series') {
      return activeEpisodePlayback && activeEpisodePlayback.channelId === selectedChannel.id
        ? `series:${selectedChannel.id}:${activeEpisodePlayback.episodeId}`
        : null;
    }
    return selectedChannel.mediaType === 'vod' ? selectedChannel.id : null;
  }, [activeEpisodePlayback, selectedChannel]);

  useEffect(() => {
    if (prevVodKeyRef.current !== vodResumeKey) {
      prevVodKeyRef.current = vodResumeKey;
      restoredVodChannelRef.current = null;
      lastVodSaveSecondRef.current = 0;
      awaitingFreshLoadRef.current = statusRef.current === 'readyToPlay';
    }
  }, [vodResumeKey]);

  useEffect(() => {
    if (status !== 'readyToPlay') {
      awaitingFreshLoadRef.current = false;
      return;
    }
    if (!selectedChannel || isUsingVlc || !vodResumeKey) return;
    if (!awaitingFreshLoadRef.current && restoredVodChannelRef.current !== vodResumeKey) {
      restoredVodChannelRef.current = vodResumeKey;
      const savedPos = settingsRef.current.vodResumePositions?.[vodResumeKey];
      if (typeof savedPos === 'number' && savedPos > 5) {
        try {
          playerRef.current.currentTime = savedPos;
        } catch {
          // Best-effort seek restore.
        }
      }
    }
  }, [isUsingVlc, playerRef, selectedChannel, settingsRef, status, vodResumeKey]);

  useEffect(() => {
    if (!selectedChannel || isUsingVlc || !nativeIsPlaying || !vodResumeKey) return;
    const duration = playerRef.current.duration;
    if (
      typeof duration === 'number' &&
      Number.isFinite(duration) &&
      duration > 30 &&
      currentTime >= duration - 15
    ) {
      const existing = settingsRef.current.vodResumePositions;
      if (existing && vodResumeKey in existing) {
        const nextMap = { ...existing };
        delete nextMap[vodResumeKey];
        lastVodSaveSecondRef.current = Math.floor(currentTime);
        updateSettings({ vodResumePositions: nextMap });
      }
      return;
    }
    if (currentTime < 5) return;
    const rounded = Math.floor(currentTime);
    if (Math.abs(rounded - lastVodSaveSecondRef.current) < 10) return;
    lastVodSaveSecondRef.current = rounded;
    const nextMap = {
      ...(settingsRef.current.vodResumePositions ?? {}),
      [vodResumeKey]: rounded,
    };
    updateSettings({ vodResumePositions: nextMap });
  }, [
    currentTime,
    isUsingVlc,
    nativeIsPlaying,
    playerRef,
    selectedChannel,
    settingsRef,
    updateSettings,
    vodResumeKey,
  ]);

  const resetVodResume = useCallback(() => {
    restoredVodChannelRef.current = null;
    lastVodSaveSecondRef.current = 0;
    awaitingFreshLoadRef.current = statusRef.current === 'readyToPlay';
  }, []);

  return { resetVodResume };
}
