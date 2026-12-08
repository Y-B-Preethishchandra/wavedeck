import { useCallback, useEffect, useMemo, useRef } from 'react';
import { THEME_COLORS } from '../../constants/theme';
import { createMusicStyles } from '../../styles/music/musicStyles';
import { type Track } from '../../types/music';
import { useMusicAiSync } from './useMusicAiSync';
import { useMusicAudioGraph } from './useMusicAudioGraph';
import { useMusicBackHandler } from './useMusicBackHandler';
import { useMusicBackupAndAnalytics } from './useMusicBackupAndAnalytics';
import { useMusicDropFolder } from './useMusicDropFolder';
import { useMusicImport } from './useMusicImport';
import { useMusicLibraryView } from './useMusicLibraryView';
import { useMusicNotifications } from './useMusicNotifications';
import { useMusicPersistence } from './useMusicPersistence';
import { useMusicPlaybackEngine } from './useMusicPlaybackEngine';
import { useMusicPlaylistsAndBatch } from './useMusicPlaylistsAndBatch';
import { useMusicPreferences } from './useMusicPreferences';
import { useMusicQueueActions } from './useMusicQueueActions';
import { useMusicSessionPersistence } from './useMusicSessionPersistence';
import { useMusicTrackCrud } from './useMusicTrackCrud';
import { useMusicUiShellState } from './useMusicUiShellState';

export function useMusicAppController() {
  const shell = useMusicUiShellState();
  const { setNotice, setIsPlayerOpen, setIptvRestoreVersion, isPickingSystemMediaRef } = shell;

  const reconcileQueueBridgeRef = useRef<(ids: Set<string>) => void>(() => {});
  const notificationBridgeRef = useRef({
    getCurrentTrack: (): Track | null => null,
    getPlaybackQueue: (): Track[] => [],
    getPlaybackTiming: () => ({ currentTime: 0, duration: 0, playing: false }),
    getPlaybackSpeed: (): number => 1,
    getSkipInterval: (): 15 | 30 => 15,
    getIsRepeatAll: (): boolean => false,
    play: () => {},
    pause: () => {},
    next: () => {},
    previous: () => {},
    seek: (_seconds: number) => {},
    skipForward: (_seconds: number) => {},
    skipBackward: (_seconds: number) => {},
    stop: () => {},
    dismiss: () => {},
    getInterruptedCheck: () => ({ hasTrack: false, isPlaying: false }),
  });
  const sleepExpireBridgeRef = useRef<() => void>(() => {});
  const persistSessionBridgeRef = useRef<() => void>(() => {});
  const sortedTracksBridgeRef = useRef<Track[]>([]);
  const dropScanBridgeRef = useRef<() => void>(() => {});
  const backgroundPauseBridgeRef = useRef<() => void>(() => {});
  const syncSnapshotsBridgeRef = useRef<(tracks: Track[]) => void>(() => {});
  const setAudioRouteNameBridgeRef = useRef<(name: string) => void>(() => {});

  const persistence = useMusicPersistence({
    setNotice,
    onReconcileQueue: (ids) => reconcileQueueBridgeRef.current(ids),
  });

  const isLightTheme = persistence.theme === 'light';
  const colors = THEME_COLORS[persistence.theme];
  const styles = useMemo(() => createMusicStyles(colors, isLightTheme), [colors, isLightTheme]);

  const audioGraph = useMusicAudioGraph({ setNotice });

  const notifications = useMusicNotifications({
    setNotice,
    setAudioRouteName: (name) => setAudioRouteNameBridgeRef.current(name),
    getCurrentTrack: () => notificationBridgeRef.current.getCurrentTrack(),
    getPlaybackQueue: () => notificationBridgeRef.current.getPlaybackQueue(),
    getPlaybackTiming: () => notificationBridgeRef.current.getPlaybackTiming(),
    getPlaybackSpeed: () => notificationBridgeRef.current.getPlaybackSpeed(),
    getSkipInterval: () => notificationBridgeRef.current.getSkipInterval(),
    getIsRepeatAll: () => notificationBridgeRef.current.getIsRepeatAll(),
    actionHandlers: {
      play: () => notificationBridgeRef.current.play(),
      pause: () => notificationBridgeRef.current.pause(),
      next: () => notificationBridgeRef.current.next(),
      previous: () => notificationBridgeRef.current.previous(),
      seek: (s) => notificationBridgeRef.current.seek(s),
      skipForward: (s) => notificationBridgeRef.current.skipForward(s),
      skipBackward: (s) => notificationBridgeRef.current.skipBackward(s),
      stop: () => notificationBridgeRef.current.stop(),
      dismiss: () => notificationBridgeRef.current.dismiss(),
      getInterruptedCheck: () => notificationBridgeRef.current.getInterruptedCheck(),
    },
  });

  const prefs = useMusicPreferences({
    setNotice,
    getCurrentTrack: () => notificationBridgeRef.current.getCurrentTrack(),
    getPlaybackTiming: () => notificationBridgeRef.current.getPlaybackTiming(),
    equalizerSettings: audioGraph.equalizerSettings,
    equalizerSettingsRef: audioGraph.equalizerSettingsRef,
    onApplyEqualizerSettings: audioGraph.applyEqualizerSettings,
    onSyncPreampGain: audioGraph.syncPreampGain,
    onSyncWebVolume: audioGraph.syncWebVolume,
    onSleepTimerExpire: () => sleepExpireBridgeRef.current(),
    onUpdateNotificationState: (state, elapsed) => notifications.updateNotification(state, elapsed),
    isNotificationActive: notifications.isNotificationActive,
  });

  useEffect(() => {
    setAudioRouteNameBridgeRef.current = prefs.setAudioRouteName;
  }, [prefs.setAudioRouteName]);

  const changeEqualizerSettings = useCallback(
    (settings: typeof audioGraph.equalizerSettings) => {
      audioGraph.applyEqualizerSettings(
        settings,
        notificationBridgeRef.current.getCurrentTrack(),
        prefs.replayGainEnabled,
      );
    },
    [audioGraph, prefs.replayGainEnabled],
  );

  const engine = useMusicPlaybackEngine({
    setNotice,
    updateLibrary: persistence.updateLibrary,
    tracksRef: persistence.tracksRef,
    audioContext: audioGraph.audioContext,
    getSlotHandle: audioGraph.getSlotHandle,
    getActiveHandle: audioGraph.getActiveHandle,
    setActiveSlotHandle: audioGraph.setActiveSlotHandle,
    disconnectSlotSources: audioGraph.disconnectSlotSources,
    connectSlotToAudioGraph: audioGraph.connectSlotToAudioGraph,
    syncPreampGain: audioGraph.syncPreampGain,
    setLinearPreampGain: audioGraph.setLinearPreampGain,
    getEqualizerSettings: () => audioGraph.equalizerSettingsRef.current,
    getPlayerVolume: () => prefs.playerVolumeRef.current,
    getPlaybackSpeed: () => prefs.playbackSpeedRef.current,
    getReplayGainEnabled: () => prefs.replayGainEnabledRef.current,
    isShuffling: prefs.isShuffling,
    isRepeating: prefs.isRepeating,
    isRepeatAll: prefs.isRepeatAll,
    gaplessPlayback: prefs.gaplessPlayback,
    crossfadeSeconds: prefs.crossfadeSeconds,
    stopAfterCurrentTrackRef: prefs.stopAfterCurrentTrackRef,
    setStopAfterCurrentTrack: prefs.setStopAfterCurrentTrack,
    sortedTracks: () => sortedTracksBridgeRef.current,
    onClosePlayer: () => setIsPlayerOpen(false),
    onPauseIptvIfPlaying: shell.pauseIptvIfPlaying,
    hideNotification: notifications.hideNotification,
    updateNotification: notifications.updateNotification,
    isNotificationActive: notifications.isNotificationActive,
    resetInterruption: notifications.resetInterruption,
    onPersistSessionNow: () => persistSessionBridgeRef.current(),
  });

  const libraryView = useMusicLibraryView({
    tracks: persistence.tracks,
    playlists: persistence.playlists,
    smartPlaylists: persistence.smartPlaylists,
    currentTrack: engine.currentTrack,
    playbackCurrentTime: engine.playback.currentTime,
    isIptvTab: shell.isIptvTab,
    isSettingsOpen: shell.isSettingsOpen,
  });

  const sessionPersistence = useMusicSessionPersistence({
    isLoading: persistence.isLoading,
    isShuffling: prefs.isShuffling,
    isRepeating: prefs.isRepeating,
    isRepeatAll: prefs.isRepeatAll,
    currentTrack: engine.currentTrack,
    playbackPlaying: engine.playback.playing,
    playbackQueue: engine.playbackQueue,
    playbackQueueRef: engine.playbackQueueRef,
    currentTrackRef: engine.currentTrackRef,
    playbackCurrentTimeRef: engine.playbackCurrentTimeRef,
    tracksRef: persistence.tracksRef,
    setPlaybackQueueSynced: engine.setPlaybackQueueSynced,
    applyRestoredTrackSession: engine.applyRestoredTrackSession,
    clearExpiredRestorePosition: engine.clearExpiredRestorePosition,
    setIsShuffling: prefs.setIsShuffling,
    setIsRepeating: prefs.setIsRepeating,
    setIsRepeatAll: prefs.setIsRepeatAll,
    setNotice,
  });

  const queueActions = useMusicQueueActions({
    currentTrack: engine.currentTrack,
    currentTrackRef: engine.currentTrackRef,
    playbackQueueRef: engine.playbackQueueRef,
    sortedTracks: libraryView.sortedTracks,
    playlistsRef: persistence.playlistsRef,
    isShuffling: prefs.isShuffling,
    setIsShuffling: prefs.setIsShuffling,
    reduceMotion: prefs.reduceMotion,
    playerVolume: prefs.playerVolume,
    replayGainEnabledRef: prefs.replayGainEnabledRef,
    pauseInactiveSlot: () => {
      const slot = engine.activeAudioSlot === 'a' ? 'b' : 'a';
      const handle = audioGraph.getSlotHandle(slot);
      handle?.pause();
      handle?.setVolume(0);
    },
    getActiveVolumeTarget: audioGraph.getActiveHandle,
    setPlaybackQueueSynced: engine.setPlaybackQueueSynced,
    replacePlaybackQueue: engine.setPlaybackQueueSynced,
    playTrack: engine.playTrack,
    resetActiveCrossfade: engine.resetActiveCrossfade,
    cancelPendingCrossfade: engine.cancelPendingCrossfade,
    clearCurrentPlayback: engine.clearCurrentPlayback,
    updatePlaylists: persistence.updatePlaylists,
    setNotice,
  });

  const musicImport = useMusicImport({
    tracksRef: persistence.tracksRef,
    trackSourceIndexRef: persistence.trackSourceIndexRef,
    isPickingSystemMediaRef,
    makeWebObjectUrl: persistence.makeWebObjectUrl,
    revokeWebObjectUrl: persistence.revokeWebObjectUrl,
    persistImportedTracks: persistence.persistImportedTracks,
    enqueueMetadataEnrichment: persistence.enqueueMetadataEnrichment,
    setNotice,
  });

  const dropFolder = useMusicDropFolder({
    isLoading: persistence.isLoading,
    tracksRef: persistence.tracksRef,
    trackSourceIndexRef: persistence.trackSourceIndexRef,
    isPickingSystemMediaRef,
    importAudioFiles: musicImport.importAudioFiles,
    scanDirectoryInBatches: musicImport.scanDirectoryInBatches,
    setNotice,
  });

  const aiSync = useMusicAiSync({
    tracks: persistence.tracks,
    tracksRef: persistence.tracksRef,
    playlistsRef: persistence.playlistsRef,
    isLoading: persistence.isLoading,
    playlistsReady: persistence.playlistsReady,
    updateLibrary: persistence.updateLibrary,
    updatePlaylists: persistence.updatePlaylists,
    replaceTracksState: persistence.replaceTracksState,
    replacePlaylistsState: persistence.replacePlaylistsState,
    savePlaylists: persistence.savePlaylists,
    syncActiveTrackSnapshots: (nextTracks) => syncSnapshotsBridgeRef.current(nextTracks),
    onForegroundTransition: () => {
      if (!isPickingSystemMediaRef.current) dropScanBridgeRef.current();
    },
    onBackgroundTransition: () => backgroundPauseBridgeRef.current(),
    setNotice,
  });

  const trackCrud = useMusicTrackCrud({
    tracks: persistence.tracks,
    currentTrackRef: engine.currentTrackRef,
    incomingTrackRef: engine.incomingTrackRef,
    playbackQueueRef: engine.playbackQueueRef,
    playbackCurrentTimeRef: engine.playbackCurrentTimeRef,
    playbackPlayingRef: engine.playbackPlayingRef,
    isPickingSystemMediaRef,
    dropFolderUri: dropFolder.dropFolderUri,
    makeWebObjectUrl: persistence.makeWebObjectUrl,
    revokeWebObjectUrl: persistence.revokeWebObjectUrl,
    updateLibrary: persistence.updateLibrary,
    updatePlaylists: persistence.updatePlaylists,
    syncActiveTrackSnapshots: engine.syncActiveTrackSnapshots,
    setPlaybackQueueSynced: engine.setPlaybackQueueSynced,
    clearCurrentPlayback: engine.clearCurrentPlayback,
    cancelPendingCrossfade: engine.cancelPendingCrossfade,
    playTrack: engine.playTrack,
    applyRestoredTrackSession: engine.applyRestoredTrackSession,
    addIgnoredDropSources: dropFolder.addIgnoredDropSources,
    setNotice,
  });

  const playlistsAndBatch = useMusicPlaylistsAndBatch({
    tracks: persistence.tracks,
    playlistsRef: persistence.playlistsRef,
    selectedPlaylistId: libraryView.selectedPlaylistId,
    setSelectedPlaylistId: libraryView.setSelectedPlaylistId,
    setSmartPlaylists: persistence.setSmartPlaylists,
    dropFolderUri: dropFolder.dropFolderUri,
    currentTrackRef: engine.currentTrackRef,
    incomingTrackRef: engine.incomingTrackRef,
    playbackQueueRef: engine.playbackQueueRef,
    updateLibrary: persistence.updateLibrary,
    updatePlaylists: persistence.updatePlaylists,
    syncActiveTrackSnapshots: engine.syncActiveTrackSnapshots,
    addTracksToQueue: queueActions.addTracksToQueue,
    setPlaybackQueueSynced: engine.setPlaybackQueueSynced,
    clearCurrentPlayback: engine.clearCurrentPlayback,
    cancelPendingCrossfade: engine.cancelPendingCrossfade,
    revokeWebObjectUrl: persistence.revokeWebObjectUrl,
    addIgnoredDropSources: dropFolder.addIgnoredDropSources,
    setNotice,
  });

  const backupAndAnalytics = useMusicBackupAndAnalytics({
    tracks: persistence.tracks,
    tracksRef: persistence.tracksRef,
    playlistsRef: persistence.playlistsRef,
    smartPlaylists: persistence.smartPlaylists,
    setSmartPlaylists: persistence.setSmartPlaylists,
    customEqPresets: prefs.customEqPresets,
    setCustomEqPresets: prefs.setCustomEqPresets,
    theme: persistence.theme,
    setTheme: persistence.setTheme,
    playerTheme: prefs.playerTheme,
    setPlayerTheme: prefs.setPlayerTheme,
    gaplessPlayback: prefs.gaplessPlayback,
    setGaplessPlayback: prefs.setGaplessPlayback,
    crossfadeSeconds: prefs.crossfadeSeconds,
    setCrossfadeSeconds: prefs.setCrossfadeSeconds,
    replayGainEnabled: prefs.replayGainEnabled,
    setReplayGainEnabled: prefs.setReplayGainEnabled,
    audioRoutePreference: prefs.audioRoutePreference,
    setAudioRoutePreference: prefs.setAudioRoutePreference,
    skipIntervalSeconds: prefs.skipIntervalSeconds,
    setSkipIntervalSeconds: prefs.setSkipIntervalSeconds,
    visualizerEnabled: prefs.visualizerEnabled,
    setVisualizerEnabled: prefs.setVisualizerEnabled,
    equalizerSettings: audioGraph.equalizerSettings,
    applyEqualizerSettings: changeEqualizerSettings,
    aiEnabled: aiSync.aiEnabled,
    setAiEnabled: aiSync.setAiEnabled,
    setIptvSettings: persistence.setIptvSettings,
    onIptvRestored: () => setIptvRestoreVersion((v) => v + 1),
    isPickingSystemMediaRef,
    updateLibrary: persistence.updateLibrary,
    updatePlaylists: persistence.updatePlaylists,
    syncActiveTrackSnapshots: engine.syncActiveTrackSnapshots,
    setNotice,
  });

  useEffect(() => {
    reconcileQueueBridgeRef.current = engine.reconcileQueueIds;
    sleepExpireBridgeRef.current = engine.handleSleepTimerExpirePlayback;
    persistSessionBridgeRef.current = sessionPersistence.persistPlaybackSession;
    sortedTracksBridgeRef.current = libraryView.sortedTracks;
    dropScanBridgeRef.current = dropFolder.requestDropFolderScan;
    backgroundPauseBridgeRef.current = engine.pauseForBackgroundTransition;
    syncSnapshotsBridgeRef.current = engine.syncActiveTrackSnapshots;
    notificationBridgeRef.current = {
      getCurrentTrack: () => engine.currentTrackRef.current,
      getPlaybackQueue: () => engine.playbackQueueRef.current,
      getPlaybackTiming: () => ({
        currentTime: engine.playbackCurrentTimeRef.current,
        duration: engine.playbackDurationRef.current,
        playing: engine.playbackPlayingRef.current,
      }),
      getPlaybackSpeed: () => prefs.playbackSpeedRef.current,
      getSkipInterval: () => prefs.skipIntervalRef.current,
      getIsRepeatAll: () => prefs.isRepeatAllRef.current,
      play: () => engine.resumeActivePlayback(engine.currentTrackRef.current),
      pause: () => engine.pauseActivePlayback(),
      next: () => engine.moveTrack(1),
      previous: () => engine.moveTrack(-1),
      seek: (seconds) => engine.seekTo(seconds),
      skipForward: (seconds) => {
        const step =
          Number.isFinite(seconds) && seconds > 0 ? seconds : prefs.skipIntervalRef.current;
        engine.seekTo(engine.playbackCurrentTimeRef.current + step);
      },
      skipBackward: (seconds) => {
        const step =
          Number.isFinite(seconds) && seconds > 0 ? seconds : prefs.skipIntervalRef.current;
        engine.seekTo(engine.playbackCurrentTimeRef.current - step);
      },
      stop: () => engine.stopPlayback(),
      dismiss: () => engine.handleNotificationDismissPlayback(),
      getInterruptedCheck: () => ({
        hasTrack: Boolean(engine.currentTrackRef.current),
        isPlaying: engine.playbackPlayingRef.current || engine.restorePlayOnLoadRef.current,
      }),
    };
  });

  useEffect(() => {
    try {
      audioGraph.getActiveHandle()?.setPlaybackRate(prefs.playbackSpeed);
    } catch {
      // Playback speed is best-effort if the platform handle rejects it.
    }
    if (notifications.isNotificationActive() && engine.currentTrackRef.current) {
      notifications.updateNotification(
        engine.playbackPlayingRef.current ? 'playing' : 'paused',
        engine.playbackCurrentTimeRef.current,
        engine.currentTrackRef.current,
      );
    }
  }, [
    audioGraph,
    engine.currentTrack?.id,
    engine.currentTrackRef,
    engine.playbackCurrentTimeRef,
    engine.playbackPlayingRef,
    notifications,
    prefs.playbackSpeed,
  ]);

  useEffect(() => {
    notifications.syncNotificationNavigationIfChanged(
      engine.playbackQueue,
      engine.currentTrackRef.current,
      prefs.isRepeatAll,
    );
  }, [engine.currentTrackRef, engine.playbackQueue, notifications, prefs.isRepeatAll]);

  useMusicBackHandler({
    batchMetadataModalOpen: playlistsAndBatch.batchMetadataModalOpen,
    setBatchMetadataModalOpen: playlistsAndBatch.setBatchMetadataModalOpen,
    batchPlaylistModalOpen: playlistsAndBatch.batchPlaylistModalOpen,
    setBatchPlaylistModalOpen: playlistsAndBatch.setBatchPlaylistModalOpen,
    isSmartBuilderOpen: playlistsAndBatch.isSmartBuilderOpen,
    setIsSmartBuilderOpen: playlistsAndBatch.setIsSmartBuilderOpen,
    isSleepTimerOpen: prefs.isSleepTimerOpen,
    setIsSleepTimerOpen: prefs.setIsSleepTimerOpen,
    duplicateReviewCount: trackCrud.duplicateReviewGroups.length,
    clearDuplicateReview: () => trackCrud.setDuplicateReviewGroups([]),
    isMetadataEditorOpen: playlistsAndBatch.isMetadataEditorOpen,
    setIsMetadataEditorOpen: playlistsAndBatch.setIsMetadataEditorOpen,
    trackOptionsTrack: shell.trackOptionsTrack,
    clearTrackOptionsTrack: () => shell.setTrackOptionsTrack(null),
    detailsTrack: shell.detailsTrack,
    clearDetailsTrack: () => shell.setDetailsTrack(null),
    playlistTrack: playlistsAndBatch.playlistTrack,
    clearPlaylistTrack: () => playlistsAndBatch.setPlaylistTrack(null),
    isPlaylistEditorOpen: playlistsAndBatch.isPlaylistEditorOpen,
    closePlaylistEditor: playlistsAndBatch.closePlaylistEditor,
    isEqualizerOpen: shell.isEqualizerOpen,
    setIsEqualizerOpen: shell.setIsEqualizerOpen,
    isQueueOpen: shell.isQueueOpen,
    closeQueueSheet: () => {
      shell.setIsQueueOpen(false);
      shell.setIsAddingQueueTracks(false);
    },
    isPlayerOpen: shell.isPlayerOpen,
    setIsPlayerOpen,
    isBrowseMenuOpen: shell.isBrowseMenuOpen,
    setIsBrowseMenuOpen: shell.setIsBrowseMenuOpen,
    isSettingsOpen: shell.isSettingsOpen,
    setIsSettingsOpen: shell.setIsSettingsOpen,
    isTvDevice: shell.isTvDevice,
    setIsIptvTab: shell.setIsIptvTab,
    selectionMode: playlistsAndBatch.selectionMode,
    clearSelection: playlistsAndBatch.clearSelection,
    selectedGroup: libraryView.selectedGroup,
    selectedPlaylistId: libraryView.selectedPlaylistId,
    selectedSmartPlaylistId: libraryView.selectedSmartPlaylistId,
    clearSelectedCollections: () => {
      libraryView.setSelectedGroup(null);
      libraryView.setSelectedPlaylistId(null);
      libraryView.setSelectedSmartPlaylistId(null);
    },
    browseMode: libraryView.browseMode,
    resetBrowseModeToSongs: () => libraryView.setBrowseMode('songs'),
  });

  const openPlayer = () => {
    prefs.refreshSystemVolume(() => setIsPlayerOpen(true));
  };

  return {
    ...shell,
    isLightTheme,
    colors,
    styles,
    audioGraph,
    persistence,
    prefs,
    engine,
    libraryView,
    sessionPersistence,
    queueActions,
    musicImport,
    dropFolder,
    aiSync,
    trackCrud,
    playlistsAndBatch,
    backupAndAnalytics,
    changeEqualizerSettings,
    openPlayer,
  };
}

export type MusicAppController = ReturnType<typeof useMusicAppController>;
