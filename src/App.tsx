import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { Platform } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import {
  InAppNotificationProvider,
  type InAppNotificationItem,
} from './components/common/InAppNotification';
import { MusicModals } from './components/music/modals/MusicModals';
import { MusicWorkspace } from './components/music/MusicWorkspace';
import { NowPlayingSheet } from './components/music/nowPlaying/NowPlayingSheet';
import { SLEEP_TIMER_KEY } from './constants/music';
import { getPlayerThemePalette } from './constants/theme';
import { useMusicAppController } from './hooks/music/useMusicAppController';
import { normalizeAbLoopBounds } from './utils/music/musicUtils';
import { nextAvailableQueueIndex } from './utils/music/playbackState';
import { inferNotificationTone } from './utils/notificationTone';
import { type Track } from './types/music';

function MusicPlayer() {
  const c = useMusicAppController();
  const {
    playerArtworkSize,
    notice,
    setNotice,
    iptvCrossTabReminder,
    setIptvCrossTabReminder,
    isPlayerOpen,
    setIsPlayerOpen,
    setIsSettingsOpen,
    setIsIptvTab,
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
    dropFolder,
    trackCrud,
    playlistsAndBatch,
    changeEqualizerSettings,
    applyRecommendedAiEq,
    playSimilarRadio,
    previewTrackHook,
  } = c;

  const upNextIndex = nextAvailableQueueIndex(
    engine.playbackQueue,
    engine.currentTrack?.id,
    1,
    prefs.isRepeatAll,
  );
  const upNextTrack = upNextIndex >= 0 ? engine.playbackQueue[upNextIndex] ?? null : null;
  const playerPalette = useMemo(
    () => getPlayerThemePalette(prefs.playerTheme, persistence.theme),
    [persistence.theme, prefs.playerTheme],
  );
  const {
    previousQueueSnapshot,
    undoQueueChange,
    dismissQueueUndo,
  } = queueActions;
  const notificationItems = useMemo<InAppNotificationItem[]>(() => {
    const list: InAppNotificationItem[] = [];
    const suppressRedundantClearNotice =
      notice === 'Playback queue cleared.' &&
      previousQueueSnapshot?.label === 'clear' &&
      !c.isIptvTab &&
      !isQueueOpen;
    if (notice && !suppressRedundantClearNotice) {
      list.push({
        key: 'music-notice',
        message: notice,
        tone: inferNotificationTone(notice),
        onDismiss: () => setNotice(''),
      });
    }
    if (previousQueueSnapshot && !c.isIptvTab && !isQueueOpen) {
      const undoMessage =
        previousQueueSnapshot.label === 'clear'
          ? 'Queue cleared.'
          : previousQueueSnapshot.label === 'shuffle'
            ? 'Queue shuffled.'
            : 'Queue updated.';
      list.push({
        key: `queue-undo:${previousQueueSnapshot.label}`,
        message: undoMessage,
        tone: 'info',
        autoDismissMs: 0,
        action: {
          label: 'UNDO',
          accessibilityLabel: 'Undo last queue change',
          onPress: undoQueueChange,
        },
        onDismiss: () => {
          dismissQueueUndo();
          if (notice === 'Playback queue cleared.') {
            setNotice('');
          }
        },
      });
    }
    if (iptvCrossTabReminder && !c.isIptvTab) {
      list.push({
        key: `cross-tab-reminder:${iptvCrossTabReminder.id}`,
        message: iptvCrossTabReminder.message,
        tone: 'info',
        autoDismissMs: 0,
        action: {
          label: 'TUNE IN',
          accessibilityLabel: 'Tune in to reminded programme',
          onPress: () => {
            iptvCrossTabReminder.onTuneIn();
            setIptvCrossTabReminder(null);
          },
        },
        onDismiss: () => setIptvCrossTabReminder(null),
      });
    }
    return list;
  }, [
    c.isIptvTab,
    dismissQueueUndo,
    iptvCrossTabReminder,
    isQueueOpen,
    notice,
    previousQueueSnapshot,
    setIptvCrossTabReminder,
    setNotice,
    undoQueueChange,
  ]);

  return (
    <InAppNotificationProvider
      colors={playerPalette}
      isLightTheme={isLightTheme}
      items={notificationItems}
      reduceMotion={prefs.reduceMotion}
    >
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style={isLightTheme ? 'dark' : 'light'} />

      <MusicWorkspace c={c} />

      <NowPlayingSheet
        visible={isPlayerOpen}
        track={engine.currentTrack}
        theme={persistence.theme}
        isLight={isLightTheme}
        colors={{ accent: colors.accent, border: colors.border }}
        styles={styles}
        artworkSize={playerArtworkSize}
        playerTheme={prefs.playerTheme}
        playback={engine.playback}
        playbackSpeed={prefs.playbackSpeed}
        preservesPitch={prefs.preservesPitch}
        playerVolume={prefs.playerVolume}
        isShuffling={prefs.isShuffling}
        isRepeating={prefs.isRepeating}
        isRepeatAll={prefs.isRepeatAll}
        sleepTimerEndsAt={prefs.sleepTimerEndsAt}
        sleepTimerRemainingMinutes={prefs.sleepTimerRemainingMinutes}
        playbackQueueLength={engine.playbackQueue.length}
        equalizerLoaded={
          Platform.OS === 'web' ? audioGraph.audioContext !== null : prefs.equalizerLoaded
        }
        onClose={() => setIsPlayerOpen(false)}
        onOpenSleepTimer={() => prefs.setIsSleepTimerOpen(true)}
        onOpenQueue={() => {
          setIsAddingQueueTracks(false);
          setIsQueueOpen(true);
        }}
        onOpenEqualizer={() => {
          if (Platform.OS === 'web' && audioGraph.audioContext === null) {
            setNotice('Web Audio equalizer is unsupported in this browser.');
          } else {
            setIsEqualizerOpen(true);
          }
        }}
        onSeek={engine.seekTo}
        onVolumeChange={prefs.changeVolume}
        onPlaybackSpeedChange={prefs.setPlaybackSpeed}
        onTogglePreservesPitch={() => prefs.setPreservesPitch((v) => !v)}
        onToggleShuffle={queueActions.toggleShuffle}
        onPrevious={() => engine.handleSkipPress(-1)}
        onPreviousPressIn={engine.handleSkipPressIn}
        onPreviousLongPress={() => engine.startSeeking(-1)}
        onNext={() => engine.handleSkipPress(1)}
        onNextPressIn={engine.handleSkipPressIn}
        onNextLongPress={() => engine.startSeeking(1)}
        onPressOut={engine.stopSeeking}
        onTogglePlayback={engine.togglePlayback}
        onStopPlayback={engine.stopPlayback}
        onRepeatChange={() => {
          if (!prefs.isRepeating && !prefs.isRepeatAll) {
            engine.cancelPendingCrossfade();
            prefs.setStopAfterCurrentTrack(false);
            prefs.setIsRepeating(true);
          } else if (prefs.isRepeating) {
            prefs.setIsRepeating(false);
            prefs.setIsRepeatAll(true);
          } else {
            prefs.setIsRepeatAll(false);
          }
        }}
        onToggleFavorite={() => {
          if (engine.currentTrack) trackCrud.toggleTrackFavorite(engine.currentTrack);
        }}
        abLoop={{
          a: engine.abLoop.a,
          b: engine.abLoop.b,
          active:
            normalizeAbLoopBounds(
              engine.abLoop.a,
              engine.abLoop.b,
              engine.playback.duration,
            ) !== null,
        }}
        onSetLoopA={() => {
          const nextA = Math.max(0, engine.playback.currentTime);
          engine.setAbLoop((prev) => ({
            a: nextA,
            b: prev.b !== null && prev.b - nextA >= 0.5 ? prev.b : null,
          }));
        }}
        onSetLoopB={() => {
          const nextB = Math.max(0, engine.playback.currentTime);
          const effectiveA = engine.abLoop.a ?? 0;
          if (nextB - effectiveA < 0.5) {
            setNotice('Loop end must be at least 0.5 seconds after loop start.');
            return;
          }
          engine.setAbLoop({ a: effectiveA, b: nextB });
        }}
        onClearAbLoop={() => engine.setAbLoop({ a: null, b: null })}
        onAddBookmark={(label) => {
          if (engine.currentTrack) {
            trackCrud.addTrackBookmark(engine.currentTrack, engine.playback.currentTime, label);
          }
        }}
        onDeleteBookmark={(bookmarkId) => {
          if (engine.currentTrack) trackCrud.deleteTrackBookmark(engine.currentTrack, bookmarkId);
        }}
        lrcLines={libraryView.currentLrcLines}
        activeLrcIndex={libraryView.activeLrcIndex}
        skipIntervalSeconds={prefs.skipIntervalSeconds}
        onSkipIntervalChange={prefs.setSkipIntervalSeconds}
        onToggleRememberPosition={() => {
          if (engine.currentTrack) trackCrud.toggleTrackRememberPosition(engine.currentTrack);
        }}
        visualizerEnabled={prefs.visualizerEnabled}
        onToggleVisualizer={() => prefs.setVisualizerEnabled((v) => !v)}
        getSpectrumBins={audioGraph.getSpectrumBins}
        upNextTrack={upNextTrack}
        reduceMotion={prefs.reduceMotion}
        onGoToArtist={(track) => {
          setIsPlayerOpen(false);
          setIsSettingsOpen(false);
          setIsIptvTab(false);
          libraryView.navigateToArtist(track);
        }}
        onGoToAlbum={(track) => {
          setIsPlayerOpen(false);
          setIsSettingsOpen(false);
          setIsIptvTab(false);
          libraryView.navigateToAlbum(track);
        }}
        onOpenTrackOptions={(track) => {
          setIsPlayerOpen(false);
          setTrackOptionsTrack(track);
        }}
        onOpenDrivingMode={() => {
          setIsPlayerOpen(false);
          setIsDrivingModeOpen(true);
        }}
        onPlaySimilarRadio={
          engine.currentTrack ? () => playSimilarRadio(engine.currentTrack!) : undefined
        }
        onPreviewHook={
          engine.currentTrack?.aiProfile?.highlightStartSec !== undefined
            ? () => previewTrackHook(engine.currentTrack!)
            : undefined
        }
        onApplyAiEq={
          engine.currentTrack?.aiProfile?.recommendedEqPreset
            ? () => applyRecommendedAiEq(engine.currentTrack)
            : undefined
        }
        onNotice={setNotice}
      />

      <MusicModals
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        playerTheme={prefs.playerTheme}
        tracks={persistence.tracks}
        playlists={persistence.playlists}
        playlistsReady={persistence.playlistsReady}
        currentTrack={engine.currentTrack}
        playbackQueue={engine.playbackQueue}
        queueRowOffsets={queueActions.queueRowOffsets}
        isQueueOpen={isQueueOpen}
        isAddingQueueTracks={isAddingQueueTracks}
        draggingQueueTrackId={draggingQueueTrackId}
        onCloseQueue={() => setIsQueueOpen(false)}
        onToggleAddingQueueTracks={() => setIsAddingQueueTracks((value) => !value)}
        onClearQueue={() => {
          queueActions.saveQueueUndoSnapshot('clear');
          engine.flushPendingListeningSeconds();
          engine.clearCurrentPlayback(true);
          engine.setPlaybackQueueSynced([]);
          setIsPlayerOpen(false);
          sessionPersistence.persistPlaybackSession();
          setNotice('Playback queue cleared.');
        }}
        onAddTrackToQueue={(track) => queueActions.addTracksToQueue([track], track.title)}
        onMoveQueueTrack={queueActions.moveQueueTrack}
        onQueueDragStateChange={setDraggingQueueTrackId}
        onRemoveQueueTrack={queueActions.removeQueueTrack}
        onJumpToQueueTrack={(track) => {
          engine.playTrack(track, engine.playbackQueue);
          setIsQueueOpen(false);
        }}
        onUndoQueueChange={queueActions.undoQueueChange}
        canUndoQueueChange={queueActions.previousQueueSnapshot !== null}
        onSmoothOrderQueue={queueActions.smoothOrderQueue}
        onSaveQueueAsPlaylist={() => void queueActions.saveQueueAsPlaylist()}
        trackOptionsTrack={trackOptionsTrack}
        onCloseTrackOptions={() => setTrackOptionsTrack(null)}
        onRestoreTrack={() => {
          setTrackOptionsTrack(null);
          void dropFolder.scanExistingMusicFolder();
        }}
        onAddOptionTrackToQueue={() => {
          if (trackOptionsTrack) {
            queueActions.addTracksToQueue([trackOptionsTrack], trackOptionsTrack.title);
          }
          setTrackOptionsTrack(null);
        }}
        onPlayOptionTrackNext={() => {
          if (trackOptionsTrack) queueActions.playTrackNext(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onPlayOptionTrackSimilarRadio={() => {
          if (trackOptionsTrack) playSimilarRadio(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onPreviewOptionTrackHook={() => {
          if (trackOptionsTrack) previewTrackHook(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onToggleOptionTrackFavorite={() => {
          if (trackOptionsTrack) trackCrud.toggleTrackFavorite(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onToggleOptionTrackRememberPosition={() => {
          if (trackOptionsTrack) trackCrud.toggleTrackRememberPosition(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onOpenOptionTrackBookmarks={() => {
          if (trackOptionsTrack) {
            if (engine.currentTrack?.id !== trackOptionsTrack.id) {
              engine.playTrack(trackOptionsTrack);
            }
            setIsPlayerOpen(true);
          }
          setTrackOptionsTrack(null);
        }}
        onManageOptionTrackPlaylists={() => {
          if (trackOptionsTrack) playlistsAndBatch.setPlaylistTrack(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onEditOptionTrackMetadata={() => {
          if (trackOptionsTrack) playlistsAndBatch.openMetadataEditor(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onViewOptionTrackDetails={() => {
          if (trackOptionsTrack) setDetailsTrack(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onChangeOptionTrackArtwork={() => {
          if (trackOptionsTrack) void trackCrud.changeTrackArtwork(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onClearOptionTrackArtwork={() => {
          if (trackOptionsTrack) void trackCrud.clearTrackArtwork(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        onRemoveOptionTrack={() => {
          if (trackOptionsTrack) trackCrud.removeTrack(trackOptionsTrack);
          setTrackOptionsTrack(null);
        }}
        detailsTrack={detailsTrack}
        onCloseDetailsTrack={() => setDetailsTrack(null)}
        playlistTrack={playlistsAndBatch.playlistTrack}
        onClosePlaylistTrack={() => playlistsAndBatch.setPlaylistTrack(null)}
        onCreatePlaylistWithTrack={(trackId) =>
          playlistsAndBatch.openPlaylistEditor(undefined, trackId)
        }
        onTogglePlaylistTrack={(playlist, track, updatedAt) =>
          void playlistsAndBatch.togglePlaylistTrack(playlist, track, updatedAt)
        }
        isMetadataEditorOpen={playlistsAndBatch.isMetadataEditorOpen}
        metadataEditorFields={playlistsAndBatch.metadataEditorFields}
        isLookingUpOnlineMetadata={playlistsAndBatch.isLookingUpMetadata}
        onCloseMetadataEditor={() => playlistsAndBatch.setIsMetadataEditorOpen(false)}
        onMetadataEditorFieldsChange={playlistsAndBatch.setMetadataEditorFields}
        onLookupOnlineMetadata={() => void playlistsAndBatch.lookupTrackTagsOnline()}
        onSaveMetadataEditor={() => void playlistsAndBatch.saveMetadataEditor()}
        isPlaylistEditorOpen={playlistsAndBatch.isPlaylistEditorOpen}
        isEditingExistingPlaylist={Boolean(playlistsAndBatch.playlistEditorId)}
        playlistName={playlistsAndBatch.playlistName}
        playlistFormError={playlistsAndBatch.playlistFormError}
        onClosePlaylistEditor={playlistsAndBatch.closePlaylistEditor}
        onPlaylistNameChange={(name) => {
          playlistsAndBatch.setPlaylistName(name);
          playlistsAndBatch.setPlaylistFormError('');
        }}
        onSavePlaylistEditor={() => void playlistsAndBatch.savePlaylistEditor()}
        duplicateReviewGroups={trackCrud.duplicateReviewGroups}
        resolvingDuplicateGroupKeys={trackCrud.resolvingDuplicateGroupKeys}
        onCloseDuplicateReview={() => trackCrud.setDuplicateReviewGroups([])}
        onAutoPruneDuplicates={() => void trackCrud.autoPruneDuplicates()}
        onKeepDuplicateTrack={trackCrud.keepDuplicateTrack}
        isSmartBuilderOpen={playlistsAndBatch.isSmartBuilderOpen}
        isEditingSmartPlaylist={Boolean(playlistsAndBatch.editingSmartPlaylistId)}
        smartBuilderName={playlistsAndBatch.smartBuilderName}
        smartBuilderMatchAll={playlistsAndBatch.smartBuilderMatchAll}
        smartBuilderRules={playlistsAndBatch.smartBuilderRules}
        smartBuilderSortBy={playlistsAndBatch.smartBuilderSortBy}
        smartBuilderSortDirection={playlistsAndBatch.smartBuilderSortDirection}
        smartBuilderLimit={playlistsAndBatch.smartBuilderLimit}
        onCloseSmartBuilder={() => playlistsAndBatch.setIsSmartBuilderOpen(false)}
        onSmartBuilderNameChange={playlistsAndBatch.setSmartBuilderName}
        onSmartBuilderMatchAllChange={playlistsAndBatch.setSmartBuilderMatchAll}
        onSmartBuilderRulesChange={playlistsAndBatch.setSmartBuilderRules}
        onSmartBuilderSortByChange={playlistsAndBatch.setSmartBuilderSortBy}
        onSmartBuilderSortDirectionChange={playlistsAndBatch.setSmartBuilderSortDirection}
        onSmartBuilderLimitChange={playlistsAndBatch.setSmartBuilderLimit}
        onSaveSmartPlaylist={playlistsAndBatch.saveSmartPlaylist}
        batchPlaylistModalOpen={playlistsAndBatch.batchPlaylistModalOpen}
        selectedCount={playlistsAndBatch.selectedTrackIds.size}
        onCloseBatchPlaylistModal={() => playlistsAndBatch.setBatchPlaylistModalOpen(false)}
        onCreateNewFromBatchSelection={playlistsAndBatch.openPlaylistEditorFromBatchSelection}
        onBatchAddToPlaylist={(playlist) => void playlistsAndBatch.batchAddToPlaylist(playlist)}
        batchMetadataModalOpen={playlistsAndBatch.batchMetadataModalOpen}
        batchTagDraft={playlistsAndBatch.batchTagDraft}
        onCloseBatchMetadataModal={() => playlistsAndBatch.setBatchMetadataModalOpen(false)}
        onBatchTagDraftChange={playlistsAndBatch.setBatchTagDraft}
        onBatchCleanupTags={(action) => void playlistsAndBatch.batchCleanupTags(action)}
        onSaveBatchMetadata={() => void playlistsAndBatch.saveBatchMetadata()}
        isSleepTimerOpen={prefs.isSleepTimerOpen}
        sleepTimerMinutes={prefs.sleepTimerMinutes}
        sleepTimerEndsAt={prefs.sleepTimerEndsAt}
        stopAfterCurrentTrack={prefs.stopAfterCurrentTrack}
        sleepTimerFadeOut={prefs.sleepTimerFadeOut}
        onCloseSleepTimer={() => prefs.setIsSleepTimerOpen(false)}
        onExtendSleepTimer={prefs.extendSleepTimer}
        onToggleSleepTimerFadeOut={() => prefs.setSleepTimerFadeOut((v) => !v)}
        onToggleStopAfterTrack={() => {
          const next = !prefs.stopAfterCurrentTrack;
          prefs.setStopAfterCurrentTrack(next);
          if (next) {
            engine.cancelPendingCrossfade();
            if (prefs.isRepeating) prefs.setIsRepeating(false);
            prefs.setSleepTimerMinutes(0);
            prefs.setSleepTimerEndsAt(null);
            prefs.setSleepTimerRemainingMinutes(0);
            void AsyncStorage.removeItem(SLEEP_TIMER_KEY).catch(() => undefined);
          }
          setNotice(
            next
              ? 'Playback will stop after the current song finishes.'
              : 'Stop after current song canceled.',
          );
          prefs.setIsSleepTimerOpen(false);
        }}
        onSelectSleepTimer={(minutes) => {
          prefs.setStopAfterCurrentTrack(false);
          prefs.setSleepTimerMinutes(minutes);
          const endAt = minutes > 0 ? Date.now() + minutes * 60_000 : null;
          prefs.setSleepTimerEndsAt(endAt);
          prefs.setSleepTimerRemainingMinutes(minutes);
          if (endAt === null) {
            void AsyncStorage.removeItem(SLEEP_TIMER_KEY).catch(() => undefined);
          }
          setNotice(
            minutes > 0 ? `Sleep timer set for ${minutes} minutes.` : 'Sleep timer canceled.',
          );
          prefs.setIsSleepTimerOpen(false);
        }}
        isDrivingModeOpen={isDrivingModeOpen}
        drivingPlayback={engine.playback}
        skipIntervalSeconds={prefs.skipIntervalSeconds}
        onCloseDrivingMode={() => setIsDrivingModeOpen(false)}
        onDrivingTogglePlayback={engine.togglePlayback}
        onDrivingPrevious={() => engine.handleSkipPress(-1)}
        onDrivingNext={() => engine.handleSkipPress(1)}
        onDrivingSeek={engine.seekTo}
        onDrivingToggleFavorite={() => {
          if (engine.currentTrack) trackCrud.toggleTrackFavorite(engine.currentTrack);
        }}
        onDrivingShuffleLibrary={() => {
          const playable = persistence.tracks.filter((t) => t.unavailable !== true);
          queueActions.startShuffle(playable);
        }}
        onDrivingPlayPlaylist={(playlist) => {
          const list = playlist.trackIds
            .map((id) => libraryView.tracksById.get(id))
            .filter((t): t is Track => Boolean(t && t.unavailable !== true));
          if (list[0]) engine.playTrack(list[0], list);
        }}
        isEqualizerOpen={isEqualizerOpen}
        equalizerSettings={audioGraph.equalizerSettings}
        customEqPresets={prefs.customEqPresets}
        audioRouteName={prefs.audioRouteName}
        onCloseEqualizer={() => setIsEqualizerOpen(false)}
        onEqualizerChange={changeEqualizerSettings}
        onSaveCustomEqPreset={prefs.saveCustomEqPreset}
        onRenameCustomEqPreset={prefs.renameCustomEqPreset}
        onDeleteCustomEqPreset={prefs.deleteCustomEqPreset}
      />
    </SafeAreaView>
    </InAppNotificationProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <MusicPlayer />
    </SafeAreaProvider>
  );
}
