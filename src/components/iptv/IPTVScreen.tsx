import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as Network from "expo-network";
import { StatusBar } from "expo-status-bar";
import { type ComponentRef, type MutableRefObject, useCallback, useEffect, useMemo, useRef } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";

import {
  type IptvMiniControlHandle,
  type IptvMiniPlayerState,
  REQUEST_TIMEOUT_MS,
} from "../../constants/iptv";
import { THEME_COLORS, type ThemeMode } from "../../constants/theme";
import { useIptvChannelView } from "../../hooks/iptv/useIptvChannelView";
import { useIptvControls } from "../../hooks/iptv/useIptvControls";
import { useIptvDvr } from "../../hooks/iptv/useIptvDvr";
import { useIptvLibrarySelections } from "../../hooks/iptv/useIptvLibrarySelections";
import { useIptvPlayerEngine } from "../../hooks/iptv/useIptvPlayerEngine";
import { useIptvRemindersAndHealth } from "../../hooks/iptv/useIptvRemindersAndHealth";
import { useIptvSources } from "../../hooks/iptv/useIptvSources";
import { useIptvUiState } from "../../hooks/iptv/useIptvUiState";
import { autoLinkHighConfidenceEpgMatchesAsync } from "../../services/iptvAi/epgMatcherAi";
import {
  type DvrRecording,
  type PlayerSettings,
  reorderIds,
} from "../../services/storage/iptvStorage";
import { createIptvStyles } from "../../styles/iptv/iptvStyles";
import { saveTextExportFile } from "../../utils/iptv/dvrRecorder";
import { buildGuideExactMatchChecker, type Programme } from "../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import { exportChannelsToM3u } from "../../utils/iptv/playlistExport";
import { fetchHlsSidecarSubtitles, parseSubtitleText } from "../../utils/iptv/subtitles";
import { isNativePlayerUrl, resolveChannelHeaders } from "../../utils/iptv/videoSource";
import { fetchXtreamSeriesEpisodes, type XtreamEpisodeItem } from "../../utils/iptv/xtream";
import { isPickerCancelled } from "../../utils/music/musicUtils";
import { GlassAmbientBackdrop } from "../common/GlassSurface";
import {
  InAppNotificationProvider,
  ScopedInAppNotificationHost,
  type InAppNotificationItem,
} from "../common/InAppNotification";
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
  onCrossTabReminder,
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
  onCrossTabReminder?: (reminder: {
    id: string;
    message: string;
    onTuneIn: () => void;
  }) => void;
}) {
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const ui = useIptvUiState();
  const iptvAmbientBlurTarget = useRef<ComponentRef<typeof View> | null>(null);
  const isLightTheme = theme === "light";
  const stopCastRef = useRef<(() => void) | null>(null);
  const allChannelsRef = useRef<Channel[]>([]);
  const sourcesRefBridge = useRef<PlaylistSource[]>([]);
  const resetVodResumeRef = useRef<() => void>(() => undefined);
  const selectSourceBridgeRef = useRef<(activeSourceId: string, additionalSettings?: Partial<PlayerSettings>) => void>(() => undefined);
  const selectChannelBridgeRef = useRef<(channelId: string | null) => void>(() => undefined);
  const seriesEpisodesCacheRef = useRef<Record<string, XtreamEpisodeItem[]>>({});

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
    refreshXtreamStatus,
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

  useEffect(() => {
    if (ui.seriesEpisodesModal) {
      seriesEpisodesCacheRef.current[ui.seriesEpisodesModal.channel.id] =
        ui.seriesEpisodesModal.episodes;
    }
  }, [ui.seriesEpisodesModal]);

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
    favoriteChannelIds,
    sourceModalOpen: ui.sourceModalOpen,
    filterPicker: ui.filterPicker,
    utilityModal: ui.utilityModal,
    selectChannel: selections.selectChannel,
    setShowEpgOverlay: ui.setShowEpgOverlay,
    setNotice: ui.setNotice,
    setError: ui.setError,
  });

  const {
    error: uiError,
    notice: uiNotice,
    reminderBanner: uiReminderBanner,
    sourceModalOpen: isSourceModalOpen,
    setError: setUiError,
    setNotice: setUiNotice,
    setReminderBanner: setUiReminderBanner,
  } = ui;

  const handleTriggerReminder = useCallback(
    (payload: { id: string; title: string; detail: string; channelId: string }) => {
      if (!activeRef.current && onCrossTabReminder) {
        onCrossTabReminder({
          id: payload.id,
          message: `Programme reminder: "${payload.title}" — ${payload.detail}`,
          onTuneIn: () => {
            onActivateTab?.();
            selectChannelBridgeRef.current(payload.channelId);
          },
        });
        return;
      }
      setUiReminderBanner(payload);
    },
    [onActivateTab, onCrossTabReminder, setUiReminderBanner],
  );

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
    onTriggerReminder: handleTriggerReminder,
  });

  useEffect(() => {
    remindersRefBridge.current = remindersRef.current;
    setRemindersBridgeRef.current = setReminders;
    saveRemindersBridgeRef.current = saveReminders;
    setHealthBridgeRef.current = setStreamHealthByChannelId;
  }, [remindersRef, saveReminders, setReminders, setStreamHealthByChannelId]);

  const dvr = useIptvDvr({
    accessibleChannels: selections.accessibleChannels,
    sources,
    defaultUserAgent: settings.defaultUserAgent,
    setNotice: ui.setNotice,
    setError: ui.setError,
  });

  const activeSourceCustomHeaders = useMemo(() => {
    if (!selections.selectedChannel) return undefined;
    return sources.find((s) => s.id === selections.selectedChannel?.sourceId)?.customHeaders;
  }, [selections.selectedChannel, sources]);

  const playSeriesEpisode = useCallback(
    (channel: Channel, ep: XtreamEpisodeItem, existingRecent: string[]) => {
      const targetChannelId = channel.id;
      ui.setUpNextPrompt(null);
      ui.setCatchupPlayback(null);
      resetVodResumeRef.current();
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
    },
    [ui, updateSettings],
  );

  const handlePlaybackEnded = useCallback(() => {
    const activeEp = ui.activeEpisodePlayback;
    const ch = selections.selectedChannel;
    if (!activeEp || !ch || ch.id !== activeEp.channelId) return;

    const findAndPromptNext = (episodes: XtreamEpisodeItem[]) => {
      const idx = episodes.findIndex((ep) => ep.id === activeEp.episodeId);
      if (idx >= 0 && idx + 1 < episodes.length) {
        ui.setUpNextPrompt({
          channel: ch,
          episode: episodes[idx + 1],
          secondsLeft: 5,
        });
      }
    };

    const cached = seriesEpisodesCacheRef.current[ch.id];
    if (cached && cached.length > 0) {
      findAndPromptNext(cached);
      return;
    }
    const source = sources.find((s) => s.id === ch.sourceId);
    if (source?.xtream && ch.seriesId) {
      void fetchXtreamSeriesEpisodes(source.xtream, ch.seriesId, REQUEST_TIMEOUT_MS)
        .then((episodes) => {
          seriesEpisodesCacheRef.current[ch.id] = episodes;
          findAndPromptNext(episodes);
        })
        .catch(() => undefined);
    }
  }, [selections.selectedChannel, sources, ui]);

  useEffect(() => {
    const prompt = ui.upNextPrompt;
    if (!prompt) return;
    if (prompt.secondsLeft <= 0) {
      playSeriesEpisode(
        prompt.channel,
        prompt.episode,
        settingsRef.current.recentChannelIds ?? [],
      );
      return;
    }
    const timer = setTimeout(() => {
      ui.setUpNextPrompt((prev) =>
        prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null,
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [playSeriesEpisode, ui, ui.upNextPrompt]);

  const effectiveSelectedChannel = useMemo(() => {
    const base = selections.selectedChannel;
    if (!base || ui.catchupPlayback || ui.activeEpisodePlayback) return base;
    const clustered = view.clusteredChannelById?.get(base.id);
    if (!clustered?.fallbackUrls?.length) return base;
    const mergedFallbacks = [
      ...(base.fallbackUrls ?? []),
      ...clustered.fallbackUrls,
    ].filter((u, idx, arr) => u !== base.url && arr.indexOf(u) === idx);
    return {
      ...base,
      fallbackUrls: mergedFallbacks.length > 0 ? mergedFallbacks : base.fallbackUrls,
    };
  }, [selections.selectedChannel, ui.activeEpisodePlayback, ui.catchupPlayback, view.clusteredChannelById]);

  const isPlaybackActiveHere =
    !ui.multiViewEnabled &&
    (active ||
      (ui.keepPlayingAcrossTabs &&
        Boolean(effectiveSelectedChannel) &&
        !effectiveSelectedChannel?.streamError));
  const selectedSourceKey = effectiveSelectedChannel
    ? JSON.stringify([
        effectiveSelectedChannel.id,
        effectiveSelectedChannel.url,
        selections.selectedChannel?.fallbackUrls ?? [],
      ])
    : null;

  const engine = useIptvPlayerEngine({
    active,
    isOffline,
    selectedChannel: effectiveSelectedChannel,
    selectedSourceKey,
    sourceCustomHeaders: activeSourceCustomHeaders,
    defaultUserAgent: settings.defaultUserAgent,
    isPlaybackActiveHere,
    activeEpisodePlayback: ui.activeEpisodePlayback,
    isCasting: ui.isCasting,
    setIsCasting: ui.setIsCasting,
    stopCastRef,
    settingsRef,
    aiEnabled: settings.aiEnabled !== false,
    aiAutoLevelAudio: settings.aiAutoLevelAudio === true,
    updateSettings,
    selectChannel: selectChannelBridge,
    setNotice: ui.setNotice,
    setPlayerMenu: ui.setPlayerMenu,
    setIsPlayerFullscreen: ui.setIsPlayerFullscreen,
    onPlaybackEnded: handlePlaybackEnded,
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
    selectedChannel: effectiveSelectedChannel,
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

  const handleToggleRecording = useCallback(() => {
    if (dvr.activeRecordingId) {
      void dvr.stopRecording();
      return;
    }
    const ch = selections.selectedChannel;
    if (!ch || ch.streamError) return;
    const { headers } = resolveChannelHeaders(
      ch,
      activeSourceCustomHeaders,
      settingsRef.current.defaultUserAgent,
    );
    void dvr.startRecording({
      channel: ch,
      streamUrl: engine.vlcStreamUrl ?? ch.url,
      title: view.programmeGuide[0]?.title || ch.name,
      headers,
      isUsingVlc: engine.isUsingVlc,
      vlcRef: engine.vlcPlayerRef,
    });
  }, [
    activeSourceCustomHeaders,
    dvr,
    engine.isUsingVlc,
    engine.vlcPlayerRef,
    engine.vlcStreamUrl,
    selections.selectedChannel,
    view.programmeGuide,
  ]);

  const handleCaptureSnapshot = useCallback(() => {
    const ch = selections.selectedChannel;
    if (!ch || ch.streamError) return;
    dvr.captureSnapshot(ch, engine.isUsingVlc, engine.vlcPlayerRef);
  }, [dvr, engine.isUsingVlc, engine.vlcPlayerRef, selections.selectedChannel]);

  const handleScheduleDvr = useCallback(
    (channel: Channel, programme: Programme) => {
      dvr.scheduleRecording(channel, programme, channel.url);
    },
    [dvr],
  );

  const pendingDvrSeekRef = useRef<number | null>(null);
  const { seekTo } = engine;
  useEffect(() => {
    const targetSec = pendingDvrSeekRef.current;
    if (targetSec === null || !ui.catchupPlayback) return;
    const ready = engine.isUsingVlc
      ? engine.vlcDuration > 0
      : engine.status === "readyToPlay";
    if (!ready) return;
    pendingDvrSeekRef.current = null;
    if (targetSec >= 0) seekTo(targetSec);
  }, [engine.isUsingVlc, engine.status, engine.vlcDuration, seekTo, ui.catchupPlayback]);

  const handlePlayRecording = useCallback(
    (rec: DvrRecording, startSec?: number) => {
      if (!rec.fileUri) return;
      const targetChannelId =
        selections.accessibleChannels.find((c) => c.id === rec.channelId)?.id ??
        selections.accessibleChannels[0]?.id;
      if (!targetChannelId) {
        ui.setError("Select or import a playlist channel to play back DVR recordings.");
        return;
      }
      pendingDvrSeekRef.current =
        typeof startSec === "number" && Number.isFinite(startSec) && startSec >= 0
          ? startSec
          : null;
      updateSettings({ selectedChannelId: targetChannelId });
      ui.setActiveEpisodePlayback(null);
      ui.setCatchupPlayback({
        channelId: targetChannelId,
        title: `DVR: ${rec.title}`,
        url: rec.fileUri,
      });
      ui.setNotice(
        startSec && startSec > 0
          ? `Playing DVR recording "${rec.title}" from ${Math.floor(startSec)}s`
          : `Playing DVR recording: ${rec.title}`,
      );
    },
    [selections.accessibleChannels, ui, updateSettings],
  );

  const handlePickExternalSubtitle = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      const text = Platform.OS === "web" && asset.file
        ? await asset.file.text()
        : await new File(asset.uri).text();
      const cues = parseSubtitleText(text);
      ui.setExternalSubtitles({ label: asset.name, uri: asset.uri, cues });
      ui.setNotice(`Loaded ${cues.length} subtitle cues from "${asset.name}".`);
    } catch (err) {
      if (isPickerCancelled(err)) return;
      ui.setError(
        err instanceof Error ? err.message : "Could not load external subtitle file.",
      );
    }
  }, [ui]);

  const handleLoadHlsSidecarSubtitles = useCallback(async () => {
    const ch = selections.selectedChannel;
    if (!ch) return;
    const targetUrl = engine.activeStreamUrl ?? ch.url;
    try {
      const headers = resolveChannelHeaders(
        ch,
        sources.find((s) => s.id === ch.sourceId)?.customHeaders,
        settingsRef.current.defaultUserAgent,
      ).headers;
      const loaded = await fetchHlsSidecarSubtitles(targetUrl, headers);
      if (!loaded) {
        ui.setNotice("No sidecar WebVTT subtitle tracks advertised in this HLS manifest.");
        return;
      }
      ui.setExternalSubtitles(loaded);
      ui.setNotice(`Loaded ${loaded.cues.length} HLS VTT cues (${loaded.label}).`);
    } catch {
      ui.setError("Could not fetch HLS VTT subtitles (blocked by CORS or stream error).");
    }
  }, [engine.activeStreamUrl, selections.selectedChannel, sources, ui]);

  const handleExportM3u = useCallback(
    async (excludeDead: boolean, liveOnly = false) => {
      try {
        const baseList = liveOnly
          ? selections.accessibleChannels.filter((c) => (c.mediaType ?? "live") === "live")
          : view.visibleChannels.length > 0
            ? view.visibleChannels
            : selections.accessibleChannels;
        const deadIds = excludeDead
          ? new Set(
              Object.entries(streamHealthByChannelId)
                .filter(([, st]) => st === "dead")
                .map(([id]) => id),
            )
          : undefined;
        const m3u = exportChannelsToM3u(baseList, { excludeDeadIds: deadIds });
        const filename = liveOnly
          ? "wavedeck-live.m3u"
          : excludeDead
            ? "wavedeck-working.m3u"
            : "wavedeck-playlist.m3u";
        const saved = await saveTextExportFile(filename, m3u);
        ui.setNotice(
          saved.downloadedOnWeb
            ? `Downloaded ${filename} (${baseList.length} channels).`
            : `Exported ${filename} to ${saved.savedUri}.`,
        );
      } catch (err) {
        ui.setError(err instanceof Error ? err.message : "Could not export M3U playlist.");
      }
    },
    [selections.accessibleChannels, streamHealthByChannelId, ui, view.visibleChannels],
  );

  const autoMatchAbortRef = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      autoMatchAbortRef.current?.abort();
    },
    [],
  );

  const handleAutoMatchEpg = useCallback(async () => {
    if (settingsRef.current.aiEnabled === false || settingsRef.current.aiSmartEpgEnabled === false) {
      ui.setNotice("Smart EPG AI matching is currently turned off.");
      return;
    }
    const allGuideChannels = loadedGuides.flatMap((g) => g.channels);
    if (allGuideChannels.length === 0) {
      ui.setNotice("Add an XMLTV guide source first before auto-matching.");
      return;
    }
    autoMatchAbortRef.current?.abort();
    const controller = new AbortController();
    autoMatchAbortRef.current = controller;
    ui.setNotice("Matching channels to XMLTV guides on-device…");
    const existingOverrides = settingsRef.current.channelEpgOverrides ?? {};
    const hasExactOrNormalMatch = buildGuideExactMatchChecker(
      allGuideChannels,
      existingOverrides,
    );
    const { nextOverrides, linkedCount, aborted } =
      await autoLinkHighConfidenceEpgMatchesAsync(
        selections.accessibleChannels,
        allGuideChannels,
        existingOverrides,
        hasExactOrNormalMatch,
        { signal: controller.signal },
      );
    if (aborted || controller.signal.aborted) return;
    if (linkedCount === 0) {
      ui.setNotice("No new high-confidence EPG matches found.");
      return;
    }
    updateSettings({ channelEpgOverrides: nextOverrides });
    ui.setNotice(
      `AI linked ${linkedCount} ${linkedCount === 1 ? "channel" : "channels"} to XMLTV guides.`,
    );
  }, [loadedGuides, selections.accessibleChannels, ui, updateSettings]);

  const handleToggleMultiView = useCallback(() => {
    ui.setMultiViewEnabled((prev) => {
      const next = !prev;
      if (next && ui.multiViewSlots.every((s) => s === null)) {
        const candidates = selections.accessibleChannels
          .filter((c) => !c.streamError && isNativePlayerUrl(c.url))
          .slice(0, 4)
          .map((c) => c.id);
        ui.setMultiViewSlots([
          candidates[0] ?? null,
          candidates[1] ?? null,
          candidates[2] ?? null,
          candidates[3] ?? null,
        ]);
      }
      return next;
    });
  }, [selections.accessibleChannels, ui]);

  const { selectChannel } = selections;
  const sharedThemeColors = THEME_COLORS[theme];
  const notificationItems = useMemo<InAppNotificationItem[]>(() => {
    const list: InAppNotificationItem[] = [];
    if (uiError && !isSourceModalOpen) {
      list.push({
        key: "iptv-error",
        message: uiError,
        tone: "error",
        onDismiss: () => setUiError(""),
      });
    }
    if (uiReminderBanner) {
      list.push({
        key: `iptv-reminder:${uiReminderBanner.id}`,
        message: `Programme reminder: "${uiReminderBanner.title}" — ${uiReminderBanner.detail}`,
        tone: "info",
        autoDismissMs: 0,
        action: {
          label: "TUNE IN",
          accessibilityLabel: `Tune in to ${uiReminderBanner.title}`,
          onPress: () => {
            selectChannel(uiReminderBanner.channelId);
            setUiReminderBanner(null);
          },
        },
        onDismiss: () => setUiReminderBanner(null),
      });
    }
    if (uiNotice) {
      list.push({
        key: "iptv-notice",
        message: uiNotice,
        tone: "info",
        onDismiss: () => setUiNotice(""),
      });
    }
    return list;
  }, [
    isSourceModalOpen,
    selectChannel,
    setUiError,
    setUiNotice,
    setUiReminderBanner,
    uiError,
    uiNotice,
    uiReminderBanner,
  ]);

  return (
    <InAppNotificationProvider
      colors={sharedThemeColors}
      isLightTheme={isLightTheme}
      items={notificationItems}
    >
    <View style={[styles.app, { backgroundColor: colors.bg }]}>
      <GlassAmbientBackdrop
        targetRef={iptvAmbientBlurTarget}
        backgroundColor={colors.bg}
        primaryGlowColor={colors.accentDark}
        secondaryGlowColor={colors.panelRaised}
      />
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
              multiViewEnabled={ui.multiViewEnabled}
              onToggleMultiView={handleToggleMultiView}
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
            isLightTheme={isLightTheme}
            ambientBlurTarget={iptvAmbientBlurTarget}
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
            selectedChannel={effectiveSelectedChannel}
            allChannels={selections.allChannels}
            accessibleChannels={selections.accessibleChannels}
            accessibleChannelsCount={selections.accessibleChannels.length}
            sources={sources}
            loadedSources={loadedSources}
            guideSources={guideSources}
            loadedGuides={loadedGuides}
            favoriteChannels={selections.favoriteChannels}
            favoriteChannelIdSet={selections.favoriteChannelIdSet}
            continueWatchingItems={selections.continueWatchingItems}
            reminders={reminders}
            streamHealthByChannelId={streamHealthByChannelId}
            isRecording={Boolean(dvr.activeRecordingId)}
            recordingElapsedSec={dvr.recordingElapsedSec}
            onToggleRecording={handleToggleRecording}
            onCaptureSnapshot={handleCaptureSnapshot}
            onVlcRecordingCreated={dvr.onVlcRecordingCreated}
            onVlcSnapshot={(ev) => {
              if (ev.success) ui.setNotice(`Snapshot saved${ev.path ? `: ${ev.path}` : "."}`);
              else if (ev.error) ui.setError(`Snapshot failed: ${ev.error}`);
            }}
            onScheduleDvr={handleScheduleDvr}
            onPickExternalSubtitle={() => void handlePickExternalSubtitle()}
            onLoadHlsSidecarSubtitles={
              selections.selectedChannel &&
              /\.m3u8(?:\?|$)/i.test(engine.activeStreamUrl ?? selections.selectedChannel.url)
                ? () => void handleLoadHlsSidecarSubtitles()
                : undefined
            }
            onClearExternalSubtitle={() => ui.setExternalSubtitles(null)}
            onPlayUpNext={() => {
              if (!ui.upNextPrompt) return;
              playSeriesEpisode(
                ui.upNextPrompt.channel,
                ui.upNextPrompt.episode,
                settingsRef.current.recentChannelIds ?? [],
              );
            }}
            onDismissUpNext={() => ui.setUpNextPrompt(null)}
            onOpenVodInfo={selections.openVodInfo}
            onRefreshXtreamStatus={(source) => void refreshXtreamStatus(source)}
            onExportM3u={() => void handleExportM3u(false, false)}
            onSelectSource={(id) => selections.selectSource(id)}
            onSelectChannel={selections.selectChannel}
            onToggleFavorite={toggleFavorite}
            onMoveFavorite={(id, delta) =>
              saveFavoriteChannelIds(reorderIds(favoriteChannelIdsRef.current, id, delta))
            }
            onToggleReminder={toggleReminder}
            onRefreshSources={() => void refreshSources()}
            onRemoveSource={(source) => void removeSource(source, selections.rawAllChannels)}
            onRemoveGuide={(guide) => void removeGuide(guide)}
          />

          {!ui.isPlayerFullscreen ? (
            <Text style={styles.footer}>
              Use playlists and streams you have permission to access.
            </Text>
          ) : null}
        </View>
      </ScrollView>

      <ScopedInAppNotificationHost
        active={active}
        blurTarget={iptvAmbientBlurTarget}
        topOffset={10}
      />

      <IptvModals
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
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
        accessibleChannels={selections.accessibleChannels}
        allGroupOptions={selections.allGroupOptions}
        recentChannels={selections.recentChannels}
        reminders={reminders}
        remindersRef={remindersRef}
        saveReminders={saveReminders}
        toggleReminder={toggleReminder}
        recordings={dvr.recordings}
        onDeleteRecording={dvr.deleteRecording}
        onPlayRecording={handlePlayRecording}
        onAnalyzeRecording={(id) => void dvr.analyzeRecordingChapters(id)}
        onAutoMatchEpg={
          settings.aiEnabled !== false ? () => void handleAutoMatchEpg() : undefined
        }
        onScheduleDvr={handleScheduleDvr}
        onExportM3u={(excludeDead) => void handleExportM3u(excludeDead, false)}
        onExportLiveOnlyM3u={() => void handleExportM3u(false, true)}
        isCheckingStreams={isCheckingStreams}
        surfChannelCount={view.surfChannels.length}
        onCheckDeadStreams={() => void checkDeadStreams()}
        isAdding={isAdding}
        onPickLocalFile={pickLocalSourceFile}
        onAddSource={addSource}
        filteredLiveProgrammes={view.filteredLiveProgrammes}
        scheduleSearchResults={view.scheduleSearchResults}
        recommendedProgrammes={view.recommendedProgrammes}
        watchlistMatches={view.watchlistMatches}
        nowMs={view.nowMs}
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
        onSelectEpisode={playSeriesEpisode}
      />
    </View>
    </InAppNotificationProvider>
  );
}
