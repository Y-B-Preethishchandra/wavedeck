import React, { useMemo, useRef, type ComponentRef } from 'react';
import { BlurTargetView } from 'expo-blur';
import { StyleSheet, View } from 'react-native';
import { BROWSE_MENU_MODES } from '../../constants/music';
import { getPlayerThemePalette } from '../../constants/theme';
import { type MusicAppController } from '../../hooks/music/useMusicAppController';
import { type Track } from '../../types/music';
import { evaluateSmartPlaylist } from '../../utils/music/smartPlaylists';
import { inferNotificationTone } from '../../utils/notificationTone';
import { BottomDock } from '../common/BottomDock';
import { InAppNotificationHost } from '../common/InAppNotification';
import IPTVScreen from '../iptv/IPTVScreen';
import { AudioHost } from './AudioHost';
import { IptvMiniPlayerBar } from './IptvMiniPlayerBar';
import { LibraryView } from './LibraryView';
import { MusicSettingsView } from './MusicSettingsView';

interface MusicWorkspaceProps {
  c: MusicAppController;
}

export function MusicWorkspace({ c }: MusicWorkspaceProps) {
  const {
    insets,
    isTvDevice,
    libraryBlurTarget,
    notice,
    setNotice,
    isSettingsOpen,
    setIsSettingsOpen,
    isPlayerOpen,
    isQueueOpen,
    isEqualizerOpen,
    isDrivingModeOpen,
    setIsDrivingModeOpen,
    isIptvTab,
    setIsIptvTab,
    hasVisitedIptvTab,
    setHasVisitedIptvTab,
    isBrowseMenuOpen,
    setIsBrowseMenuOpen,
    setTrackOptionsTrack,
    iptvRestoreVersion,
    iptvMiniState,
    setIptvMiniState,
    iptvMiniControlRef,
    toggleIptvPlayPause,
    toggleIptvKeepAcrossTabs,
    stopIptvPlayback,
    isLightTheme,
    colors,
    styles,
    audioGraph,
    persistence,
    prefs,
    engine,
    libraryView,
    queueActions,
    musicImport,
    dropFolder,
    aiSync,
    trackCrud,
    playlistsAndBatch,
    backupAndAnalytics,
    appUpdate,
    openPlayer,
  } = c;

  const iptvBlurTarget = useRef<ComponentRef<typeof View> | null>(null);

  const playerPalette = useMemo(
    () => getPlayerThemePalette(prefs.playerTheme, persistence.theme),
    [persistence.theme, prefs.playerTheme],
  );

  return (
    <>
      {engine.currentTrack && (
        <AudioHost
          track={engine.currentTrack}
          incomingTrack={engine.incomingTrack}
          activeSlot={engine.activeAudioSlot}
          audioContext={audioGraph.audioContext}
          isRepeating={prefs.isRepeating}
          playbackSpeed={prefs.playbackSpeed}
          preservesPitch={prefs.preservesPitch}
          gaplessPlayback={prefs.gaplessPlayback}
          refA={audioGraph.audioRefA}
          refB={audioGraph.audioRefB}
          onEnded={engine.onAudioEnded}
          onError={engine.onAudioError}
          onLoad={engine.onAudioLoad}
          onPause={engine.onAudioPause}
          onPlay={engine.onAudioPlay}
          onStatus={engine.onAudioStatus}
          style={styles.audioHost}
        />
      )}
      {hasVisitedIptvTab && (
        <BlurTargetView
          ref={iptvBlurTarget}
          style={[
            styles.libraryBlurTarget,
            { backgroundColor: colors.background },
            !isIptvTab &&
              (iptvMiniState?.keepPlayingAcrossTabs
                ? styles.backgroundActiveTab
                : styles.hiddenTab),
          ]}
        >
          <IPTVScreen
            active={isIptvTab}
            restoreVersion={iptvRestoreVersion}
            bottomInset={
              isTvDevice
                ? Math.max(insets.bottom, 20)
                : (engine.currentTrack ? 196 : 128) + insets.bottom
            }
            settings={persistence.iptvSettings}
            onSettingsChange={persistence.updateIptvSettings}
            theme={persistence.theme}
            sleepTimerRemainingMinutes={prefs.sleepTimerRemainingMinutes}
            sleepTimerPauseVersion={prefs.iptvSleepPauseVersion}
            onOpenSleepTimer={() => prefs.setIsSleepTimerOpen(true)}
            onMiniPlayerStateChange={setIptvMiniState}
            miniControlRef={iptvMiniControlRef}
            onOpenSettings={
              isTvDevice
                ? () => {
                    setIsIptvTab(false);
                    setIsSettingsOpen(true);
                  }
                : undefined
            }
            onActivateTab={() => {
              setIsIptvTab(true);
              setIsSettingsOpen(false);
            }}
          />
        </BlurTargetView>
      )}
      {(!isTvDevice || isSettingsOpen) && (
        <BlurTargetView
          ref={libraryBlurTarget}
          style={[
            styles.libraryBlurTarget,
            { backgroundColor: colors.background, overflow: 'hidden' },
            isIptvTab && styles.hiddenTab,
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { overflow: 'hidden' },
            ]}
          >
            <View
              style={{
                position: 'absolute',
                top: -120,
                right: -80,
                width: 340,
                height: 340,
                borderRadius: 170,
                backgroundColor: playerPalette.ambientTint,
                opacity: 0.7,
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: -140,
                left: -90,
                width: 320,
                height: 320,
                borderRadius: 160,
                backgroundColor: colors.selectedSurface,
                opacity: 0.5,
              }}
            />
          </View>
          {isSettingsOpen ? (
            <MusicSettingsView
              theme={persistence.theme}
              isLightTheme={isLightTheme}
              themeReady={persistence.themeReady}
              isTvDevice={isTvDevice}
              bottomPadding={
                isTvDevice
                  ? Math.max(insets.bottom, 24)
                  : (engine.currentTrack ? 196 : 128) + insets.bottom
              }
              colors={colors}
              styles={styles}
              iptvMiniState={iptvMiniState}
              gaplessPlayback={prefs.gaplessPlayback}
              replayGainEnabled={prefs.replayGainEnabled}
              visualizerEnabled={prefs.visualizerEnabled}
              skipIntervalSeconds={prefs.skipIntervalSeconds}
              crossfadeSeconds={prefs.crossfadeSeconds}
              crossfadeCurve={prefs.crossfadeCurve}
              fadeOnPlayPause={prefs.fadeOnPlayPause}
              sleepTimerFadeOut={prefs.sleepTimerFadeOut}
              playHistoryCount={persistence.playHistory.length}
              playerTheme={prefs.playerTheme}
              audioRouteName={prefs.audioRouteName}
              audioRoutePreference={prefs.audioRoutePreference}
              tracks={persistence.tracks}
              analyticsTracks={backupAndAnalytics.analyticsTracks}
              listeningHistorySummary={backupAndAnalytics.listeningHistorySummary}
              analyticsRange={backupAndAnalytics.analyticsRange}
              duplicateGroupCount={trackCrud.duplicateGroupCount}
              aiEnabled={aiSync.aiEnabled}
              autoEqEnabled={aiSync.autoEqEnabled}
              iptvAiEnabled={persistence.iptvSettings.aiEnabled !== false}
              aiSettingsReady={aiSync.aiSettingsReady}
              aiAnalyzedCount={aiSync.aiAnalyzedCount}
              aiFailedCount={aiSync.aiFailedCount}
              isAiAnalyzing={aiSync.isAiAnalyzing}
              isAiReanalyzingAll={aiSync.isAiReanalyzingAll}
              isImporting={musicImport.isImporting}
              isLoading={persistence.isLoading}
              isScanningDropFolder={dropFolder.isScanningDropFolder}
              importProgress={musicImport.importProgress}
              dropFolderUri={dropFolder.dropFolderUri}
              dropFolderScanProgress={dropFolder.dropFolderScanProgress}
              ignoredDropSourcesCount={dropFolder.ignoredDropSources.length}
              onBackFromSettings={() => {
                setIsSettingsOpen(false);
                if (isTvDevice) setIsIptvTab(true);
              }}
              onReturnToIptvFromTv={() => {
                setIsSettingsOpen(false);
                setIsIptvTab(true);
              }}
              onIptvTogglePlayPause={toggleIptvPlayPause}
              onIptvToggleKeepAcrossTabs={toggleIptvKeepAcrossTabs}
              onIptvStopPlayback={stopIptvPlayback}
              onToggleTheme={() => persistence.setTheme(isLightTheme ? 'dark' : 'light')}
              onToggleGaplessPlayback={() => prefs.setGaplessPlayback((value) => !value)}
              onToggleReplayGain={() => prefs.setReplayGainEnabled((value) => !value)}
              onToggleVisualizer={() => prefs.setVisualizerEnabled((value) => !value)}
              onSkipIntervalChange={prefs.setSkipIntervalSeconds}
              onCrossfadeSecondsChange={prefs.setCrossfadeSeconds}
              onCrossfadeCurveChange={prefs.setCrossfadeCurve}
              onToggleFadeOnPlayPause={() => prefs.setFadeOnPlayPause((v) => !v)}
              onToggleSleepTimerFadeOut={() => prefs.setSleepTimerFadeOut((v) => !v)}
              onClearPlayHistory={() => {
                persistence.clearPlayHistory();
                setNotice('Play history cleared.');
              }}
              onPlayerThemeChange={prefs.setPlayerTheme}
              onAudioRoutePreferenceChange={prefs.setAudioRoutePreference}
              onAnalyticsRangeChange={backupAndAnalytics.setAnalyticsRange}
              onExportAnalytics={() => void backupAndAnalytics.exportAnalytics()}
              onResetAnalytics={backupAndAnalytics.resetAnalytics}
              onExportM3u8={() => void backupAndAnalytics.exportM3u8()}
              onImportM3u8={() => void backupAndAnalytics.importM3u8()}
              onExportLibraryBackup={() => void backupAndAnalytics.exportLibraryBackup()}
              onImportLibraryBackup={() => void backupAndAnalytics.importLibraryBackup()}
              onOpenDuplicateReview={trackCrud.openDuplicateReview}
              onToggleAiFeatures={() => void aiSync.toggleAiFeatures()}
              onToggleAutoEq={() => void aiSync.toggleAutoEqEnabled()}
              onToggleIptvAi={() => {
                const nextEnabled = persistence.iptvSettings.aiEnabled === false;
                persistence.updateIptvSettings({
                  ...persistence.iptvSettings,
                  aiEnabled: nextEnabled,
                });
                setNotice(
                  nextEnabled
                    ? 'IPTV on-device AI features enabled.'
                    : 'IPTV on-device AI features disabled.',
                );
              }}
              onRetryFailedAiAnalysis={() => void aiSync.retryFailedAiAnalysis()}
              onReanalyzeAllTracks={() => void aiSync.reanalyzeAllTracks()}
              onImportSongs={() => void musicImport.importSongs()}
              onImportMusicFolder={() => void musicImport.importMusicFolder()}
              onCancelMusicImport={musicImport.cancelMusicImport}
              onScanExistingMusicFolder={() => void dropFolder.scanExistingMusicFolder()}
              onCancelMusicFolderScan={dropFolder.cancelMusicFolderScan}
              onChooseDropFolder={() => void dropFolder.chooseDropFolder()}
              onTriggerManualDropFolderScan={dropFolder.triggerManualDropFolderScan}
              onResetIgnoredDropSources={dropFolder.resetIgnoredDropSources}
              appUpdate={appUpdate}
            />
          ) : (
            <LibraryView
              libraryItems={libraryView.libraryItems}
              alphaIndexEntries={libraryView.alphaIndexEntries}
              tracks={persistence.tracks}
              visibleTracks={libraryView.visibleTracks}
              tracksById={libraryView.tracksById}
              playlists={persistence.playlists}
              allSmartPlaylists={libraryView.allSmartPlaylists}
              sortedTracks={libraryView.sortedTracks}
              currentTrack={engine.currentTrack}
              isPlaying={engine.playback.playing}
              browseMode={libraryView.browseMode}
              selectedGroup={libraryView.selectedGroup}
              selectedPlaylist={libraryView.selectedPlaylist}
              selectedSmartPlaylist={libraryView.selectedSmartPlaylist}
              activeModeLabel={libraryView.activeModeLabel}
              listingPlaylists={libraryView.listingPlaylists}
              listingGroups={libraryView.listingGroups}
              currentCount={libraryView.currentCount}
              fixedHistoryView={libraryView.fixedHistoryView}
              sortOptionsForView={libraryView.sortOptionsForView}
              sortMode={libraryView.sortMode}
              sortDirection={libraryView.sortDirection}
              search={libraryView.search}
              advancedFilter={libraryView.advancedFilter}
              playlistsReady={persistence.playlistsReady}
              isLoading={persistence.isLoading}
              isBrowseMenuOpen={isBrowseMenuOpen}
              bottomPadding={
                (engine.currentTrack ? 196 : 128) +
                (isBrowseMenuOpen ? 260 : 0) +
                insets.bottom
              }
              colors={{ muted: colors.muted, accent: colors.accent }}
              isLightTheme={isLightTheme}
              styles={styles}
              selectionMode={playlistsAndBatch.selectionMode}
              selectedTrackIds={playlistsAndBatch.selectedTrackIds}
              onSelectAllVisible={() =>
                playlistsAndBatch.setSelectedTrackIds(
                  new Set(libraryView.sortedTracks.map((t) => t.id)),
                )
              }
              onBatchEnqueue={playlistsAndBatch.batchEnqueueSelected}
              onBatchFavorite={() => playlistsAndBatch.batchFavoriteSelected(true)}
              onOpenBatchPlaylistModal={() => playlistsAndBatch.setBatchPlaylistModalOpen(true)}
              onOpenBatchMetadataModal={() => playlistsAndBatch.setBatchMetadataModalOpen(true)}
              onBatchRemove={playlistsAndBatch.batchRemoveSelected}
              onToggleSelectionMode={playlistsAndBatch.toggleSelectionMode}
              onOpenSmartPlaylistBuilder={(existing) =>
                playlistsAndBatch.openSmartPlaylistBuilder(existing)
              }
              onSelectSmartPlaylist={(id) => {
                libraryView.setSelectedSmartPlaylistId(id);
                libraryView.setSelectedPlaylistId(null);
                libraryView.setSelectedGroup(null);
              }}
              onDuplicateSmartPlaylist={playlistsAndBatch.duplicateSmartPlaylist}
              onExportSmartPlaylistM3u8={(sp) => {
                const matched = evaluateSmartPlaylist(sp, libraryView.visibleTracks);
                void backupAndAnalytics.exportM3u8({
                  id: sp.id,
                  name: sp.name,
                  trackIds: matched.map((t) => t.id),
                  createdAt: sp.createdAt,
                  updatedAt: sp.updatedAt,
                });
              }}
              onDeleteSmartPlaylist={(id) =>
                persistence.setSmartPlaylists((prev) => prev.filter((item) => item.id !== id))
              }
              onBackFromSelection={() => {
                libraryView.setSelectedGroup(null);
                libraryView.setSelectedPlaylistId(null);
                libraryView.setSelectedSmartPlaylistId(null);
                playlistsAndBatch.clearSelection();
              }}
              onOpenPlaylistEditor={(playlist) => playlistsAndBatch.openPlaylistEditor(playlist)}
              onShuffle={() => queueActions.startShuffle(libraryView.sortedTracks)}
              onSortModeChange={libraryView.setSortMode}
              onSortDirectionChange={() =>
                libraryView.setSortDirection((direction) =>
                  direction === 'ascending' ? 'descending' : 'ascending',
                )
              }
              onSearchChange={libraryView.setSearch}
              onAdvancedFilterChange={libraryView.setAdvancedFilter}
              onStartSelection={playlistsAndBatch.startSelectionForTrack}
              onToggleTrackSelected={playlistsAndBatch.toggleTrackSelected}
              onPlayTrack={(track) => engine.playTrack(track, libraryView.sortedTracks)}
              onToggleFavorite={trackCrud.toggleTrackFavorite}
              onOpenTrackOptions={setTrackOptionsTrack}
              onSelectGroup={libraryView.setSelectedGroup}
              onPlayGroup={(group) => {
                const playable = group.tracks.filter((t) => t.unavailable !== true);
                if (playable[0]) engine.playTrack(playable[0], playable);
              }}
              onShuffleGroup={(group) => {
                const playable = group.tracks.filter((t) => t.unavailable !== true);
                queueActions.startShuffle(playable);
              }}
              onAddGroupToQueue={(group) => queueActions.addTracksToQueue(group.tracks, group.title)}
              onSelectPlaylist={(playlist) => {
                libraryView.setSelectedPlaylistId(playlist.id);
                libraryView.setSelectedGroup(null);
              }}
              onPlayPlaylist={(playlist) => {
                const list = playlist.trackIds
                  .map((id) => libraryView.tracksById.get(id))
                  .filter((t): t is Track => Boolean(t && t.unavailable !== true));
                if (list[0]) engine.playTrack(list[0], list);
              }}
              onShufflePlaylist={(playlist) => {
                const list = playlist.trackIds
                  .map((id) => libraryView.tracksById.get(id))
                  .filter((t): t is Track => Boolean(t && t.unavailable !== true));
                queueActions.startShuffle(list);
              }}
              onDuplicatePlaylist={(playlist) => void playlistsAndBatch.duplicatePlaylist(playlist)}
              onMovePlaylistTrack={(playlistId, trackId, targetIndex) =>
                void playlistsAndBatch.movePlaylistTrack(playlistId, trackId, targetIndex)
              }
              onExportM3u8={(playlist) => void backupAndAnalytics.exportM3u8(playlist)}
              onDeletePlaylist={playlistsAndBatch.deletePlaylist}
              recentViewMode={libraryView.recentViewMode}
              onRecentViewModeChange={libraryView.setRecentViewMode}
              canUndoQueueChange={queueActions.previousQueueSnapshot !== null}
              undoQueueLabel={queueActions.previousQueueSnapshot?.label}
              onUndoQueueChange={queueActions.undoQueueChange}
              onDismissQueueUndo={queueActions.dismissQueueUndo}
              onOpenDrivingMode={() => setIsDrivingModeOpen(true)}
            />
          )}
        </BlurTargetView>
      )}

      {!isIptvTab &&
        !isPlayerOpen &&
        !isQueueOpen &&
        !isEqualizerOpen &&
        !isDrivingModeOpen && (
          <InAppNotificationHost
            blurTarget={libraryBlurTarget}
            colors={playerPalette}
            isLightTheme={isLightTheme}
            items={
              notice
                ? [
                    {
                      key: 'music-notice',
                      message: notice,
                      tone: inferNotificationTone(notice),
                      onDismiss: () => setNotice(''),
                    },
                  ]
                : []
            }
            reduceMotion={prefs.reduceMotion}
            topOffset={10}
          />
        )}

      {!isTvDevice && iptvMiniState && !isIptvTab && (
        <IptvMiniPlayerBar
          miniState={iptvMiniState}
          isLightTheme={isLightTheme}
          accentColor={colors.accent}
          styles={styles}
          blurTarget={libraryBlurTarget}
          variant="dock"
          bottomOffset={(engine.currentTrack ? 148 : 84) + Math.max(insets.bottom, 14)}
          onReturnToIptv={() => {
            setIsIptvTab(true);
            setHasVisitedIptvTab(true);
            setIsSettingsOpen(false);
          }}
          onTogglePlayPause={toggleIptvPlayPause}
          onToggleKeepAcrossTabs={toggleIptvKeepAcrossTabs}
          onStopPlayback={stopIptvPlayback}
        />
      )}

      {!isTvDevice && (
        <BottomDock
          bottomInset={insets.bottom}
          currentTrack={engine.currentTrack}
          playback={engine.playback}
          isLight={isLightTheme}
          colors={{
            ink: colors.ink,
            accent: colors.accent,
            secondaryText: colors.secondaryText,
            dockText: colors.dockText,
            dockSelectedText: colors.dockSelectedText,
          }}
          playerColors={{
            ink: playerPalette.ink,
            accent: playerPalette.accent,
            selectedBorder: playerPalette.selectedBorder,
          }}
          styles={styles}
          blurTarget={isIptvTab ? iptvBlurTarget : libraryBlurTarget}
          browseMenuOpen={isBrowseMenuOpen}
          browseModes={BROWSE_MENU_MODES}
          browseMode={libraryView.browseMode}
          activeBrowseMode={libraryView.activeBrowseMode}
          isIptvTab={isIptvTab}
          isSettingsOpen={isSettingsOpen}
          onOpenPlayer={openPlayer}
          onSeek={engine.seekTo}
          onPrevious={(event) => {
            event.stopPropagation();
            engine.handleSkipPress(-1);
          }}
          onPreviousPressIn={(event) => {
            event.stopPropagation();
            engine.handleSkipPressIn();
          }}
          onPreviousLongPress={(event) => {
            event.stopPropagation();
            engine.startSeeking(-1);
          }}
          onPreviousPressOut={engine.stopSeeking}
          onTogglePlayback={(event) => {
            event.stopPropagation();
            engine.togglePlayback();
          }}
          onStopPlayback={(event) => {
            event.stopPropagation();
            engine.stopPlayback();
          }}
          onNext={(event) => {
            event.stopPropagation();
            engine.handleSkipPress(1);
          }}
          onNextPressIn={(event) => {
            event.stopPropagation();
            engine.handleSkipPressIn();
          }}
          onNextLongPress={(event) => {
            event.stopPropagation();
            engine.startSeeking(1);
          }}
          onNextPressOut={engine.stopSeeking}
          onSelectBrowseMode={(mode) => {
            libraryView.setBrowseMode(mode);
            libraryView.setSelectedGroup(null);
            libraryView.setSelectedPlaylistId(null);
            libraryView.setSelectedSmartPlaylistId(null);
            setIsBrowseMenuOpen(false);
            setIsSettingsOpen(false);
          }}
          onOpenPlaylists={() => {
            setIsIptvTab(false);
            setIsBrowseMenuOpen(false);
            setIsSettingsOpen(false);
            libraryView.setBrowseMode('playlists');
            libraryView.setSelectedGroup(null);
            libraryView.setSelectedPlaylistId(null);
            libraryView.setSelectedSmartPlaylistId(null);
          }}
          onOpenSettings={() => {
            setIsIptvTab(false);
            setIsBrowseMenuOpen(false);
            setIsSettingsOpen(true);
          }}
          onOpenIptv={() => {
            setIsIptvTab(true);
            setHasVisitedIptvTab(true);
            setIsBrowseMenuOpen(false);
            setIsSettingsOpen(false);
          }}
          onToggleBrowseMenu={() => {
            setIsIptvTab(false);
            setIsBrowseMenuOpen((isOpen) => (isIptvTab ? false : !isOpen));
          }}
        />
      )}
    </>
  );
}
