import * as Network from "expo-network";
import { StatusBar } from "expo-status-bar";
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";

import type { IptvMiniControlHandle, IptvMiniPlayerState } from "../../constants/iptv";
import { THEME_COLORS, type ThemeMode } from "../../constants/theme";
import { useIptvChannelView } from "../../hooks/iptv/useIptvChannelView";
import { useIptvControls } from "../../hooks/iptv/useIptvControls";
import { useIptvLibrarySelections } from "../../hooks/iptv/useIptvLibrarySelections";
import { useIptvPlayerEngine } from "../../hooks/iptv/useIptvPlayerEngine";
import { useIptvRemindersAndHealth } from "../../hooks/iptv/useIptvRemindersAndHealth";
import { useIptvSources } from "../../hooks/iptv/useIptvSources";
import { useIptvUiState } from "../../hooks/iptv/useIptvUiState";
import { type PlayerSettings, reorderIds } from "../../services/storage/iptvStorage";
import { createIptvStyles } from "../../styles/iptv/iptvStyles";
import type { Channel } from "../../utils/iptv/playlist";
import { IptvHeader } from "./IptvHeader";
import { IptvMainWorkspace } from "./IptvMainWorkspace";
import { IptvModals } from "./modals/IptvModals";

export default function IPTVScreen({
  active,
  bottomInset,
  settings,
  onSettingsChange,
  theme,
  sleepTimerRemainingMinutes = 0,
  sleepTimerPauseVersion = 0,
  restoreVersion = 0,
  onMiniPlayerStateChange,
  miniControlRef,
  onOpenSleepTimer,
  onOpenSettings,
  onActivateTab,
}: {
  active: boolean;
  bottomInset: number;
  settings: PlayerSettings;
  onSettingsChange: (settings: PlayerSettings) => void;
  theme: ThemeMode;
  sleepTimerRemainingMinutes?: number;
  sleepTimerPauseVersion?: number;
  restoreVersion?: number;
  onMiniPlayerStateChange?: (state: IptvMiniPlayerState | null) => void;
  miniControlRef?: MutableRefObject<IptvMiniControlHandle | null>;
  onOpenSleepTimer?: () => void;
  onOpenSettings?: () => void;
  onActivateTab?: () => void;
}) {
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const ui = useIptvUiState();
  const stopCastRef = useRef<(() => void) | null>(null);
  const allChannelsRef = useRef<Channel[]>([]);
  const sourcesRefBridge = useRef<{ id: string; xtream?: { serverUrl: string; username: string; password: string } }[]>([]);
  const resetVodResumeRef = useRef<() => void>(() => undefined);
  const selectSourceBridgeRef = useRef<(activeSourceId: string, additionalSettings?: Partial<PlayerSettings>) => void>(() => undefined);
  const selectChannelBridgeRef = useRef<(channelId: string | null) => void>(() => undefined);

  const { width, height: windowHeight } = useWindowDimensions();
  const isTvDevice = Platform.isTV;
  const isAndroidTv = Platform.OS === "android" && Platform.isTV;
  const isCompact = width < 850;

  const colors = useMemo(() => {
    const shared = THEME_COLORS[theme];
    return {
      bg: shared.background,
      panel: shared.surface,
      panelRaised: shared.surfaceRaised,
      line: shared.border,
      ink: shared.primaryText,
      muted: shared.secondaryText,
      subtle: shared.muted,
      accent: shared.accent,
      accentDark: shared.selectedSurface,
      accentBorder: shared.selectedBorder,
      danger: shared.error,
      dangerBg: shared.errorSurface,
    };
  }, [theme]);
  const styles = useMemo(() => createIptvStyles(colors, isAndroidTv), [colors, isAndroidTv]);

  const networkState = Network.useNetworkState();
  const isOffline = networkState.isConnected === false;
  const isOfflineRef = useRef(isOffline);
  useEffect(() => {
    isOfflineRef.current = isOffline;
  }, [isOffline]);

  const updateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    onSettingsChange(next);
  }, [onSettingsChange]);

  const isParentalLocked = Boolean(settings.parentalPinHash) && !ui.parentalUnlocked;
  const remindersRefBridge = useRef<Parameters<typeof useIptvSources>[0]["remindersRef"]["current"]>([]);
  const setRemindersBridgeRef = useRef<(next: Parameters<typeof useIptvSources>[0]["remindersRef"]["current"]) => void>(() => undefined);
  const saveRemindersBridgeRef = useRef<(next: Parameters<typeof useIptvSources>[0]["remindersRef"]["current"]) => void>(() => undefined);
  const setHealthBridgeRef = useRef<Parameters<typeof useIptvSources>[0]["setStreamHealthByChannelId"]>(() => undefined);
  const selectSourceBridge = useCallback(
    (id: string, extra?: Partial<PlayerSettings>) => selectSourceBridgeRef.current(id, extra),
    [],
  );
  const setRemindersBridge = useCallback(
    (next: Parameters<typeof useIptvSources>[0]["remindersRef"]["current"]) =>
      setRemindersBridgeRef.current(next),
    [],
  );
  const saveRemindersBridge = useCallback(
    (next: Parameters<typeof useIptvSources>[0]["remindersRef"]["current"]) =>
      saveRemindersBridgeRef.current(next),
    [],
  );
  const setHealthBridge = useCallback<Parameters<typeof useIptvSources>[0]["setStreamHealthByChannelId"]>(
    (updater) => setHealthBridgeRef.current(updater),
    [],
  );
  const selectChannelBridge = useCallback(
    (id: string | null) => selectChannelBridgeRef.current(id),
    [],
  );
  const { setSeriesEpisodesModal } = ui;
  const closeSeriesEpisodesModal = useCallback(() => {
    setSeriesEpisodesModal(null);
  }, [setSeriesEpisodesModal]);

  const {
    sources,
    loadedSources,
    favoriteChannelIds,
    favoriteChannelIdsRef,
    guideSources,
    loadedGuides,
    isLoading,
    isAdding,
    saveFavoriteChannelIds,
    toggleFavorite,
    refreshSources,
    addSource,
    removeSource,
    removeGuide,
    pickLocalSourceFile,
  } = useIptvSources({
    restoreVersion,
    settingsRef,
    isOffline,
    isOfflineRef,
    isParentalLocked,
    onSettingsChange,
    updateSettings,
    selectSource: selectSourceBridge,
    setCountryFilter: ui.setCountryFilter,
    setLanguageFilter: ui.setLanguageFilter,
    setNotice: ui.setNotice,
    setError: ui.setError,
    setReminders: setRemindersBridge,
    remindersRef: remindersRefBridge,
    saveReminders: saveRemindersBridge,
    setStreamHealthByChannelId: setHealthBridge,
    setSourceModalOpen: ui.setSourceModalOpen,
  });

  useEffect(() => {
    sourcesRefBridge.current = sources;
  }, [sources]);

  const selections = useIptvLibrarySelections({
    loadedSources,
    favoriteChannelIds,
    settings,
    settingsRef,
    isParentalLocked,
    isLoading,
    ui,
    sourcesRefBridge,
    resetVodResumeRef,
    updateSettings,
    allChannelsRef,
  });

  useEffect(() => {
    selectSourceBridgeRef.current = selections.selectSource;
    selectChannelBridgeRef.current = selections.selectChannel;
  }, [selections.selectChannel, selections.selectSource]);

  const view = useIptvChannelView({
    active,
    accessibleChannels: selections.accessibleChannels,
    loadedGuides,
    settings,
    selectedChannel: selections.selectedChannel,
    mediaTypeFilter: ui.mediaTypeFilter,
    channelSortOrder: ui.channelSortOrder,
    groupFilter: ui.groupFilter,
    countryFilter: ui.countryFilter,
    languageFilter: ui.languageFilter,
    whatsOnQuery: ui.whatsOnQuery,
    recentChannels: selections.recentChannels,
    sourceModalOpen: ui.sourceModalOpen,
    filterPicker: ui.filterPicker,
    utilityModal: ui.utilityModal,
    selectChannel: selections.selectChannel,
    setShowEpgOverlay: ui.setShowEpgOverlay,
    setNotice: ui.setNotice,
    setError: ui.setError,
  });

  const {
    reminders,
    remindersRef,
    setReminders,
    saveReminders,
    toggleReminder,
    isCheckingStreams,
    streamHealthByChannelId,
    setStreamHealthByChannelId,
    checkDeadStreams,
  } = useIptvRemindersAndHealth({
    settings,
    visibleChannels: view.visibleChannels,
    accessibleChannels: selections.accessibleChannels,
    selectChannel: selections.selectChannel,
    onActivateTab,
    setNotice: ui.setNotice,
  });

  useEffect(() => {
    remindersRefBridge.current = remindersRef.current;
    setRemindersBridgeRef.current = setReminders;
    saveRemindersBridgeRef.current = saveReminders;
    setHealthBridgeRef.current = setStreamHealthByChannelId;
  }, [remindersRef, saveReminders, setReminders, setStreamHealthByChannelId]);

  const isPlaybackActiveHere =
    active ||
    (ui.keepPlayingAcrossTabs &&
      Boolean(selections.selectedChannel) &&
      !selections.selectedChannel?.streamError);
  const selectedSourceKey = selections.selectedChannel
    ? JSON.stringify([
        selections.selectedChannel.id,
        selections.selectedChannel.url,
        selections.selectedChannel.fallbackUrls ?? [],
      ])
    : null;

  const engine = useIptvPlayerEngine({
    active,
    isOffline,
    selectedChannel: selections.selectedChannel,
    selectedSourceKey,
    isPlaybackActiveHere,
    activeEpisodePlayback: ui.activeEpisodePlayback,
    isCasting: ui.isCasting,
    setIsCasting: ui.setIsCasting,
    stopCastRef,
    settingsRef,
    updateSettings,
    selectChannel: selectChannelBridge,
    setNotice: ui.setNotice,
    setPlayerMenu: ui.setPlayerMenu,
    setIsPlayerFullscreen: ui.setIsPlayerFullscreen,
  });

  useEffect(() => {
    resetVodResumeRef.current = engine.resetVodResume;
  }, [engine.resetVodResume]);

  const controls = useIptvControls({
    active,
    isTvDevice,
    isAndroidTv,
    playerRef: engine.playerRef,
    videoViewRef: engine.videoViewRef,
    selectedChannel: selections.selectedChannel,
    isUsingVlc: engine.isUsingVlc,
    isPlaying: engine.isPlaying,
    isCasting: ui.isCasting,
    setIsCasting: ui.setIsCasting,
    stopCastRef,
    vlcDesiredPlayingRef: engine.vlcDesiredPlayingRef,
    nativeDesiredPlayingRef: engine.nativeDesiredPlayingRef,
    systemPausedNativeRef: engine.systemPausedNativeRef,
    setVlcIsPlaying: engine.setVlcIsPlaying,
    settings,
    updateSettings,
    sleepTimerPauseVersion,
    keepPlayingAcrossTabs: ui.keepPlayingAcrossTabs,
    setKeepPlayingAcrossTabs: ui.setKeepPlayingAcrossTabs,
    catchupPlayback: ui.catchupPlayback,
    programmeGuide: view.programmeGuide,
    onMiniPlayerStateChange,
    miniControlRef,
    stopPlayback: engine.stopPlayback,
    setError: ui.setError,
    epgGridOpen: ui.epgGridOpen,
    setEpgGridOpen: ui.setEpgGridOpen,
    seriesEpisodesModalOpen: Boolean(ui.seriesEpisodesModal),
    closeSeriesEpisodesModal,
    sourceModalOpen: ui.sourceModalOpen,
    filterPicker: ui.filterPicker,
    utilityModal: ui.utilityModal,
    playerMenu: ui.playerMenu,
    setPlayerMenu: ui.setPlayerMenu,
    showEpgOverlay: ui.showEpgOverlay,
    setShowEpgOverlay: ui.setShowEpgOverlay,
    isPlayerFullscreen: ui.isPlayerFullscreen,
    setIsPlayerFullscreen: ui.setIsPlayerFullscreen,
    setShowTvOverlayControls: ui.setShowTvOverlayControls,
  });

  return (
    <View style={styles.app}>
      {active && <StatusBar style={theme === "dark" ? "light" : "dark"} hidden={ui.isPlayerFullscreen} />}
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingBottom: ui.isPlayerFullscreen ? 0 : bottomInset },
          ui.isPlayerFullscreen && styles.fullscreenPage,
        ]}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!ui.isPlayerFullscreen}
      >
        <View style={[styles.container, ui.isPlayerFullscreen && styles.fullscreenContainer]}>
          {!ui.isPlayerFullscreen ? (
            <IptvHeader
              styles={styles}
              isAndroidTv={isAndroidTv}
              hasSelectedChannel={Boolean(selections.selectedChannel)}
              isLoading={isLoading}
              isParentalLocked={isParentalLocked}
              onOpenEpgGrid={() => ui.setEpgGridOpen(true)}
              onOpenWhatsOn={() => ui.setUtilityModal("whatsOn")}
              onOpenTools={() => {
                ui.setPinInput("");
                ui.setPinFormError("");
                ui.setUtilityModal("tools");
              }}
              onOpenSettings={onOpenSettings}
              onOpenAddSource={() => {
                ui.setError("");
                ui.setNotice("");
                ui.setSourceType("playlist");
                ui.setSourceModalOpen(true);
              }}
            />
          ) : null}

          <IptvMainWorkspace
            colors={colors}
            styles={styles}
            active={active}
            windowHeight={windowHeight}
            isTvDevice={isTvDevice}
            isAndroidTv={isAndroidTv}
            isCompact={isCompact}
            isOffline={isOffline}
            isLoading={isLoading}
            isParentalLocked={isParentalLocked}
            isPlaybackActiveHere={isPlaybackActiveHere}
            hasCastableCandidate={selections.hasCastableCandidate}
            castStreamUrls={selections.castStreamUrls}
            stopCastRef={stopCastRef}
            sleepTimerRemainingMinutes={sleepTimerRemainingMinutes}
            onOpenSleepTimer={onOpenSleepTimer}
            settings={settings}
            updateSettings={updateSettings}
            ui={ui}
            engine={engine}
            controls={controls}
            view={view}
            selectedChannel={selections.selectedChannel}
            allChannels={selections.allChannels}
            accessibleChannelsCount={selections.accessibleChannels.length}
            sources={sources}
            loadedSources={loadedSources}
            guideSources={guideSources}
            loadedGuides={loadedGuides}
            favoriteChannels={selections.favoriteChannels}
            favoriteChannelIdSet={selections.favoriteChannelIdSet}
            reminders={reminders}
            streamHealthByChannelId={streamHealthByChannelId}
            onSelectSource={(id) => selections.selectSource(id)}
            onSelectChannel={selections.selectChannel}
            onToggleFavorite={toggleFavorite}
            onMoveFavorite={(id, delta) =>
              saveFavoriteChannelIds(reorderIds(favoriteChannelIdsRef.current, id, delta))
            }
            onToggleReminder={toggleReminder}
            onRefreshSources={() => void refreshSources()}
            onRemoveSource={(source) => void removeSource(source, selections.allChannels)}
            onRemoveGuide={(guide) => void removeGuide(guide)}
          />

          {!ui.isPlayerFullscreen ? (
            <>
              {ui.error ? (
                <Text accessibilityRole="alert" style={styles.errorBanner}>
                  {ui.error}
                </Text>
              ) : null}
              {ui.notice ? <Text style={styles.noticeBanner}>{ui.notice}</Text> : null}
              <Text style={styles.footer}>
                Use playlists and streams you have permission to access.
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>

      <IptvModals
        colors={colors}
        styles={styles}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        isParentalLocked={isParentalLocked}
        settings={settings}
        settingsRef={settingsRef}
        updateSettings={updateSettings}
        ui={ui}
        sources={sources}
        loadedSources={loadedSources}
        guideSources={guideSources}
        loadedGuides={loadedGuides}
        visibleChannels={view.visibleChannels}
        allGroupOptions={selections.allGroupOptions}
        recentChannels={selections.recentChannels}
        reminders={reminders}
        remindersRef={remindersRef}
        saveReminders={saveReminders}
        toggleReminder={toggleReminder}
        isCheckingStreams={isCheckingStreams}
        surfChannelCount={view.surfChannels.length}
        onCheckDeadStreams={() => void checkDeadStreams()}
        isAdding={isAdding}
        onPickLocalFile={pickLocalSourceFile}
        onAddSource={addSource}
        filteredLiveProgrammes={view.filteredLiveProgrammes}
        effectiveGroupFilter={view.effectiveGroupFilter}
        effectiveCountryFilter={view.effectiveCountryFilter}
        effectiveLanguageFilter={view.effectiveLanguageFilter}
        groupOptions={view.groupOptions}
        countryOptions={view.countryOptions}
        languageOptions={view.languageOptions}
        onSelectSource={(sourceId) => selections.selectSource(sourceId)}
        onSelectChannel={(channelId) => selections.selectChannel(channelId)}
        onPlayCatchup={(channel, programme, url) => {
          updateSettings({ selectedChannelId: channel.id });
          ui.setActiveEpisodePlayback(null);
          ui.setCatchupPlayback({ channelId: channel.id, title: programme.title, url });
          ui.setNotice(`Playing catch-up: ${programme.title}`);
        }}
        onSelectEpisode={(channel, ep, existingRecent) => {
          const targetChannelId = channel.id;
          ui.setCatchupPlayback(null);
          engine.resetVodResume();
          ui.setActiveEpisodePlayback({
            channelId: targetChannelId,
            episodeId: ep.id,
            title: `S${String(ep.season).padStart(2, "0")}E${String(ep.episodeNum).padStart(2, "0")} · ${ep.title}`,
            url: ep.url,
          });
          const nextRecent = [
            targetChannelId,
            ...existingRecent.filter((id) => id !== targetChannelId),
          ].slice(0, 12);
          updateSettings({
            selectedChannelId: targetChannelId,
            recentChannelIds: nextRecent,
          });
          ui.setSeriesEpisodesModal(null);
        }}
      />
    </View>
  );
}
