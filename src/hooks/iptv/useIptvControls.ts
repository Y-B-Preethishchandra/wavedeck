import type { VideoPlayer, VideoView } from "expo-video";
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform } from "react-native";
import { VolumeManager } from "react-native-volume-manager";

import type {
  ChannelFilterPicker,
  IptvMiniControlHandle,
  IptvMiniPlayerState,
} from "../../constants/iptv";
import type { PlayerSettings, VideoContentFitMode } from "../../services/storage/iptvStorage";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";

export function useIptvControls({
  active,
  isTvDevice,
  isAndroidTv,
  playerRef,
  videoViewRef,
  selectedChannel,
  isUsingVlc,
  isPlaying,
  isCasting,
  setIsCasting,
  stopCastRef,
  vlcDesiredPlayingRef,
  nativeDesiredPlayingRef,
  systemPausedNativeRef,
  setVlcIsPlaying,
  settings,
  updateSettings,
  sleepTimerPauseVersion,
  keepPlayingAcrossTabs,
  setKeepPlayingAcrossTabs,
  catchupPlayback,
  programmeGuide,
  onMiniPlayerStateChange,
  miniControlRef,
  stopPlayback,
  setError,
  epgGridOpen,
  setEpgGridOpen,
  seriesEpisodesModalOpen,
  closeSeriesEpisodesModal,
  sourceModalOpen,
  filterPicker,
  utilityModal,
  playerMenu,
  setPlayerMenu,
  showEpgOverlay,
  setShowEpgOverlay,
  isPlayerFullscreen,
  setIsPlayerFullscreen,
  setShowTvOverlayControls,
}: {
  active: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  playerRef: MutableRefObject<VideoPlayer>;
  videoViewRef: MutableRefObject<VideoView | null>;
  selectedChannel: Channel | null;
  isUsingVlc: boolean;
  isPlaying: boolean;
  isCasting: boolean;
  setIsCasting: (casting: boolean) => void;
  stopCastRef: MutableRefObject<(() => void) | null>;
  vlcDesiredPlayingRef: MutableRefObject<boolean>;
  nativeDesiredPlayingRef: MutableRefObject<boolean>;
  systemPausedNativeRef: MutableRefObject<boolean>;
  setVlcIsPlaying: (playing: boolean) => void;
  settings: PlayerSettings;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  sleepTimerPauseVersion: number;
  keepPlayingAcrossTabs: boolean;
  setKeepPlayingAcrossTabs: React.Dispatch<React.SetStateAction<boolean>>;
  catchupPlayback: { channelId: string; title: string; url: string } | null;
  programmeGuide: Programme[];
  onMiniPlayerStateChange?: (state: IptvMiniPlayerState | null) => void;
  miniControlRef?: MutableRefObject<IptvMiniControlHandle | null>;
  stopPlayback: () => void;
  setError: (message: string) => void;
  epgGridOpen: boolean;
  setEpgGridOpen: (open: boolean) => void;
  seriesEpisodesModalOpen: boolean;
  closeSeriesEpisodesModal: () => void;
  sourceModalOpen: boolean;
  filterPicker: ChannelFilterPicker | null;
  utilityModal: "whatsOn" | "tools" | null;
  playerMenu: "speed" | "subtitles" | "audio" | "fit" | null;
  setPlayerMenu: (menu: "speed" | "subtitles" | "audio" | "fit" | null) => void;
  showEpgOverlay: boolean;
  setShowEpgOverlay: (open: boolean) => void;
  isPlayerFullscreen: boolean;
  setIsPlayerFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  setShowTvOverlayControls: (show: boolean) => void;
}) {
  const [systemVolume, setSystemVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    const subscription = VolumeManager.addVolumeListener(({ volume, type }) => {
      if (Platform.OS === "android" && type !== undefined && type !== "music") return;
      if (mounted && Number.isFinite(volume)) {
        setSystemVolume(Math.max(0, Math.min(1, volume)));
      }
    });
    void VolumeManager.getVolume()
      .then(({ volume }) => {
        if (mounted && Number.isFinite(volume)) {
          setSystemVolume(Math.max(0, Math.min(1, volume)));
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    playerRef.current.muted = isMuted;
  }, [isMuted, playerRef]);

  useEffect(() => {
    if (!active || !selectedChannel || selectedChannel.streamError) {
      queueMicrotask(() => setIsPlayerFullscreen(false));
    }
  }, [active, selectedChannel, setIsPlayerFullscreen]);

  useEffect(() => {
    if (Platform.OS !== "android" || !active) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (epgGridOpen) {
        setEpgGridOpen(false);
        return true;
      }
      if (seriesEpisodesModalOpen) {
        closeSeriesEpisodesModal();
        return true;
      }
      if (sourceModalOpen || filterPicker !== null || utilityModal !== null) {
        return false;
      }
      if (playerMenu !== null) {
        setPlayerMenu(null);
        return true;
      }
      if (showEpgOverlay) {
        setShowEpgOverlay(false);
        return true;
      }
      if (isPlayerFullscreen) {
        setIsPlayerFullscreen(false);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [
    active,
    closeSeriesEpisodesModal,
    epgGridOpen,
    filterPicker,
    isPlayerFullscreen,
    playerMenu,
    seriesEpisodesModalOpen,
    setEpgGridOpen,
    setIsPlayerFullscreen,
    setPlayerMenu,
    setShowEpgOverlay,
    showEpgOverlay,
    sourceModalOpen,
    utilityModal,
  ]);

  const adjustVolume = useCallback((delta: number) => {
    const nextVolume = Math.max(0, Math.min(1, Math.round((systemVolume + delta) * 10) / 10));
    setSystemVolume(nextVolume);
    if (nextVolume > 0 && isMuted) {
      setIsMuted(false);
    }
    if (Platform.OS === "web") {
      playerRef.current.volume = nextVolume;
      if (nextVolume === 0) setIsMuted(true);
      return;
    }
    void VolumeManager.setVolume(nextVolume, {
      type: "music",
      showUI: true,
    }).catch(() => {
      playerRef.current.volume = nextVolume;
    });
  }, [isMuted, playerRef, systemVolume]);

  const toggleMute = useCallback(() => {
    setIsMuted((current) => !current);
  }, []);

  const togglePlayerFullscreen = useCallback(() => {
    if (!selectedChannel || selectedChannel.streamError) return;
    if (!isAndroidTv && !isUsingVlc && Platform.OS !== "web" && videoViewRef.current) {
      void videoViewRef.current.enterFullscreen().catch(() => {
        setIsPlayerFullscreen((current) => !current);
      });
      return;
    }
    setIsPlayerFullscreen((current) => {
      const next = !current;
      if (next) setShowTvOverlayControls(true);
      return next;
    });
  }, [isAndroidTv, isUsingVlc, selectedChannel, setIsPlayerFullscreen, setShowTvOverlayControls, videoViewRef]);

  const pausePlayback = useCallback(() => {
    if (isCasting) return;
    if (isUsingVlc) {
      vlcDesiredPlayingRef.current = false;
      setVlcIsPlaying(false);
    } else {
      nativeDesiredPlayingRef.current = false;
      systemPausedNativeRef.current = true;
      playerRef.current.pause();
    }
  }, [isCasting, isUsingVlc, nativeDesiredPlayingRef, playerRef, setVlcIsPlaying, systemPausedNativeRef, vlcDesiredPlayingRef]);

  const togglePlayPause = useCallback(() => {
    if (isCasting) return;
    if (isUsingVlc) {
      const nextPlaying = !vlcDesiredPlayingRef.current;
      vlcDesiredPlayingRef.current = nextPlaying;
      setVlcIsPlaying(nextPlaying);
    } else if (isPlaying) {
      nativeDesiredPlayingRef.current = false;
      playerRef.current.pause();
    } else {
      systemPausedNativeRef.current = false;
      nativeDesiredPlayingRef.current = true;
      playerRef.current.play();
    }
  }, [isCasting, isPlaying, isUsingVlc, nativeDesiredPlayingRef, playerRef, setVlcIsPlaying, systemPausedNativeRef, vlcDesiredPlayingRef]);

  const cycleVideoContentFit = useCallback(() => {
    const order: VideoContentFitMode[] = ["contain", "cover", "fill"];
    const currentMode = settings.videoContentFit ?? "contain";
    const nextMode = order[(order.indexOf(currentMode) + 1) % order.length];
    updateSettings({ videoContentFit: nextMode });
  }, [settings.videoContentFit, updateSettings]);

  const onCastingChange = useCallback((casting: boolean) => {
    setIsCasting(casting);
    if (casting) {
      systemPausedNativeRef.current = true;
      playerRef.current.pause();
    }
  }, [playerRef, setIsCasting, systemPausedNativeRef]);

  const onCastError = useCallback((message: string) => {
    setError(message);
  }, [setError]);

  useEffect(() => {
    if (isCasting && (isTvDevice || Platform.OS === "web" || !selectedChannel || selectedChannel.streamError)) {
      stopCastRef.current?.();
      queueMicrotask(() => setIsCasting(false));
    }
  }, [isCasting, isTvDevice, selectedChannel, setIsCasting, stopCastRef]);

  const prevSleepPauseVersionRef = useRef(sleepTimerPauseVersion);
  useEffect(() => {
    if (sleepTimerPauseVersion === prevSleepPauseVersionRef.current) return;
    prevSleepPauseVersionRef.current = sleepTimerPauseVersion;
    stopCastRef.current?.();
    vlcDesiredPlayingRef.current = false;
    nativeDesiredPlayingRef.current = false;
    systemPausedNativeRef.current = true;
    try {
      playerRef.current.pause();
    } catch {
      // Sleep timer pause is best-effort.
    }
    queueMicrotask(() => {
      setIsCasting(false);
      setVlcIsPlaying(false);
    });
  }, [nativeDesiredPlayingRef, playerRef, setIsCasting, setVlcIsPlaying, sleepTimerPauseVersion, stopCastRef, systemPausedNativeRef, vlcDesiredPlayingRef]);

  useEffect(() => {
    if (!onMiniPlayerStateChange) return;
    if (!selectedChannel || selectedChannel.streamError) {
      onMiniPlayerStateChange(null);
      return;
    }
    onMiniPlayerStateChange({
      channelName: selectedChannel.name,
      group: selectedChannel.group,
      programmeTitle: catchupPlayback?.title ?? programmeGuide[0]?.title,
      isPlaying,
      mediaType: catchupPlayback
        ? "catchup"
        : selectedChannel.mediaType ?? "live",
      keepPlayingAcrossTabs,
    });
  }, [
    catchupPlayback,
    isPlaying,
    keepPlayingAcrossTabs,
    onMiniPlayerStateChange,
    programmeGuide,
    selectedChannel,
  ]);

  useEffect(() => {
    if (!miniControlRef) return;
    miniControlRef.current = {
      togglePlayPause,
      pausePlayback,
      stopPlayback,
      toggleKeepAcrossTabs: () => setKeepPlayingAcrossTabs((value) => !value),
    };
    return () => {
      miniControlRef.current = null;
    };
  }, [miniControlRef, pausePlayback, setKeepPlayingAcrossTabs, stopPlayback, togglePlayPause]);

  return {
    volumePercent: Math.round(systemVolume * 100),
    isMuted,
    adjustVolume,
    toggleMute,
    togglePlayerFullscreen,
    pausePlayback,
    togglePlayPause,
    cycleVideoContentFit,
    onCastingChange,
    onCastError,
  };
}
