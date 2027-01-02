import { useState } from "react";

import type { ChannelFilterPicker, PlayerMenuKind } from "../../constants/iptv";
import type { ChannelSortOrder } from "../../utils/iptv/channelFilters";
import type { Channel, ChannelMediaType } from "../../utils/iptv/playlist";
import type { SubtitleCue } from "../../utils/iptv/subtitles";
import type {
  XtreamEpisodeItem,
  XtreamSeriesMetadata,
  XtreamVodInfo,
} from "../../utils/iptv/xtream";

export function useIptvUiState() {
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceType, setSourceType] = useState<"playlist" | "guide">("playlist");
  const [playlistInputMode, setPlaylistInputMode] = useState<"m3u" | "xtream" | "stalker">("m3u");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceContents, setSourceContents] = useState("");
  const [xtreamServerUrl, setXtreamServerUrl] = useState("");
  const [xtreamUsername, setXtreamUsername] = useState("");
  const [xtreamPassword, setXtreamPassword] = useState("");
  const [xtreamIncludeEpg, setXtreamIncludeEpg] = useState(true);
  const [stalkerPortalUrl, setStalkerPortalUrl] = useState("");
  const [stalkerMacAddress, setStalkerMacAddress] = useState("");
  const [customUserAgentInput, setCustomUserAgentInput] = useState("");
  const [customReferrerInput, setCustomReferrerInput] = useState("");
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
    metadata?: XtreamSeriesMetadata;
  } | null>(null);
  const [activeEpisodePlayback, setActiveEpisodePlayback] = useState<{
    channelId: string;
    episodeId: string;
    title: string;
    url: string;
  } | null>(null);
  const [vodInfoModal, setVodInfoModal] = useState<{
    channel: Channel;
    info: XtreamVodInfo | null;
    loading: boolean;
  } | null>(null);
  const [upNextPrompt, setUpNextPrompt] = useState<{
    channel: Channel;
    episode: XtreamEpisodeItem;
    secondsLeft: number;
  } | null>(null);
  const [channelSortOrder, setChannelSortOrder] = useState<ChannelSortOrder>("asc");
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [countryFilter, setCountryFilter] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<string | null>(null);
  const [filterPicker, setFilterPicker] = useState<ChannelFilterPicker | null>(null);
  const [playerMenu, setPlayerMenu] = useState<PlayerMenuKind>(null);
  const [utilityModal, setUtilityModal] = useState<
    "whatsOn" | "tools" | "epgMatch" | "channelEdit" | "multiView" | null
  >(null);
  const [epgMatchTarget, setEpgMatchTarget] = useState<Channel | null>(null);
  const [channelEditTarget, setChannelEditTarget] = useState<Channel | null>(null);
  const [externalSubtitles, setExternalSubtitles] = useState<{
    label: string;
    uri: string;
    cues: SubtitleCue[];
  } | null>(null);
  const [multiViewEnabled, setMultiViewEnabled] = useState(false);
  const [multiViewLayout, setMultiViewLayout] = useState<2 | 4>(2);
  const [multiViewSlots, setMultiViewSlots] = useState<(string | null)[]>([null, null, null, null]);
  const [multiViewActiveAudioIndex, setMultiViewActiveAudioIndex] = useState(0);
  const [fullscreenDrawerOpen, setFullscreenDrawerOpen] = useState(false);
  const [parentalUnlocked, setParentalUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinFormError, setPinFormError] = useState("");
  const [whatsOnQuery, setWhatsOnQuery] = useState("");
  const [showEpgOverlay, setShowEpgOverlay] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [reminderBanner, setReminderBanner] = useState<{
    id: string;
    title: string;
    detail: string;
    channelId: string;
  } | null>(null);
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
    stalkerPortalUrl,
    setStalkerPortalUrl,
    stalkerMacAddress,
    setStalkerMacAddress,
    customUserAgentInput,
    setCustomUserAgentInput,
    customReferrerInput,
    setCustomReferrerInput,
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
    vodInfoModal,
    setVodInfoModal,
    upNextPrompt,
    setUpNextPrompt,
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
    epgMatchTarget,
    setEpgMatchTarget,
    channelEditTarget,
    setChannelEditTarget,
    externalSubtitles,
    setExternalSubtitles,
    multiViewEnabled,
    setMultiViewEnabled,
    multiViewLayout,
    setMultiViewLayout,
    multiViewSlots,
    setMultiViewSlots,
    multiViewActiveAudioIndex,
    setMultiViewActiveAudioIndex,
    fullscreenDrawerOpen,
    setFullscreenDrawerOpen,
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
    reminderBanner,
    setReminderBanner,
    isCasting,
    setIsCasting,
    isPlayerFullscreen,
    setIsPlayerFullscreen,
    showTvOverlayControls,
    setShowTvOverlayControls,
  };
}
