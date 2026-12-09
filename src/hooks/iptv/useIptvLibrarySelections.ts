import { type MutableRefObject, useCallback, useEffect, useMemo } from "react";

import { type LoadedSource, REQUEST_TIMEOUT_MS } from "../../constants/iptv";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { Channel } from "../../utils/iptv/playlist";
import { fetchXtreamSeriesEpisodes } from "../../utils/iptv/xtream";
import type { useIptvUiState } from "./useIptvUiState";

export function useIptvLibrarySelections({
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
}: {
  loadedSources: LoadedSource[];
  favoriteChannelIds: string[];
  settings: PlayerSettings;
  settingsRef: MutableRefObject<PlayerSettings>;
  isParentalLocked: boolean;
  isLoading: boolean;
  ui: ReturnType<typeof useIptvUiState>;
  sourcesRefBridge: MutableRefObject<{ id: string; xtream?: { serverUrl: string; username: string; password: string } }[]>;
  resetVodResumeRef: MutableRefObject<() => void>;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  allChannelsRef: MutableRefObject<Channel[]>;
}) {
  const {
    setGroupFilter,
    setCountryFilter,
    setLanguageFilter,
    setCatchupPlayback,
    setActiveEpisodePlayback,
    setNotice,
    setSeriesEpisodesModal,
    setError,
  } = ui;

  const selectSource = useCallback(
    (activeSourceId: string, additionalSettings: Partial<PlayerSettings> = {}) => {
      if (settingsRef.current.activeSourceId !== activeSourceId) {
        setGroupFilter(null);
        setCountryFilter(null);
        setLanguageFilter(null);
      }
      updateSettings({ ...additionalSettings, activeSourceId });
    },
    [setCountryFilter, setGroupFilter, setLanguageFilter, settingsRef, updateSettings],
  );

  const selectChannel = useCallback(
    (channelId: string | null) => {
      if (!channelId) {
        setCatchupPlayback(null);
        setActiveEpisodePlayback(null);
        resetVodResumeRef.current();
        updateSettings({ selectedChannelId: null });
        return;
      }
      const target = allChannelsRef.current.find((c) => c.id === channelId);
      if (target?.mediaType === "series" && target.seriesId) {
        const source = sourcesRefBridge.current.find((s) => s.id === target.sourceId);
        if (source?.xtream) {
          setNotice(`Loading episodes for "${target.name}"…`);
          void fetchXtreamSeriesEpisodes(source.xtream, target.seriesId, REQUEST_TIMEOUT_MS)
            .then((episodes) => {
              if (episodes.length > 0) {
                setNotice("");
                setSeriesEpisodesModal({ channel: target, episodes });
              } else {
                setNotice(`No episodes returned for "${target.name}".`);
              }
            })
            .catch((epError: unknown) => {
              setError(
                epError instanceof Error
                  ? epError.message
                  : `Could not load episodes for "${target.name}".`,
              );
            });
          return;
        }
      }
      setCatchupPlayback(null);
      setActiveEpisodePlayback(null);
      resetVodResumeRef.current();
      const existingRecent = settingsRef.current.recentChannelIds ?? [];
      const nextRecent = [
        channelId,
        ...existingRecent.filter((id) => id !== channelId),
      ].slice(0, 12);
      updateSettings({
        selectedChannelId: channelId,
        recentChannelIds: nextRecent,
      });
    },
    [
      allChannelsRef,
      resetVodResumeRef,
      setActiveEpisodePlayback,
      setCatchupPlayback,
      setError,
      setNotice,
      setSeriesEpisodesModal,
      settingsRef,
      sourcesRefBridge,
      updateSettings,
    ],
  );

  const allChannels = useMemo(
    () => loadedSources.flatMap(({ channels }) => channels),
    [loadedSources],
  );
  useEffect(() => {
    allChannelsRef.current = allChannels;
  }, [allChannels, allChannelsRef]);

  const accessibleChannels = useMemo(() => {
    if (!isParentalLocked) return allChannels;
    const lockedSourceIds = new Set(settings.lockedSourceIds ?? []);
    const lockedGroups = new Set(
      (settings.lockedGroupKeys ?? []).map((group) => group.toLocaleLowerCase()),
    );
    return allChannels.filter(
      (channel) =>
        !lockedSourceIds.has(channel.sourceId) &&
        (!channel.group || !lockedGroups.has(channel.group.toLocaleLowerCase())),
    );
  }, [allChannels, isParentalLocked, settings.lockedGroupKeys, settings.lockedSourceIds]);

  const allGroupOptions = useMemo(() => {
    const groups = new Map<string, string>();
    for (const channel of accessibleChannels) {
      const normalized = channel.group?.trim();
      if (!normalized) continue;
      const key = normalized.toLocaleLowerCase();
      if (!groups.has(key)) groups.set(key, normalized);
    }
    return [...groups.values()].sort((a, b) => a.localeCompare(b));
  }, [accessibleChannels]);

  useEffect(() => {
    if (isLoading) return;
    const selectedChannelId = settingsRef.current.selectedChannelId;
    if (
      selectedChannelId &&
      !accessibleChannels.some((channel) => channel.id === selectedChannelId)
    ) {
      updateSettings({ selectedChannelId: null });
    }
  }, [accessibleChannels, isLoading, settingsRef, updateSettings]);

  const favoriteChannelIdSet = useMemo(() => new Set(favoriteChannelIds), [favoriteChannelIds]);
  const favoriteChannels = useMemo(() => {
    const byId = new Map(accessibleChannels.map((channel) => [channel.id, channel]));
    return favoriteChannelIds
      .map((id) => byId.get(id))
      .filter((channel): channel is Channel => Boolean(channel));
  }, [accessibleChannels, favoriteChannelIds]);

  const recentChannels = useMemo(() => {
    const byId = new Map(accessibleChannels.map((channel) => [channel.id, channel]));
    return (settings.recentChannelIds ?? [])
      .map((id) => byId.get(id))
      .filter((channel): channel is Channel => Boolean(channel));
  }, [accessibleChannels, settings.recentChannelIds]);

  const rawSelectedChannel =
    accessibleChannels.find((c) => c.id === settings.selectedChannelId) ?? null;
  const selectedChannel = useMemo(() => {
    if (!rawSelectedChannel) return null;
    if (ui.catchupPlayback && ui.catchupPlayback.channelId === rawSelectedChannel.id) {
      return {
        ...rawSelectedChannel,
        url: ui.catchupPlayback.url,
        fallbackUrls: undefined,
      };
    }
    if (
      ui.activeEpisodePlayback &&
      ui.activeEpisodePlayback.channelId === rawSelectedChannel.id
    ) {
      return {
        ...rawSelectedChannel,
        name: `${rawSelectedChannel.name} · ${ui.activeEpisodePlayback.title}`,
        url: ui.activeEpisodePlayback.url,
        fallbackUrls: undefined,
      };
    }
    return rawSelectedChannel;
  }, [rawSelectedChannel, ui.activeEpisodePlayback, ui.catchupPlayback]);

  const castStreamUrls = useMemo(
    () => (selectedChannel ? [selectedChannel.url, ...(selectedChannel.fallbackUrls ?? [])] : []),
    [selectedChannel],
  );
  const hasCastableCandidate = useMemo(
    () => castStreamUrls.some((url) => /^https?:\/\//i.test(url.trim())),
    [castStreamUrls],
  );

  return {
    selectSource,
    selectChannel,
    allChannels,
    accessibleChannels,
    allGroupOptions,
    favoriteChannelIdSet,
    favoriteChannels,
    recentChannels,
    selectedChannel,
    castStreamUrls,
    hasCastableCandidate,
  };
}
