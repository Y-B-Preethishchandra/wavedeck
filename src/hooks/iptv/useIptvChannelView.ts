import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

import type { ChannelFilterPicker, LoadedGuide } from "../../constants/iptv";
import {
  type AiChannelCategory,
  type ChannelAiClassification,
  buildAiChannelCategoryMapAsync,
} from "../../services/iptvAi/channelClassifierAi";
import {
  parseNaturalChannelQuery,
  semanticSearchProgrammesAsync,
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
  clusterMirrorChannelsAsync,
} from "../../services/iptvAi/streamReliabilityAi";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import { canonicalMetadataKey, type ChannelSortOrder } from "../../utils/iptv/channelFilters";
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
  favoriteChannelIds,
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
  favoriteChannelIds: readonly string[];
  sourceModalOpen: boolean;
  filterPicker: ChannelFilterPicker | null;
  utilityModal: string | null;
  selectChannel: (channelId: string | null) => void;
  setShowEpgOverlay: React.Dispatch<React.SetStateAction<boolean>>;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
}) {
  const aiMasterEnabled = settings.aiEnabled !== false;
  const categorizeEnabled = aiMasterEnabled && settings.aiChannelCategorizeEnabled !== false;

  const [groupOptions, setGroupOptions] = useState<string[]>([]);
  const [countryOptions, setCountryOptions] = useState<string[]>([]);
  const [languageOptions, setLanguageOptions] = useState<string[]>([]);
  const [visibleChannels, setVisibleChannels] = useState<ClusteredChannel[]>([]);
  const [aiCategoryFilter, setAiCategoryFilter] = useState<AiChannelCategory | null>(null);
  const [mirrorClusteringEnabled, setMirrorClusteringEnabled] = useState(false);
  const [clusteredChannels, setClusteredChannels] = useState<ClusteredChannel[]>(accessibleChannels);
  const [aiCategoryState, setAiCategoryState] = useState<{
    byChannelId: Map<string, ChannelAiClassification>;
    categoryCounts: { category: AiChannelCategory; count: number }[];
  }>({ byChannelId: new Map(), categoryCounts: [] });
  const [semanticLiveResults, setSemanticLiveResults] = useState<LiveProgrammeEntry[] | null>(null);
  const [scheduleSearchResults, setScheduleSearchResults] = useState<ScheduleSearchEntry[]>([]);
  const [watchHabits, setWatchHabits] = useState<WatchHabitEvent[]>([]);
  const [channelNumberInput, setChannelNumberInput] = useState("");
  const [numericZapOsd, setNumericZapOsd] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const digitBufferRef = useRef("");
  const digitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!active) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(interval);
  }, [active]);

  useEffect(() => {
    if (!aiMasterEnabled) return;
    let mounted = true;
    void loadWatchHabits().then((loaded) => {
      if (mounted) setWatchHabits(loaded);
    });
    return () => {
      mounted = false;
    };
  }, [aiMasterEnabled]);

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
    return mediaTypeFilter === "all"
      ? accessibleChannels
      : accessibleChannels.filter(
          (channel) => (channel.mediaType ?? "live") === mediaTypeFilter,
        );
  }, [accessibleChannels, mediaTypeFilter]);

  useEffect(() => {
    if (!mirrorClusteringEnabled || !aiMasterEnabled || !active) {
      return;
    }
    const controller = new AbortController();
    void clusterMirrorChannelsAsync(mediaFilteredChannels, { signal: controller.signal }).then(
      ({ clustered, aborted }) => {
        if (!aborted && !controller.signal.aborted) {
          setClusteredChannels(clustered);
        }
      },
    );
    return () => {
      controller.abort();
    };
  }, [active, aiMasterEnabled, mediaFilteredChannels, mirrorClusteringEnabled]);

  const activeChannels =
    mirrorClusteringEnabled && aiMasterEnabled ? clusteredChannels : mediaFilteredChannels;

  const clusteredChannelById = useMemo(() => {
    if (!mirrorClusteringEnabled || !aiMasterEnabled) return null;
    return new Map(activeChannels.map((ch) => [ch.id, ch]));
  }, [activeChannels, aiMasterEnabled, mirrorClusteringEnabled]);

  // Run channel classification in chunked async slices only while IPTV tab is active & AI is on.
  useEffect(() => {
    if (!categorizeEnabled) {
      queueMicrotask(() => setAiCategoryState({ byChannelId: new Map(), categoryCounts: [] }));
      return;
    }
    if (!active) return;
    const controller = new AbortController();
    void buildAiChannelCategoryMapAsync(activeChannels, undefined, {
      signal: controller.signal,
    }).then(({ byChannelId, categoryCounts, aborted }) => {
      if (!aborted && !controller.signal.aborted) {
        setAiCategoryState({ byChannelId, categoryCounts });
      }
    });
    return () => {
      controller.abort();
    };
  }, [active, activeChannels, categorizeEnabled]);

  const aiCategoryByChannelId = aiCategoryState.byChannelId;
  const aiCategoryCounts = categorizeEnabled ? aiCategoryState.categoryCounts : [];

  const parsedChannelIntent = useMemo(
    () =>
      categorizeEnabled
        ? parseNaturalChannelQuery(settings.search)
        : { residualQuery: settings.search.trim(), hasIntent: false },
    [categorizeEnabled, settings.search],
  );

  const enrichedChannels = useMemo(() => {
    if (!categorizeEnabled || aiCategoryByChannelId.size === 0) return activeChannels;
    return activeChannels.map((channel) => {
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
  }, [activeChannels, aiCategoryByChannelId, categorizeEnabled]);

  useEffect(() => {
    let cancelled = false;
    const effectiveQuery = parsedChannelIntent.hasIntent
      ? parsedChannelIntent.residualQuery
      : settings.search;
    const debounceMs = enrichedChannels.length > 5_000 ? 120 : 40;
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
            const wantLangKey = parsedChannelIntent.language
              ? canonicalMetadataKey("language", parsedChannelIntent.language)
              : "";
            const wantCountryKey = parsedChannelIntent.country
              ? canonicalMetadataKey("country", parsedChannelIntent.country)
              : "";
            nextVisible = nextVisible.filter((ch) => {
              const cls = aiCategoryByChannelId.get(ch.id);
              if (parsedChannelIntent.category && cls?.category !== parsedChannelIntent.category) {
                return false;
              }
              if (wantLangKey) {
                const rawLang = ch.language ?? cls?.inferredLanguage ?? "";
                const matchesLang = rawLang
                  .split(/[,;|/]/)
                  .some((part) => canonicalMetadataKey("language", part) === wantLangKey);
                if (!matchesLang) return false;
              }
              if (wantCountryKey) {
                const rawCountry = ch.country ?? cls?.inferredCountry ?? "";
                const matchesCountry = rawCountry
                  .split(/[,;|/]/)
                  .some((part) => canonicalMetadataKey("country", part) === wantCountryKey);
                if (!matchesCountry) return false;
              }
              if (parsedChannelIntent.liveOnly && (ch.mediaType ?? "live") !== "live") {
                return false;
              }
              return true;
            });
          }
          if (aiCategoryFilter && categorizeEnabled) {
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
    }, debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    aiCategoryByChannelId,
    aiCategoryFilter,
    categorizeEnabled,
    channelSortOrder,
    effectiveCountryFilter,
    effectiveGroupFilter,
    effectiveLanguageFilter,
    enrichedChannels,
    parsedChannelIntent,
    setError,
    settings.activeSourceId,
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
    if (!active || !aiMasterEnabled || !selectedChannel || selectedChannel.streamError) return;
    const timer = setTimeout(() => {
      void recordIptvWatchHabit({
        channelId: selectedChannel.id,
        channelName: selectedChannel.name,
        group: selectedChannel.group,
        programmeTitle: currentProgrammeTitle,
      }).then((next) => setWatchHabits(next));
    }, 2_500);
    return () => clearTimeout(timer);
  }, [active, aiMasterEnabled, currentProgrammeTitle, selectedChannel]);

  const whatsOnOpen = active && utilityModal === "whatsOn";
  const liveProgrammesNow = useMemo<LiveProgrammeEntry[]>(
    () =>
      whatsOnOpen && loadedGuides.length > 0
        ? getLiveProgrammesNow(
            loadedGuides,
            accessibleChannels,
            nowMs,
            settings.channelEpgOverrides,
          )
        : [],
    [accessibleChannels, loadedGuides, nowMs, settings.channelEpgOverrides, whatsOnOpen],
  );

  const exactLiveProgrammes = useMemo(() => {
    if (!whatsOnOpen) return [];
    const query = whatsOnQuery.trim().toLocaleLowerCase();
    if (!query) return liveProgrammesNow;
    return liveProgrammesNow.filter(
      ({ channel, programme }) =>
        programme.title.toLocaleLowerCase().includes(query) ||
        channel.name.toLocaleLowerCase().includes(query) ||
        (channel.group?.toLocaleLowerCase().includes(query) ?? false) ||
        (programme.description?.toLocaleLowerCase().includes(query) ?? false),
    );
  }, [liveProgrammesNow, whatsOnOpen, whatsOnQuery]);

  useEffect(() => {
    const trimmed = whatsOnQuery.trim();
    if (!whatsOnOpen || !trimmed || !aiMasterEnabled || exactLiveProgrammes.length > 0) {
      queueMicrotask(() => setSemanticLiveResults(null));
      return;
    }
    const controller = new AbortController();
    void semanticSearchProgrammesAsync(trimmed, liveProgrammesNow, {
      limit: 60,
      signal: controller.signal,
    }).then(({ results, aborted }) => {
      if (!aborted && !controller.signal.aborted) {
        setSemanticLiveResults(results);
      }
    });
    return () => {
      controller.abort();
    };
  }, [aiMasterEnabled, exactLiveProgrammes.length, liveProgrammesNow, whatsOnOpen, whatsOnQuery]);

  const filteredLiveProgrammes =
    semanticLiveResults !== null && exactLiveProgrammes.length === 0
      ? semanticLiveResults
      : exactLiveProgrammes;

  useEffect(() => {
    if (!whatsOnOpen || loadedGuides.length === 0) {
      queueMicrotask(() => setScheduleSearchResults([]));
      return;
    }
    const trimmed = whatsOnQuery.trim();
    if (!trimmed || !aiMasterEnabled) {
      const plain = searchProgrammesSchedule(loadedGuides, accessibleChannels, {
        query: trimmed,
        channelEpgOverrides: settings.channelEpgOverrides,
        now: nowMs,
        limit: 60,
      });
      queueMicrotask(() => setScheduleSearchResults(plain));
      return;
    }
    const base = searchProgrammesSchedule(loadedGuides, accessibleChannels, {
      query: undefined,
      channelEpgOverrides: settings.channelEpgOverrides,
      now: nowMs,
      limit: 15_000,
    });
    const controller = new AbortController();
    void semanticSearchProgrammesAsync(trimmed, base, {
      limit: 60,
      signal: controller.signal,
    }).then(({ results, aborted }) => {
      if (!aborted && !controller.signal.aborted) {
        setScheduleSearchResults(results);
      }
    });
    return () => {
      controller.abort();
    };
  }, [
    accessibleChannels,
    aiMasterEnabled,
    loadedGuides,
    nowMs,
    settings.channelEpgOverrides,
    whatsOnOpen,
    whatsOnQuery,
  ]);

  const recommendedProgrammes = useMemo<RecommendedProgrammeEntry[]>(() => {
    if (!whatsOnOpen || !aiMasterEnabled || loadedGuides.length === 0) return [];
    const upcoming = searchProgrammesSchedule(loadedGuides, accessibleChannels, {
      channelEpgOverrides: settings.channelEpgOverrides,
      now: nowMs,
      limit: 3_000,
    });
    const combined = [...liveProgrammesNow, ...upcoming];
    const deduped = new Map<string, ScheduleSearchEntry>();
    for (const entry of combined) {
      deduped.set(`${entry.channel.id}:${entry.programme.id}`, entry);
    }
    return recommendProgrammesForUser([...deduped.values()], watchHabits, {
      recentChannelIds: settings.recentChannelIds,
      favoriteChannelIds,
      watchlistKeywords: settings.epgWatchlistKeywords,
      nowMs,
      limit: 30,
    });
  }, [
    accessibleChannels,
    aiMasterEnabled,
    favoriteChannelIds,
    liveProgrammesNow,
    loadedGuides,
    nowMs,
    settings.channelEpgOverrides,
    settings.epgWatchlistKeywords,
    settings.recentChannelIds,
    watchHabits,
    whatsOnOpen,
  ]);

  const watchlistMatches = useMemo<ScheduleSearchEntry[]>(() => {
    if (!whatsOnOpen) return [];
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
    whatsOnOpen,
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
