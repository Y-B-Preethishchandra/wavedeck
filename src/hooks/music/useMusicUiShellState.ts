import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type IptvMiniControlActions,
  type IptvMiniState,
} from '../../components/music/IptvMiniPlayerBar';
import { type Track } from '../../types/music';

export function useMusicUiShellState() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isTvDevice = Platform.isTV;
  const playerArtworkSize = Math.min(screenWidth - 60, 340);

  const libraryBlurTarget = useRef<ComponentRef<typeof View> | null>(null);
  const isPickingSystemMediaRef = useRef(false);

  const [notice, setNotice] = useState('');
  const [iptvCrossTabReminder, setIptvCrossTabReminder] = useState<{
    id: string;
    message: string;
    onTuneIn: () => void;
  } | null>(null);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isIptvTab, setIsIptvTab] = useState(isTvDevice);
  const [hasVisitedIptvTab, setHasVisitedIptvTab] = useState(isTvDevice);
  const [isBrowseMenuOpen, setIsBrowseMenuOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isAddingQueueTracks, setIsAddingQueueTracks] = useState(false);
  const [draggingQueueTrackId, setDraggingQueueTrackId] = useState<string | null>(null);
  const [isEqualizerOpen, setIsEqualizerOpen] = useState(false);
  const [isDrivingModeOpen, setIsDrivingModeOpen] = useState(false);
  const [trackOptionsTrack, setTrackOptionsTrack] = useState<Track | null>(null);
  const [detailsTrack, setDetailsTrack] = useState<Track | null>(null);

  const [iptvRestoreVersion, setIptvRestoreVersion] = useState(0);
  const [iptvMiniState, setIptvMiniState] = useState<IptvMiniState | null>(null);
  const iptvMiniStateRef = useRef(iptvMiniState);
  useEffect(() => {
    iptvMiniStateRef.current = iptvMiniState;
  }, [iptvMiniState]);
  const iptvMiniControlRef = useRef<IptvMiniControlActions | null>(null);

  const toggleIptvPlayPause = useCallback(
    () => iptvMiniControlRef.current?.togglePlayPause(),
    [],
  );
  const toggleIptvKeepAcrossTabs = useCallback(
    () => iptvMiniControlRef.current?.toggleKeepAcrossTabs(),
    [],
  );
  const stopIptvPlayback = useCallback(
    () => iptvMiniControlRef.current?.stopPlayback(),
    [],
  );
  const pauseIptvIfPlaying = useCallback(() => {
    if (iptvMiniStateRef.current?.isPlaying) {
      iptvMiniControlRef.current?.pausePlayback();
    }
  }, []);

  return {
    insets,
    isTvDevice,
    playerArtworkSize,
    libraryBlurTarget,
    isPickingSystemMediaRef,
    notice,
    setNotice,
    iptvCrossTabReminder,
    setIptvCrossTabReminder,
    isPlayerOpen,
    setIsPlayerOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isIptvTab,
    setIsIptvTab,
    hasVisitedIptvTab,
    setHasVisitedIptvTab,
    isBrowseMenuOpen,
    setIsBrowseMenuOpen,
    isQueueOpen,
    setIsQueueOpen,
    isAddingQueueTracks,
    setIsAddingQueueTracks,
    draggingQueueTrackId,
    setDraggingQueueTrackId,
    isEqualizerOpen,
    setIsEqualizerOpen,
    isDrivingModeOpen,
    setIsDrivingModeOpen,
    trackOptionsTrack,
    setTrackOptionsTrack,
    detailsTrack,
    setDetailsTrack,
    iptvRestoreVersion,
    setIptvRestoreVersion,
    iptvMiniState,
    setIptvMiniState,
    iptvMiniControlRef,
    toggleIptvPlayPause,
    toggleIptvKeepAcrossTabs,
    stopIptvPlayback,
    pauseIptvIfPlaying,
  };
}
