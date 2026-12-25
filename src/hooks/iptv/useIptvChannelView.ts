import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

import type { ChannelFilterPicker, LoadedGuide } from "../../constants/iptv";
import {
  type AiChannelCategory,
  buildAiChannelCategoryMap,
} from "../../services/iptvAi/channelClassifierAi";
import {
  parseNaturalChannelQuery,
  semanticSearchProgrammes,
} from "../../services/iptvAi/epgSearchAi";
import {
  loadWatchHabits,
  type RecommendedProgrammeEntry,
  recordIptvWatchHabit,
  recommendProgrammesForUser,
  type WatchHabitEvent,
} from "../../services/iptvAi/iptvHabitAi";
import {
  type ClusteredChannel,
  clusterMirrorChannels,
} from "../../services/iptvAi/streamReliabilityAi";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { ChannelSortOrder } from "../../utils/iptv/channelFilters";
import {
  findGuideChannelMatches,
  getLiveProgrammesNow,
  type GuideChannel,
  type LiveProgrammeEntry,
  type ScheduleSearchEntry,
  searchProgrammesSchedule,
} from "../../utils/iptv/guide";
import type { Channel, ChannelMediaType } from "../../utils/iptv/playlist";
import { processChannelView } from "../../utils/iptv/playlistProcessing";

export function useIptvChannelView({
  active,
  accessibleChannels,
  loadedGuides,
  settings,
  selectedChannel,
  mediaTypeFilter,
  channelSortOrder,
  groupFilter,
  countryFilter,
  languageFilter,
  whatsOnQuery,
  recentChannels,
  sourceModalOpen,
  filterPicker,
  utilityModal,
  selectChannel,
  setShowEpgOverlay,
  setNotice,
  setError,
}: {
  active: boolean;
  accessibleChannels: Channel[];
  loadedGuides: LoadedGuide[];
  settings: PlayerSettings;
  selectedChannel: Channel | null;
  mediaTypeFilter: "all" | ChannelMediaType;
  channelSortOrder: ChannelSortOrder;
  groupFilter: string | null;
  countryFilter: string | null;
  languageFilter: string | null;
  whatsOnQuery: string;
  recentChannels: Channel[];
  sourceModalOpen: boolean;
  filterPicker: ChannelFilterPicker | null;
  utilityModal: string | null;
  selectChannel: (channelId: string | null) => void;
  setShowEpgOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
}) {
  const [groupOptions, setGroupOptions] = useState<string[]>([]);
  const [countryOptions, setCountryOptions] = useState<string[]>([]);
  const [languageOptions, setLanguageOptions] = useState<string[]>([]);
  const [visibleChannels, setVisibleChannels] = useState<ClusteredChannel[]>([]);
  const [aiCategoryFilter, setAiCategoryFilter] = useState<AiChannelCategory | null>(null);
  const [mirrorClusteringEnabled, setMirrorClusteringEnabled] = useState(false);
  const [watchHabits, setWatchHabits] = useState<WatchHabitEvent[]>([]);
  const [channelNumberInput, setChannelNumberInput] = useState("");
  const [numericZapOsd, setNumericZapOsd] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const digitBufferRef = useRef("");
  const digitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadWatchHabits().then((loaded) => {
      if (mounted) setWatchHabits(loaded);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const effectiveGroupFilter = useMemo(
    () =>
      groupFilter &&
      groupOptions.some((o) => o.toLocaleLowerCase() === groupFilter.toLocaleLowerCase())
        ? groupFilter
        : null,
    [groupFilter, groupOptions],
  );
  const effectiveCountryFilter = useMemo(
    () =>
      countryFilter &&
      countryOptions.some((o) => o.toLocaleLowerCase() === countryFilter.toLocaleLowerCase())
        ? countryFilter
        : null,
    [countryFilter, countryOptions],
  );
  const effectiveLanguageFilter = useMemo(
    () =>
      languageFilter &&
      languageOptions.some((o) => o.toLocaleLowerCase() === languageFilter.toLocaleLowerCase())
        ? languageFilter
        : null,
    [languageFilter, languageOptions],
  );

  const mediaCounts = useMemo(() => {
    let live = 0;
    let vod = 0;
    let series = 0;
    for (const channel of accessibleChannels) {
      if (channel.mediaType === "vod") vod += 1;
      else if (channel.mediaType === "series") series += 1;
      else live += 1;
    }
    return { all: accessibleChannels.length, live, vod, series };
  }, [accessibleChannels]);

  const mediaFilteredChannels = useMemo(() => {
    const base =
      mediaTypeFilter === "all"
        ? accessibleChannels
        : accessibleChannels.filter(
            (channel) => (channel.mediaType ?? "live") === mediaTypeFilter,
          );
    return mirrorClusteringEnabled ? clusterMirrorChannels(base) : base;
  }, [accessibleChannels, mediaTypeFilter, mirrorClusteringEnabled]);

  const clusteredChannelById = useMemo(() => {
    if (!mirrorClusteringEnabled) return null;
    return new Map(mediaFilteredChannels.map((ch) => [ch.id, ch]));
  }, [mediaFilteredChannels, mirrorClusteringEnabled]);

  const liveProgrammesNow = useMemo<LiveProgrammeEntry[]>(
    () =>
      getLiveProgrammesNow(
        loadedGuides,
        accessibleChannels,
        nowMs,
        settings.channelEpgOverrides,
      ),
    [accessibleChannels, loadedGuides, nowMs, settings.channelEpgOverrides],
  );

  const liveProgrammeByChannelId = useMemo(() => {
    const map = new Map<string, { title?: string; description?: string }>();
    for (const entry of liveProgrammesNow) {
      map.set(entry.channel.id, {
        title: entry.programme.title,
        description: entry.programme.description,
      });
    }
    return map;
  }, [liveProgrammesNow]);

  const { byChannelId: aiCategoryByChannelId, categoryCounts: aiCategoryCounts } = useMemo(
    () =>
      settings.aiChannelCategorizeEnabled !== false
        ? buildAiChannelCategoryMap(mediaFilteredChannels, liveProgrammeByChannelId)
        : { byChannelId: new Map(), categoryCounts: [] },
    [liveProgrammeByChannelId, mediaFilteredChannels, settings.aiChannelCategorizeEnabled],
  );

  const parsedChannelIntent = useMemo(
    () =>
      settings.aiChannelCategorizeEnabled !== false
        ? parseNaturalChannelQuery(settings.search)
        : { residualQuery: settings.search.trim(), hasIntent: false },
    [settings.aiChannelCategorizeEnabled, settings.search],
  );

  const enrichedChannels = useMemo(() => {
    if (settings.aiChannelCategorizeEnabled === false) return mediaFilteredChannels;
    return mediaFilteredChannels.map((channel) => {
      const cls = aiCategoryByChannelId.get(channel.id);
      if (!cls) return channel;
      const needsCountry = !channel.country && cls.inferredCountry;
      const needsLanguage = !channel.language && cls.inferredLanguage;
      if (!needsCountry && !needsLanguage) return channel;
      return {
        ...channel,
        ...(needsCountry ? { country: cls.inferredCountry } : {}),
        ...(needsLanguage ? { language: cls.inferredLanguage } : {}),
      };
    });
  }, [aiCategoryByChannelId, mediaFilteredChannels, settings.aiChannelCategorizeEnabled]);

  useEffect(() => {
    let cancelled = false;
    const effectiveQuery = parsedChannelIntent.hasIntent
      ? parsedChannelIntent.residualQuery
      : settings.search;
    const timeout = setTimeout(() => {
      void processChannelView(enrichedChannels, settings.activeSourceId, {
        query: effectiveQuery,
        group: effectiveGroupFilter,
        country: effectiveCountryFilter,
        language: effectiveLanguageFilter,
        hiddenGroups: settings.hiddenGroups,
        sortOrder: channelSortOrder,
      })
        .then((view) => {
          if (cancelled) return;
          setGroupOptions(view.groupOptions);
          setCountryOptions(view.countryOptions);
          setLanguageOptions(view.languageOptions);
          let nextVisible = view.visibleChannels;
          if (parsedChannelIntent.hasIntent) {
            nextVisible = nextVisible.filter((ch) => {
              const cls = aiCategoryByChannelId.get(ch.id);
              if (parsedChannelIntent.category && cls?.category !== parsedChannelIntent.category) {
                return false;
              }
              if (parsedChannelIntent.language) {
                const lang = (ch.language ?? cls?.inferredLanguage ?? "").toLocaleLowerCase();
                if (!lang.includes(parsedChannelIntent.language.toLocaleLowerCase())) {
                  return false;
                }
              }
              if (parsedChannelIntent.country) {
                const ctry = (ch.country ?? cls?.inferredCountry ?? "").toLocaleLowerCase();
                if (!ctry.includes(parsedChannelIntent.country.toLocaleLowerCase())) {
                  return false;
                }
              }
              if (parsedChannelIntent.liveOnly && (ch.mediaType ?? "live") !== "live") {
                return false;
              }
              return true;
            });
          }
          if (aiCategoryFilter && settings.aiChannelCategorizeEnabled !== false) {
            nextVisible = nextVisible.filter(
              (ch) => aiCategoryByChannelId.get(ch.id)?.category === aiCategoryFilter,
            );
          }
          setVisibleChannels(nextVisible);
        })
        .catch((processingError: unknown) => {
          if (cancelled) return;
          setError(
            processingError instanceof Error
              ? `Could not prepare the channel list: ${processingError.message}`
              : "Could not prepare the channel list.",
          );
        });
    }, 40);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    aiCategoryByChannelId,
    aiCategoryFilter,
    channelSortOrder,
    effectiveCountryFilter,
    effectiveGroupFilter,
    effectiveLanguageFilter,
    enrichedChannels,
    parsedChannelIntent,
    setError,
    settings.activeSourceId,
    settings.aiChannelCategorizeEnabled,
    settings.hiddenGroups,
    settings.search,
  ]);

  const guideMatchResolution = useMemo(() => {
    if (!selectedChannel) {
      return { matches: [] as GuideChannel[], matchType: "none" as const, ambiguous: false };
    }
    return findGuideChannelMatches(
      selectedChannel,
      loadedGuides.flatMap(({ channels }) => channels),
      settings.channelEpgOverrides,
    );
  }, [loadedGuides, selectedChannel, settings.channelEpgOverrides]);

  const programmeGuide = useMemo(() => {
    if (!selectedChannel || guideMatchResolution.matches.length === 0) return [];
    const matchingIds = new Set(
      guideMatchResolution.matches.map((g) => `${g.sourceId}:${g.id}`),
    );
    return loadedGuides
      .flatMap(({ programmes }) => programmes)
      .filter((p) => matchingIds.has(`${p.sourceId}:${p.channelId}`) && p.stop > nowMs)
      .sort((a, b) => a.start - b.start)
      .slice(0, 4);
  }, [guideMatchResolution, loadedGuides, nowMs, selectedChannel]);

  const currentProgrammeTitle = programmeGuide[0]?.title;
  useEffect(() => {
    if (!active || !selectedChannel || selectedChannel.streamError) return;
    const timer = setTimeout(() => {
      void recordIptvWatchHabit({
        channelId: selectedChannel.id,
        channelName: selectedChannel.name,
        group: selectedChannel.group,
        programmeTitle: currentProgrammeTitle,
      }).then((next) => setWatchHabits(next));
    }, 2_500);
    return () => clearTimeout(timer);
  }, [active, currentProgrammeTitle, selectedChannel]);

  const filteredLiveProgrammes = useMemo(() => {
    const query = whatsOnQuery.trim().toLocaleLowerCase();
    if (!query) return liveProgrammesNow;
    const exact = liveProgrammesNow.filter(
      ({ channel, programme }) =>
        programme.title.toLocaleLowerCase().includes(query) ||
        channel.name.toLocaleLowerCase().includes(query) ||
        (channel.group?.toLocaleLowerCase().includes(query) ?? false) ||
        (programme.description?.toLocaleLowerCase().includes(query) ?? false),
    );
    if (exact.length > 0) return exact;
    return semanticSearchProgrammes(query, liveProgrammesNow, 60);
  }, [liveProgrammesNow, whatsOnQuery]);

  const scheduleSearchResults = useMemo<ScheduleSearchEntry[]>(() => {
    const trimmed = whatsOnQuery.trim();
    const base = searchProgrammesSchedule(loadedGuides, accessibleChannels, {
      query: trimmed ? undefined : "",
      channelEpgOverrides: settings.channelEpgOverrides,
      now: nowMs,
      limit: trimmed ? 250 : 60,
    });
    if (!trimmed) return base;
    return semanticSearchProgrammes(trimmed, base, 60);
  }, [accessibleChannels, loadedGuides, nowMs, settings.channelEpgOverrides, whatsOnQuery]);

  const recommendedProgrammes = useMemo<RecommendedProgrammeEntry[]>(() => {
    const upcoming = searchProgrammesSchedule(loadedGuides, accessibleChannels, {
      channelEpgOverrides: settings.channelEpgOverrides,
      now: nowMs,
      limit: 250,
    });
    const combined = [...liveProgrammesNow, ...upcoming];
    const deduped = new Map<string, ScheduleSearchEntry>();
    for (const entry of combined) {
      deduped.set(`${entry.channel.id}:${entry.programme.id}`, entry);
    }
    return recommendProgrammesForUser([...deduped.values()], watchHabits, {
      recentChannelIds: settings.recentChannelIds,
      watchlistKeywords: settings.epgWatchlistKeywords,
      nowMs,
      limit: 30,
    });
  }, [
    accessibleChannels,
    liveProgrammesNow,
    loadedGuides,
    nowMs,
    settings.channelEpgOverrides,
    settings.epgWatchlistKeywords,
    settings.recentChannelIds,
    watchHabits,
  ]);

  const watchlistMatches = useMemo<ScheduleSearchEntry[]>(() => {
    const keywords = settings.epgWatchlistKeywords ?? [];
    if (keywords.length === 0) return [];
    return searchProgrammesSchedule(loadedGuides, accessibleChannels, {
      watchlistKeywords: keywords,
      channelEpgOverrides: settings.channelEpgOverrides,
      now: nowMs,
    });
  }, [
    accessibleChannels,
    loadedGuides,
    nowMs,
    settings.channelEpgOverrides,
    settings.epgWatchlistKeywords,
  ]);

  const surfChannels = visibleChannels.length > 0 ? visibleChannels : accessibleChannels;
  const surfChannelsRef = useRef<Channel[]>([]);
  const selectedChannelRef = useRef<Channel | null>(null);
  useEffect(() => {
    surfChannelsRef.current = surfChannels;
    selectedChannelRef.current = selectedChannel;
  }, [selectedChannel, surfChannels]);

  const previousRecentChannel =
    recentChannels.find((channel) => channel.id !== selectedChannel?.id) ?? null;

  const stepChannel = useCallback(
    (delta: 1 | -1) => {
      const channels = surfChannelsRef.current;
      if (channels.length === 0) return;
      const current = selectedChannelRef.current;
      if (!current) {
        selectChannel(channels[0].id);
        return;
      }
      const currentIndex = channels.findIndex((channel) => channel.id === current.id);
      const baseIndex = currentIndex >= 0 ? currentIndex : 0;
      const nextIndex = (baseIndex + delta + channels.length) % channels.length;
      selectChannel(channels[nextIndex].id);
    },
    [selectChannel],
  );

  useEffect(() => {
    if (Platform.OS !== "web" || !active) return;
    if (sourceModalOpen || filterPicker !== null || utilityModal !== null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as { tagName?: string; isContentEditable?: boolean } | null;
      const tag = target?.tagName?.toUpperCase();
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (event.key === "PageUp") {
        event.preventDefault();
        stepChannel(-1);
        return;
      }
      if (event.key === "PageDown") {
        event.preventDefault();
        stepChannel(1);
        return;
      }
      if (event.key === "e" || event.key === "E") {
        event.preventDefault();
        setShowEpgOverlay((open) => !open);
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        const nextBuffer = `${digitBufferRef.current}${event.key}`.slice(0, 4);
        digitBufferRef.current = nextBuffer;
        setNumericZapOsd(nextBuffer);
        if (digitTimerRef.current) clearTimeout(digitTimerRef.current);
        digitTimerRef.current = setTimeout(() => {
          const parsed = Number.parseInt(digitBufferRef.current, 10);
          digitBufferRef.current = "";
          digitTimerRef.current = null;
          setNumericZapOsd("");
          const channels = surfChannelsRef.current;
          const byCustomNum = channels.find((ch) => ch.channelNumber === parsed);
          if (byCustomNum) {
            selectChannel(byCustomNum.id);
          } else if (Number.isFinite(parsed) && parsed >= 1 && parsed <= channels.length) {
            selectChannel(channels[parsed - 1].id);
          }
        }, 1_100);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (digitTimerRef.current) {
        clearTimeout(digitTimerRef.current);
        digitTimerRef.current = null;
      }
    };
  }, [
    active,
    filterPicker,
    selectChannel,
    setNotice,
    setShowEpgOverlay,
    sourceModalOpen,
    stepChannel,
    utilityModal,
  ]);

  const jumpToChannelNumber = useCallback(() => {
    const parsed = Number.parseInt(channelNumberInput.trim(), 10);
    const byCustomNum = surfChannels.find((ch) => ch.channelNumber === parsed);
    if (byCustomNum) {
      setError("");
      selectChannel(byCustomNum.id);
      setChannelNumberInput("");
      return;
    }
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > surfChannels.length) {
      setError(`Enter a channel number between 1 and ${Math.max(1, surfChannels.length)}.`);
      return;
    }
    setError("");
    selectChannel(surfChannels[parsed - 1].id);
    setChannelNumberInput("");
  }, [channelNumberInput, selectChannel, setError, surfChannels]);

  return {
    nowMs,
    groupOptions,
    countryOptions,
    languageOptions,
    effectiveGroupFilter,
    effectiveCountryFilter,
    effectiveLanguageFilter,
    visibleChannels,
    clusteredChannelById,
    mediaCounts,
    aiCategoryCounts,
    aiCategoryByChannelId,
    aiCategoryFilter,
    setAiCategoryFilter,
    mirrorClusteringEnabled,
    setMirrorClusteringEnabled,
    guideMatchResolution,
    programmeGuide,
    filteredLiveProgrammes,
    scheduleSearchResults,
    recommendedProgrammes,
    watchlistMatches,
    surfChannels,
    previousRecentChannel,
    channelNumberInput,
    setChannelNumberInput,
    numericZapOsd,
    stepChannel,
    jumpToChannelNumber,
  };
}
