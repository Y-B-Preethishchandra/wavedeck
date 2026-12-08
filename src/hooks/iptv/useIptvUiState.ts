import { useState } from "react";

import type { ChannelFilterPicker } from "../../constants/iptv";
import type { ChannelSortOrder } from "../../utils/iptv/channelFilters";
import type { Channel, ChannelMediaType } from "../../utils/iptv/playlist";
import type { XtreamEpisodeItem } from "../../utils/iptv/xtream";

export function useIptvUiState() {
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceType, setSourceType] = useState<"playlist" | "guide">("playlist");
  const [playlistInputMode, setPlaylistInputMode] = useState<"m3u" | "xtream">("m3u");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceContents, setSourceContents] = useState("");
  const [xtreamServerUrl, setXtreamServerUrl] = useState("");
  const [xtreamUsername, setXtreamUsername] = useState("");
  const [xtreamPassword, setXtreamPassword] = useState("");
  const [xtreamIncludeEpg, setXtreamIncludeEpg] = useState(true);
  const [mediaTypeFilter, setMediaTypeFilter] = useState<"all" | ChannelMediaType>("all");
  const [epgGridOpen, setEpgGridOpen] = useState(false);
  const [keepPlayingAcrossTabs, setKeepPlayingAcrossTabs] = useState(false);
  const [catchupPlayback, setCatchupPlayback] = useState<{
    channelId: string;
    title: string;
    url: string;
  } | null>(null);
  const [seriesEpisodesModal, setSeriesEpisodesModal] = useState<{
    channel: Channel;
    episodes: XtreamEpisodeItem[];
  } | null>(null);
  const [activeEpisodePlayback, setActiveEpisodePlayback] = useState<{
    channelId: string;
    episodeId: string;
    title: string;
    url: string;
  } | null>(null);
  const [channelSortOrder, setChannelSortOrder] = useState<ChannelSortOrder>("asc");
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<string | null>(null);
  const [filterPicker, setFilterPicker] = useState<ChannelFilterPicker | null>(null);
  const [playerMenu, setPlayerMenu] = useState<"speed" | "subtitles" | "audio" | "fit" | null>(null);
  const [utilityModal, setUtilityModal] = useState<"whatsOn" | "tools" | null>(null);
  const [parentalUnlocked, setParentalUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinFormError, setPinFormError] = useState("");
  const [whatsOnQuery, setWhatsOnQuery] = useState("");
  const [showEpgOverlay, setShowEpgOverlay] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isCasting, setIsCasting] = useState(false);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [showTvOverlayControls, setShowTvOverlayControls] = useState(true);

  return {
    sourceModalOpen,
    setSourceModalOpen,
    sourceType,
    setSourceType,
    playlistInputMode,
    setPlaylistInputMode,
    sourceName,
    setSourceName,
    sourceUrl,
    setSourceUrl,
    sourceContents,
    setSourceContents,
    xtreamServerUrl,
    setXtreamServerUrl,
    xtreamUsername,
    setXtreamUsername,
    xtreamPassword,
    setXtreamPassword,
    xtreamIncludeEpg,
    setXtreamIncludeEpg,
    mediaTypeFilter,
    setMediaTypeFilter,
    epgGridOpen,
    setEpgGridOpen,
    keepPlayingAcrossTabs,
    setKeepPlayingAcrossTabs,
    catchupPlayback,
    setCatchupPlayback,
    seriesEpisodesModal,
    setSeriesEpisodesModal,
    activeEpisodePlayback,
    setActiveEpisodePlayback,
    channelSortOrder,
    setChannelSortOrder,
    groupFilter,
    setGroupFilter,
    countryFilter,
    setCountryFilter,
    languageFilter,
    setLanguageFilter,
    filterPicker,
    setFilterPicker,
    playerMenu,
    setPlayerMenu,
    utilityModal,
    setUtilityModal,
    parentalUnlocked,
    setParentalUnlocked,
    pinInput,
    setPinInput,
    pinFormError,
    setPinFormError,
    whatsOnQuery,
    setWhatsOnQuery,
    showEpgOverlay,
    setShowEpgOverlay,
    notice,
    setNotice,
    error,
    setError,
    isCasting,
    setIsCasting,
    isPlayerFullscreen,
    setIsPlayerFullscreen,
    showTvOverlayControls,
    setShowTvOverlayControls,
  };
}
