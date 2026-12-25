import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';
import { type BrowseMode, type LibraryGroup, type Playlist, type Track } from '../../types/music';

interface UseMusicBackHandlerParams {
  batchMetadataModalOpen: boolean;
  setBatchMetadataModalOpen: (open: boolean) => void;
  batchPlaylistModalOpen: boolean;
  setBatchPlaylistModalOpen: (open: boolean) => void;
  isSmartBuilderOpen: boolean;
  setIsSmartBuilderOpen: (open: boolean) => void;
  isSleepTimerOpen: boolean;
  setIsSleepTimerOpen: (open: boolean) => void;
  duplicateReviewCount: number;
  clearDuplicateReview: () => void;
  isMetadataEditorOpen: boolean;
  setIsMetadataEditorOpen: (open: boolean) => void;
  trackOptionsTrack: Track | null;
  clearTrackOptionsTrack: () => void;
  detailsTrack: Track | null;
  clearDetailsTrack: () => void;
  playlistTrack: Track | null;
  clearPlaylistTrack: () => void;
  isPlaylistEditorOpen: boolean;
  closePlaylistEditor: () => void;
  isEqualizerOpen: boolean;
  setIsEqualizerOpen: (open: boolean) => void;
  isDrivingModeOpen?: boolean;
  setIsDrivingModeOpen?: (open: boolean) => void;
  isQueueOpen: boolean;
  closeQueueSheet: () => void;
  isPlayerOpen: boolean;
  setIsPlayerOpen: (open: boolean) => void;
  isBrowseMenuOpen: boolean;
  setIsBrowseMenuOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  isIptvTab: boolean;
  isTvDevice: boolean;
  setIsIptvTab: (tab: boolean) => void;
  selectionMode: boolean;
  clearSelection: () => void;
  selectedGroup: LibraryGroup | null;
  selectedPlaylistId: string | null;
  selectedSmartPlaylistId: string | null;
  clearSelectedCollections: () => void;
  browseMode: BrowseMode;
  resetBrowseModeToSongs: () => void;
  playlists?: Playlist[];
}

export function useMusicBackHandler({
  batchMetadataModalOpen,
  setBatchMetadataModalOpen,
  batchPlaylistModalOpen,
  setBatchPlaylistModalOpen,
  isSmartBuilderOpen,
  setIsSmartBuilderOpen,
  isSleepTimerOpen,
  setIsSleepTimerOpen,
  duplicateReviewCount,
  clearDuplicateReview,
  isMetadataEditorOpen,
  setIsMetadataEditorOpen,
  trackOptionsTrack,
  clearTrackOptionsTrack,
  detailsTrack,
  clearDetailsTrack,
  playlistTrack,
  clearPlaylistTrack,
  isPlaylistEditorOpen,
  closePlaylistEditor,
  isEqualizerOpen,
  setIsEqualizerOpen,
  isDrivingModeOpen = false,
  setIsDrivingModeOpen,
  isQueueOpen,
  closeQueueSheet,
  isPlayerOpen,
  setIsPlayerOpen,
  isBrowseMenuOpen,
  setIsBrowseMenuOpen,
  isSettingsOpen,
  setIsSettingsOpen,
  isIptvTab,
  isTvDevice,
  setIsIptvTab,
  selectionMode,
  clearSelection,
  selectedGroup,
  selectedPlaylistId,
  selectedSmartPlaylistId,
  clearSelectedCollections,
  browseMode,
  resetBrowseModeToSongs,
}: UseMusicBackHandlerParams) {
  useEffect(() => {
    if (Platform.OS !== 'android' || isIptvTab) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (batchMetadataModalOpen) {
        setBatchMetadataModalOpen(false);
        return true;
      }
      if (batchPlaylistModalOpen) {
        setBatchPlaylistModalOpen(false);
        return true;
      }
      if (isSmartBuilderOpen) {
        setIsSmartBuilderOpen(false);
        return true;
      }
      if (isSleepTimerOpen) {
        setIsSleepTimerOpen(false);
        return true;
      }
      if (duplicateReviewCount > 0) {
        clearDuplicateReview();
        return true;
      }
      if (isMetadataEditorOpen) {
        setIsMetadataEditorOpen(false);
        return true;
      }
      if (trackOptionsTrack) {
        clearTrackOptionsTrack();
        return true;
      }
      if (detailsTrack) {
        clearDetailsTrack();
        return true;
      }
      if (playlistTrack) {
        clearPlaylistTrack();
        return true;
      }
      if (isPlaylistEditorOpen) {
        closePlaylistEditor();
        return true;
      }
      if (isEqualizerOpen) {
        setIsEqualizerOpen(false);
        return true;
      }
      if (isDrivingModeOpen && setIsDrivingModeOpen) {
        setIsDrivingModeOpen(false);
        return true;
      }
      if (isQueueOpen) {
        closeQueueSheet();
        return true;
      }
      if (isPlayerOpen) {
        setIsPlayerOpen(false);
        return true;
      }
      if (isBrowseMenuOpen) {
        setIsBrowseMenuOpen(false);
        return true;
      }
      if (isSettingsOpen) {
        setIsSettingsOpen(false);
        if (isTvDevice) setIsIptvTab(true);
        return true;
      }
      if (selectionMode) {
        clearSelection();
        return true;
      }
      if (selectedGroup || selectedPlaylistId !== null || selectedSmartPlaylistId !== null) {
        clearSelectedCollections();
        return true;
      }
      if (browseMode !== 'songs') {
        resetBrowseModeToSongs();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [
    batchMetadataModalOpen,
    batchPlaylistModalOpen,
    browseMode,
    clearDetailsTrack,
    clearDuplicateReview,
    clearPlaylistTrack,
    clearSelectedCollections,
    clearSelection,
    clearTrackOptionsTrack,
    closePlaylistEditor,
    closeQueueSheet,
    detailsTrack,
    duplicateReviewCount,
    isBrowseMenuOpen,
    isDrivingModeOpen,
    isEqualizerOpen,
    isIptvTab,
    isMetadataEditorOpen,
    isPlayerOpen,
    isPlaylistEditorOpen,
    isQueueOpen,
    isSettingsOpen,
    isSleepTimerOpen,
    isSmartBuilderOpen,
    isTvDevice,
    playlistTrack,
    resetBrowseModeToSongs,
    selectedGroup,
    selectedPlaylistId,
    selectedSmartPlaylistId,
    selectionMode,
    setBatchMetadataModalOpen,
    setBatchPlaylistModalOpen,
    setIsBrowseMenuOpen,
    setIsDrivingModeOpen,
    setIsEqualizerOpen,
    setIsIptvTab,
    setIsMetadataEditorOpen,
    setIsPlayerOpen,
    setIsSettingsOpen,
    setIsSleepTimerOpen,
    setIsSmartBuilderOpen,
    trackOptionsTrack,
  ]);
}
