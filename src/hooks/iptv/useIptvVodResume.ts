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
    if (!selectedChannel || isUsingVlc || !vodResumeKey) return;
    if (status === 'readyToPlay' && restoredVodChannelRef.current !== vodResumeKey) {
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
    selectedChannel,
    settingsRef,
    updateSettings,
    vodResumeKey,
  ]);

  const resetVodResume = useCallback(() => {
    restoredVodChannelRef.current = null;
    lastVodSaveSecondRef.current = 0;
  }, []);

  return { resetVodResume };
}
