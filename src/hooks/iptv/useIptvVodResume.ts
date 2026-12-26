import type { VideoPlayer } from 'expo-video';
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import type { VlcStreamPlayerHandle } from '../../components/iptv/VlcStreamPlayer.types';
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
  vlcIsPlaying?: boolean;
  vlcCurrentTime?: number;
  vlcDuration?: number;
  vlcPlayerRef?: MutableRefObject<VlcStreamPlayerHandle | null>;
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
  vlcIsPlaying = false,
  vlcCurrentTime = 0,
  vlcDuration = 0,
  vlcPlayerRef,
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
      awaitingFreshLoadRef.current = !isUsingVlc && statusRef.current === 'readyToPlay';
    }
  }, [isUsingVlc, vodResumeKey]);

  useEffect(() => {
    if (isUsingVlc) {
      if (!selectedChannel || !vodResumeKey || vlcDuration <= 5) return;
      if (restoredVodChannelRef.current !== vodResumeKey) {
        restoredVodChannelRef.current = vodResumeKey;
        const savedPos = settingsRef.current.vodResumePositions?.[vodResumeKey];
        if (typeof savedPos === 'number' && savedPos > 5 && savedPos < vlcDuration - 10) {
          try {
            vlcPlayerRef?.current?.seekToFraction(savedPos / vlcDuration);
          } catch {
            // Best-effort VLC seek restore.
          }
        }
      }
      return;
    }
    if (status !== 'readyToPlay') {
      awaitingFreshLoadRef.current = false;
      return;
    }
    if (!selectedChannel || !vodResumeKey) return;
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
  }, [isUsingVlc, playerRef, selectedChannel, settingsRef, status, vlcDuration, vlcPlayerRef, vodResumeKey]);

  useEffect(() => {
    const activePlaying = isUsingVlc ? vlcIsPlaying : nativeIsPlaying;
    const activeTime = isUsingVlc ? vlcCurrentTime : currentTime;
    const activeDuration = isUsingVlc ? vlcDuration : playerRef.current.duration;
    if (!selectedChannel || !activePlaying || !vodResumeKey) return;
    if (
      typeof activeDuration === 'number' &&
      Number.isFinite(activeDuration) &&
      activeDuration > 30 &&
      activeTime >= activeDuration - 15
    ) {
      const existing = settingsRef.current.vodResumePositions;
      if (existing && vodResumeKey in existing) {
        const nextMap = { ...existing };
        delete nextMap[vodResumeKey];
        lastVodSaveSecondRef.current = Math.floor(activeTime);
        updateSettings({ vodResumePositions: nextMap });
      }
      return;
    }
    if (activeTime < 5) return;
    const rounded = Math.floor(activeTime);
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
    vlcCurrentTime,
    vlcDuration,
    vlcIsPlaying,
    vodResumeKey,
  ]);

  const resetVodResume = useCallback(() => {
    restoredVodChannelRef.current = null;
    lastVodSaveSecondRef.current = 0;
    awaitingFreshLoadRef.current = statusRef.current === 'readyToPlay';
  }, []);

  return { resetVodResume };
}
