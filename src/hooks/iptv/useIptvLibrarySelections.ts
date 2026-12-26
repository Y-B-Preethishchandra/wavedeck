import { type MutableRefObject, useCallback, useEffect, useMemo, useState } from "react";

import { type LoadedSource, REQUEST_TIMEOUT_MS } from "../../constants/iptv";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import { applyChannelCustomizations } from "../../utils/iptv/channelCustomization";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import { resolveStalkerStreamUrl } from "../../utils/iptv/stalker";
import { fetchXtreamSeriesInfo, fetchXtreamVodInfo } from "../../utils/iptv/xtream";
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
  sourcesRefBridge: MutableRefObject<PlaylistSource[]>;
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
    setVodInfoModal,
    setUpNextPrompt,
    setError,
  } = ui;

  const [resolvedStalkerUrls, setResolvedStalkerUrls] = useState<Record<string, string>>({});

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

  const openVodInfo = useCallback(
    (channel: Channel) => {
      const source = sourcesRefBridge.current.find((s) => s.id === channel.sourceId);
      if (!source?.xtream || !channel.streamId) {
        setVodInfoModal({ channel, info: null, loading: false });
        return;
      }
      setVodInfoModal({ channel, info: null, loading: true });
      void fetchXtreamVodInfo(source.xtream, channel.streamId, REQUEST_TIMEOUT_MS)
        .then((info) => {
          setVodInfoModal({ channel, info, loading: false });
        })
        .catch(() => {
          setVodInfoModal({ channel, info: null, loading: false });
        });
    },
    [setVodInfoModal, sourcesRefBridge],
  );

  const selectChannel = useCallback(
    (channelId: string | null) => {
      setUpNextPrompt(null);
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
          void fetchXtreamSeriesInfo(source.xtream, target.seriesId, REQUEST_TIMEOUT_MS)
            .then(({ metadata, episodes }) => {
              if (episodes.length > 0) {
                setNotice("");
                setSeriesEpisodesModal({ channel: target, episodes, metadata });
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
      if (target?.stalkerCmd) {
        const source = sourcesRefBridge.current.find((s) => s.id === target.sourceId);
        const isPlaceholderUrl = target.url.includes("?stalker_");
        if (source?.stalker) {
          setNotice(`Resolving Stalker stream for "${target.name}"…`);
          void resolveStalkerStreamUrl(
            source.stalker,
            target.stalkerCmd,
            target.stalkerType ?? "itv",
            REQUEST_TIMEOUT_MS,
          )
            .then((resolvedUrl) => {
              setNotice("");
              setResolvedStalkerUrls((prev) => ({ ...prev, [target.id]: resolvedUrl }));
              if (isPlaceholderUrl) {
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
              }
            })
            .catch((stalkerErr: unknown) => {
              setError(
                stalkerErr instanceof Error
                  ? stalkerErr.message
                  : `Could not resolve stream for "${target.name}".`,
              );
            });
          if (isPlaceholderUrl) return;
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
      setUpNextPrompt,
      settingsRef,
      sourcesRefBridge,
      updateSettings,
    ],
  );

  const rawAllChannels = useMemo(
    () => loadedSources.flatMap(({ channels }) => channels),
    [loadedSources],
  );
  const allChannels = useMemo(
    () =>
      applyChannelCustomizations(
        rawAllChannels,
        settings.channelOverrides,
        settings.customGroups,
      ),
    [rawAllChannels, settings.channelOverrides, settings.customGroups],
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

  const continueWatchingItems = useMemo(() => {
    const positions = settings.vodResumePositions ?? {};
    const byId = new Map(accessibleChannels.map((c) => [c.id, c]));
    const items: {
      key: string;
      channel: Channel;
      positionSec: number;
      episodeId?: string;
    }[] = [];
    for (const [key, positionSec] of Object.entries(positions)) {
      if (typeof positionSec !== "number" || positionSec < 5) continue;
      if (key.startsWith("series:")) {
        const [, channelId, episodeId] = key.split(":");
        const ch = channelId ? byId.get(channelId) : undefined;
        if (ch && episodeId) items.push({ key, channel: ch, positionSec, episodeId });
      } else {
        const ch = byId.get(key);
        if (ch) items.push({ key, channel: ch, positionSec });
      }
    }
    return items.slice(-12).reverse();
  }, [accessibleChannels, settings.vodResumePositions]);

  const rawSelectedChannel =
    accessibleChannels.find((c) => c.id === settings.selectedChannelId) ?? null;
  const selectedChannel = useMemo(() => {
    if (!rawSelectedChannel) return null;
    const stalkerResolved = resolvedStalkerUrls[rawSelectedChannel.id];
    const baseChannel = stalkerResolved
      ? { ...rawSelectedChannel, url: stalkerResolved }
      : rawSelectedChannel;
    if (ui.catchupPlayback && ui.catchupPlayback.channelId === baseChannel.id) {
      return {
        ...baseChannel,
        url: ui.catchupPlayback.url,
        fallbackUrls: undefined,
      };
    }
    if (
      ui.activeEpisodePlayback &&
      ui.activeEpisodePlayback.channelId === baseChannel.id
    ) {
      return {
        ...baseChannel,
        name: `${baseChannel.name} · ${ui.activeEpisodePlayback.title}`,
        url: ui.activeEpisodePlayback.url,
        fallbackUrls: undefined,
      };
    }
    return baseChannel;
  }, [rawSelectedChannel, resolvedStalkerUrls, ui.activeEpisodePlayback, ui.catchupPlayback]);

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
    openVodInfo,
    rawAllChannels,
    allChannels,
    accessibleChannels,
    allGroupOptions,
    favoriteChannelIdSet,
    favoriteChannels,
    recentChannels,
    continueWatchingItems,
    selectedChannel,
    castStreamUrls,
    hasCastableCandidate,
  };
}
