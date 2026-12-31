import { useCallback, useEffect, useMemo, useRef } from 'react';
import { THEME_COLORS } from '../../constants/theme';
import {
  findSimilarTracksAsync,
  orderTracksSmoothlyAsync,
} from '../../services/musicAi/musicAiRecommendations';
import { createMusicStyles } from '../../styles/music/musicStyles';
import { EQUALIZER_PRESETS, type EqualizerSettings } from '../../types/equalizer';
import { type Track } from '../../types/music';
import { effectiveTrackVolume } from '../../utils/music/importHelpers';
import { useAppUpdate } from '../useAppUpdate';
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
  const sleepFadeBridgeRef = useRef<(scale: number) => void>(() => {});
  const persistSessionBridgeRef = useRef<() => void>(() => {});
  const saveQueueUndoBridgeRef = useRef<(label: string) => void>(() => {});
  const sortedTracksBridgeRef = useRef<Track[]>([]);
  const dropScanBridgeRef = useRef<() => void>(() => {});
  const backgroundPauseBridgeRef = useRef<() => void>(() => {});
  const syncSnapshotsBridgeRef = useRef<(tracks: Track[]) => void>(() => {});
  const setAudioRouteNameBridgeRef = useRef<(name: string) => void>(() => {});

  const handleReconcileQueue = useCallback((ids: Set<string>) => {
    reconcileQueueBridgeRef.current(ids);
  }, []);

  const persistence = useMusicPersistence({
    setNotice,
    onReconcileQueue: handleReconcileQueue,
  });

  const isLightTheme = persistence.theme === 'light';
  const colors = THEME_COLORS[persistence.theme];
  const styles = useMemo(() => createMusicStyles(colors, isLightTheme), [colors, isLightTheme]);

  const audioGraph = useMusicAudioGraph({ setNotice });

  const setAudioRouteNameBridge = useCallback((name: string) => {
    setAudioRouteNameBridgeRef.current(name);
  }, []);
  const getNotificationCurrentTrack = useCallback(
    () => notificationBridgeRef.current.getCurrentTrack(),
    [],
  );
  const getNotificationPlaybackQueue = useCallback(
    () => notificationBridgeRef.current.getPlaybackQueue(),
    [],
  );
  const getNotificationPlaybackTiming = useCallback(
    () => notificationBridgeRef.current.getPlaybackTiming(),
    [],
  );
  const getNotificationPlaybackSpeed = useCallback(
    () => notificationBridgeRef.current.getPlaybackSpeed(),
    [],
  );
  const getNotificationSkipInterval = useCallback(
    () => notificationBridgeRef.current.getSkipInterval(),
    [],
  );
  const getNotificationIsRepeatAll = useCallback(
    () => notificationBridgeRef.current.getIsRepeatAll(),
    [],
  );
  const notificationActionHandlers = useMemo(
    () => ({
      play: () => notificationBridgeRef.current.play(),
      pause: () => notificationBridgeRef.current.pause(),
      next: () => notificationBridgeRef.current.next(),
      previous: () => notificationBridgeRef.current.previous(),
      seek: (s: number) => notificationBridgeRef.current.seek(s),
      skipForward: (s: number) => notificationBridgeRef.current.skipForward(s),
      skipBackward: (s: number) => notificationBridgeRef.current.skipBackward(s),
      stop: () => notificationBridgeRef.current.stop(),
      dismiss: () => notificationBridgeRef.current.dismiss(),
      getInterruptedCheck: () => notificationBridgeRef.current.getInterruptedCheck(),
    }),
    [],
  );

  const notifications = useMusicNotifications({
    setNotice,
    setAudioRouteName: setAudioRouteNameBridge,
    getCurrentTrack: getNotificationCurrentTrack,
    getPlaybackQueue: getNotificationPlaybackQueue,
    getPlaybackTiming: getNotificationPlaybackTiming,
    getPlaybackSpeed: getNotificationPlaybackSpeed,
    getSkipInterval: getNotificationSkipInterval,
    getIsRepeatAll: getNotificationIsRepeatAll,
    actionHandlers: notificationActionHandlers,
  });

  const handleSleepTimerExpire = useCallback(() => {
    sleepExpireBridgeRef.current();
  }, []);

  const handleApplySleepFadeScale = useCallback((scale: number) => {
    sleepFadeBridgeRef.current(scale);
  }, []);

  const prefs = useMusicPreferences({
    setNotice,
    getCurrentTrack: getNotificationCurrentTrack,
    getPlaybackTiming: getNotificationPlaybackTiming,
    equalizerSettings: audioGraph.equalizerSettings,
    equalizerSettingsRef: audioGraph.equalizerSettingsRef,
    onApplyEqualizerSettings: audioGraph.applyEqualizerSettings,
    onSyncPreampGain: audioGraph.syncPreampGain,
    onSyncWebVolume: audioGraph.syncWebVolume,
    onApplySleepFadeScale: handleApplySleepFadeScale,
    onSleepTimerExpire: handleSleepTimerExpire,
    onUpdateNotificationState: notifications.updateNotification,
    isNotificationActive: notifications.isNotificationActive,
  });

  useEffect(() => {
    setAudioRouteNameBridgeRef.current = prefs.setAudioRouteName;
  }, [prefs.setAudioRouteName]);

  const { applyEqualizerSettings, equalizerSettingsRef, getActiveHandle, isWebGraphConnected } = audioGraph;
  const {
    playerVolumeRef,
    playbackSpeedRef,
    replayGainEnabledRef,
    crossfadeCurveRef,
    fadeOnPlayPauseRef,
  } = prefs;
  const { isNotificationActive, updateNotification } = notifications;

  const changeEqualizerSettings = useCallback(
    (settings: EqualizerSettings) => {
      applyEqualizerSettings(
        settings,
        notificationBridgeRef.current.getCurrentTrack(),
        prefs.replayGainEnabled,
      );
    },
    [applyEqualizerSettings, prefs.replayGainEnabled],
  );

  const getEqualizerSettingsBridge = useCallback(
    () => equalizerSettingsRef.current,
    [equalizerSettingsRef],
  );
  const getPlayerVolumeBridge = useCallback(() => playerVolumeRef.current, [playerVolumeRef]);
  const getPlaybackSpeedBridge = useCallback(() => playbackSpeedRef.current, [playbackSpeedRef]);
  const getReplayGainEnabledBridge = useCallback(
    () => replayGainEnabledRef.current,
    [replayGainEnabledRef],
  );
  const getCrossfadeCurveBridge = useCallback(
    () => crossfadeCurveRef.current,
    [crossfadeCurveRef],
  );
  const getFadeOnPlayPauseBridge = useCallback(
    () => fadeOnPlayPauseRef.current,
    [fadeOnPlayPauseRef],
  );
  const getSortedTracksBridge = useCallback(() => sortedTracksBridgeRef.current, []);
  const handleClosePlayer = useCallback(() => setIsPlayerOpen(false), [setIsPlayerOpen]);
  const handlePersistSessionNow = useCallback(() => persistSessionBridgeRef.current(), []);
  const handleSaveQueueUndoSnapshot = useCallback(
    (label: string) => saveQueueUndoBridgeRef.current(label),
    [],
  );

  const engine = useMusicPlaybackEngine({
    setNotice,
    updateLibrary: persistence.updateLibrary,
    tracksRef: persistence.tracksRef,
    audioContext: audioGraph.audioContext,
    getSlotHandle: audioGraph.getSlotHandle,
    getActiveHandle,
    setActiveSlotHandle: audioGraph.setActiveSlotHandle,
    disconnectSlotSources: audioGraph.disconnectSlotSources,
    connectSlotToAudioGraph: audioGraph.connectSlotToAudioGraph,
    syncPreampGain: audioGraph.syncPreampGain,
    getEqualizerSettings: getEqualizerSettingsBridge,
    getPlayerVolume: getPlayerVolumeBridge,
    getPlaybackSpeed: getPlaybackSpeedBridge,
    getReplayGainEnabled: getReplayGainEnabledBridge,
    getWebGraphConnected: isWebGraphConnected,
    getCrossfadeCurve: getCrossfadeCurveBridge,
    getFadeOnPlayPause: getFadeOnPlayPauseBridge,
    onRecordPlayHistory: persistence.recordPlayHistory,
    onSaveQueueUndoSnapshot: handleSaveQueueUndoSnapshot,
    isShuffling: prefs.isShuffling,
    isRepeating: prefs.isRepeating,
    isRepeatAll: prefs.isRepeatAll,
    gaplessPlayback: prefs.gaplessPlayback,
    crossfadeSeconds: prefs.crossfadeSeconds,
    stopAfterCurrentTrack: prefs.stopAfterCurrentTrack,
    stopAfterCurrentTrackRef: prefs.stopAfterCurrentTrackRef,
    setStopAfterCurrentTrack: prefs.setStopAfterCurrentTrack,
    sortedTracks: getSortedTracksBridge,
    onClosePlayer: handleClosePlayer,
    onPauseIptvIfPlaying: shell.pauseIptvIfPlaying,
    hideNotification: notifications.hideNotification,
    updateNotification,
    isNotificationActive,
    resetInterruption: notifications.resetInterruption,
    onPersistSessionNow: handlePersistSessionNow,
  });

  const libraryView = useMusicLibraryView({
    tracks: persistence.tracks,
    playlists: persistence.playlists,
    smartPlaylists: persistence.smartPlaylists,
    playHistory: persistence.playHistory,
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
    isImporting: musicImport.isImporting,
    isImportingRef: musicImport.isImportingRef,
    tracksRef: persistence.tracksRef,
    trackSourceIndexRef: persistence.trackSourceIndexRef,
    isPickingSystemMediaRef,
    importAudioFiles: musicImport.importAudioFiles,
    scanDirectoryInBatches: musicImport.scanDirectoryInBatches,
    setNotice,
  });

  const syncSnapshotsBridge = useCallback(
    (nextTracks: Track[]) => syncSnapshotsBridgeRef.current(nextTracks),
    [],
  );
  const handleForegroundTransition = useCallback(() => {
    if (!isPickingSystemMediaRef.current) dropScanBridgeRef.current();
  }, [isPickingSystemMediaRef]);
  const handleBackgroundTransition = useCallback(() => {
    backgroundPauseBridgeRef.current();
  }, []);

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
    syncActiveTrackSnapshots: syncSnapshotsBridge,
    onForegroundTransition: handleForegroundTransition,
    onBackgroundTransition: handleBackgroundTransition,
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
    playHistory: persistence.playHistory,
    setPlayHistory: persistence.setPlayHistory,
    theme: persistence.theme,
    setTheme: persistence.setTheme,
    playerTheme: prefs.playerTheme,
    setPlayerTheme: prefs.setPlayerTheme,
    gaplessPlayback: prefs.gaplessPlayback,
    setGaplessPlayback: prefs.setGaplessPlayback,
    crossfadeSeconds: prefs.crossfadeSeconds,
    setCrossfadeSeconds: prefs.setCrossfadeSeconds,
    crossfadeCurve: prefs.crossfadeCurve,
    setCrossfadeCurve: prefs.setCrossfadeCurve,
    fadeOnPlayPause: prefs.fadeOnPlayPause,
    setFadeOnPlayPause: prefs.setFadeOnPlayPause,
    sleepTimerFadeOut: prefs.sleepTimerFadeOut,
    setSleepTimerFadeOut: prefs.setSleepTimerFadeOut,
    replayGainEnabled: prefs.replayGainEnabled,
    setReplayGainEnabled: prefs.setReplayGainEnabled,
    audioRoutePreference: prefs.audioRoutePreference,
    setAudioRoutePreference: prefs.setAudioRoutePreference,
    skipIntervalSeconds: prefs.skipIntervalSeconds,
    setSkipIntervalSeconds: prefs.setSkipIntervalSeconds,
    preservesPitch: prefs.preservesPitch,
    setPreservesPitch: prefs.setPreservesPitch,
    visualizerEnabled: prefs.visualizerEnabled,
    setVisualizerEnabled: prefs.setVisualizerEnabled,
    equalizerSettings: audioGraph.equalizerSettings,
    applyEqualizerSettings: changeEqualizerSettings,
    aiEnabled: aiSync.aiEnabled,
    setAiEnabled: aiSync.setAiEnabled,
    autoEqEnabled: aiSync.autoEqEnabled,
    setAutoEqEnabled: aiSync.setAutoEqEnabled,
    setIptvSettings: persistence.setIptvSettings,
    onIptvRestored: () => setIptvRestoreVersion((v) => v + 1),
    isPickingSystemMediaRef,
    updateLibrary: persistence.updateLibrary,
    updatePlaylists: persistence.updatePlaylists,
    syncActiveTrackSnapshots: engine.syncActiveTrackSnapshots,
    setNotice,
  });

  const appUpdate = useAppUpdate({ setNotice });

  useEffect(() => {
    reconcileQueueBridgeRef.current = engine.reconcileQueueIds;
    sleepExpireBridgeRef.current = engine.handleSleepTimerExpirePlayback;
    sleepFadeBridgeRef.current = (scale: number) => {
      try {
        const handle = getActiveHandle();
        if (!handle || !engine.currentTrackRef.current) return;
        const base = effectiveTrackVolume(
          playerVolumeRef.current,
          engine.currentTrackRef.current,
          replayGainEnabledRef.current,
          isWebGraphConnected(),
        );
        handle.setVolume(Math.max(0, Math.min(1, base * scale)));
      } catch {
        // Sleep fade volume adjustment is best-effort.
      }
    };
    persistSessionBridgeRef.current = sessionPersistence.persistPlaybackSession;
    saveQueueUndoBridgeRef.current = queueActions.saveQueueUndoSnapshot;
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
      getActiveHandle()?.setPlaybackRate(prefs.playbackSpeed);
    } catch {
      // Playback speed is best-effort if the platform handle rejects it.
    }
    if (isNotificationActive() && engine.currentTrackRef.current) {
      updateNotification(
        engine.playbackPlayingRef.current ? 'playing' : 'paused',
        engine.playbackCurrentTimeRef.current,
        engine.currentTrackRef.current,
      );
    }
  }, [
    engine.currentTrack?.id,
    engine.currentTrackRef,
    engine.playbackCurrentTimeRef,
    engine.playbackPlayingRef,
    getActiveHandle,
    isNotificationActive,
    prefs.playbackSpeed,
    updateNotification,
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
    isDrivingModeOpen: shell.isDrivingModeOpen,
    setIsDrivingModeOpen: shell.setIsDrivingModeOpen,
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
    isIptvTab: shell.isIptvTab,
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

  const applyRecommendedAiEq = useCallback(
    (track: Track | null | undefined, silent = false) => {
      const presetName = track?.aiProfile?.recommendedEqPreset;
      if (!presetName) return;
      const preset = EQUALIZER_PRESETS.find((item) => item.name === presetName);
      if (!preset) return;
      changeEqualizerSettings({
        ...audioGraph.equalizerSettingsRef.current,
        enabled: true,
        bands: [...preset.bands],
      });
      if (!silent) {
        setNotice(`Applied AI EQ preset: ${preset.name}`);
      }
    },
    [audioGraph.equalizerSettingsRef, changeEqualizerSettings, setNotice],
  );

  const lastAutoEqTrackIdRef = useRef<string | null>(null);
  useEffect(() => {
    const active = engine.currentTrack;
    if (!aiSync.aiEnabled || !aiSync.autoEqEnabled || !active) return;
    if (lastAutoEqTrackIdRef.current === active.id) return;
    if (!active.aiProfile?.recommendedEqPreset) return;
    lastAutoEqTrackIdRef.current = active.id;
    applyRecommendedAiEq(active, true);
  }, [aiSync.aiEnabled, aiSync.autoEqEnabled, applyRecommendedAiEq, engine.currentTrack]);

  const similarRadioAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    similarRadioAbortRef.current?.abort();
  }, []);

  const playSimilarRadio = useCallback(
    (seedTrack: Track) => {
      similarRadioAbortRef.current?.abort();
      const controller = new AbortController();
      similarRadioAbortRef.current = controller;
      void (async () => {
        try {
          const { tracks: similar, aborted } = await findSimilarTracksAsync(
            seedTrack,
            persistence.tracks,
            { limit: 25, signal: controller.signal },
          );
          if (aborted || controller.signal.aborted) return;
          if (similar.length === 0) {
            setNotice('Analyze more songs with AI to generate a similar radio mix.');
            return;
          }
          const { ordered, aborted: orderAborted } = await orderTracksSmoothlyAsync(
            [seedTrack, ...similar],
            { signal: controller.signal },
          );
          if (orderAborted || controller.signal.aborted) return;
          engine.playTrack(seedTrack, ordered);
          setNotice(
            `Started similar radio from "${seedTrack.title}" (${similar.length} matches).`,
          );
        } finally {
          if (similarRadioAbortRef.current === controller) {
            similarRadioAbortRef.current = null;
          }
        }
      })();
    },
    [engine, persistence.tracks, setNotice],
  );

  const previewTrackHook = useCallback(
    (track: Track) => {
      const startSec = track.aiProfile?.highlightStartSec;
      if (startSec === undefined) return;
      if (engine.currentTrack?.id === track.id) {
        engine.seekTo(startSec);
      } else {
        engine.playTrack(track, undefined, { initialPositionSec: startSec });
      }
      setNotice(`Playing 20s highlight at ${Math.round(startSec)}s`);
    },
    [engine, setNotice],
  );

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
    appUpdate,
    changeEqualizerSettings,
    applyRecommendedAiEq,
    playSimilarRadio,
    previewTrackHook,
    openPlayer,
  };
}

export type MusicAppController = ReturnType<typeof useMusicAppController>;
