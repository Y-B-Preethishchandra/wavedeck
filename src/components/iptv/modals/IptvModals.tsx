import type { MutableRefObject } from "react";

import type { IPTVColors, LoadedGuide, LoadedSource } from "../../../constants/iptv";
import type { RecommendedProgrammeEntry } from "../../../services/iptvAi/iptvHabitAi";
import type { useIptvSources } from "../../../hooks/iptv/useIptvSources";
import type { useIptvUiState } from "../../../hooks/iptv/useIptvUiState";
import type {
  DvrRecording,
  PlayerSettings,
  ProgrammeReminder,
} from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type {
  GuideSource,
  LiveProgrammeEntry,
  Programme,
  ScheduleSearchEntry,
} from "../../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../../utils/iptv/playlist";
import type { XtreamEpisodeItem } from "../../../utils/iptv/xtream";
import { AddSourceModal } from "./AddSourceModal";
import { ChannelEditModal } from "./ChannelEditModal";
import { ChannelFilterModal } from "./ChannelFilterModal";
import { EpgMatchModal } from "./EpgMatchModal";
import { IptvToolsModal } from "./IptvToolsModal";
import { SeriesEpisodesModal } from "./SeriesEpisodesModal";
import { TimelineEpgModal } from "./TimelineEpgModal";
import { VodInfoModal } from "./VodInfoModal";
import { WhatsOnModal } from "./WhatsOnModal";

type SourcesResult = ReturnType<typeof useIptvSources>;
type UiState = ReturnType<typeof useIptvUiState>;

export function IptvModals({
  colors,
  styles,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  isParentalLocked,
  settings,
  settingsRef,
  updateSettings,
  ui,
  sources,
  loadedSources,
  guideSources,
  loadedGuides,
  visibleChannels,
  accessibleChannels,
  allGroupOptions,
  recentChannels,
  reminders,
  remindersRef,
  saveReminders,
  toggleReminder,
  recordings,
  onDeleteRecording,
  onPlayRecording,
  onAnalyzeRecording,
  onAutoMatchEpg,
  onScheduleDvr,
  onExportM3u,
  onExportLiveOnlyM3u,
  isCheckingStreams,
  surfChannelCount,
  onCheckDeadStreams,
  isAdding,
  onPickLocalFile,
  onAddSource,
  filteredLiveProgrammes,
  scheduleSearchResults,
  recommendedProgrammes,
  watchlistMatches,
  nowMs,
  effectiveGroupFilter,
  effectiveCountryFilter,
  effectiveLanguageFilter,
  groupOptions,
  countryOptions,
  languageOptions,
  onSelectSource,
  onSelectChannel,
  onPlayCatchup,
  onSelectEpisode,
}: {
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isParentalLocked: boolean;
  settings: PlayerSettings;
  settingsRef: MutableRefObject<PlayerSettings>;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  ui: UiState;
  sources: PlaylistSource[];
  loadedSources: LoadedSource[];
  guideSources: GuideSource[];
  loadedGuides: LoadedGuide[];
  visibleChannels: Channel[];
  accessibleChannels: Channel[];
  allGroupOptions: string[];
  recentChannels: Channel[];
  reminders: ProgrammeReminder[];
  remindersRef: MutableRefObject<ProgrammeReminder[]>;
  saveReminders: (next: ProgrammeReminder[]) => void;
  toggleReminder: (programme: Programme, channel: Channel) => void;
  recordings: DvrRecording[];
  onDeleteRecording: (id: string) => void;
  onPlayRecording: (rec: DvrRecording, startSec?: number) => void;
  onAnalyzeRecording?: (id: string) => void;
  onAutoMatchEpg?: () => void;
  onScheduleDvr: (channel: Channel, programme: Programme) => void;
  onExportM3u: (excludeDead: boolean) => void;
  onExportLiveOnlyM3u: () => void;
  isCheckingStreams: boolean;
  surfChannelCount: number;
  onCheckDeadStreams: () => void;
  isAdding: boolean;
  onPickLocalFile: SourcesResult["pickLocalSourceFile"];
  onAddSource: SourcesResult["addSource"];
  filteredLiveProgrammes: LiveProgrammeEntry[];
  scheduleSearchResults: ScheduleSearchEntry[];
  recommendedProgrammes?: RecommendedProgrammeEntry[];
  watchlistMatches: ScheduleSearchEntry[];
  nowMs: number;
  effectiveGroupFilter: string | null;
  effectiveCountryFilter: string | null;
  effectiveLanguageFilter: string | null;
  groupOptions: string[];
  countryOptions: string[];
  languageOptions: string[];
  onSelectSource: (sourceId: string) => void;
  onSelectChannel: (channelId: string) => void;
  onPlayCatchup: (channel: Channel, programme: Programme, url: string) => void;
  onSelectEpisode: (channel: Channel, episode: XtreamEpisodeItem, recentIds: string[]) => void;
}) {
  return (
    <>
      <AddSourceModal
        visible={ui.sourceModalOpen}
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isAndroidTv={isAndroidTv}
        sourceType={ui.sourceType}
        setSourceType={ui.setSourceType}
        playlistInputMode={ui.playlistInputMode}
        setPlaylistInputMode={ui.setPlaylistInputMode}
        sourceName={ui.sourceName}
        setSourceName={ui.setSourceName}
        sourceUrl={ui.sourceUrl}
        setSourceUrl={ui.setSourceUrl}
        sourceContents={ui.sourceContents}
        setSourceContents={ui.setSourceContents}
        xtreamServerUrl={ui.xtreamServerUrl}
        setXtreamServerUrl={ui.setXtreamServerUrl}
        xtreamUsername={ui.xtreamUsername}
        setXtreamUsername={ui.setXtreamUsername}
        xtreamPassword={ui.xtreamPassword}
        setXtreamPassword={ui.setXtreamPassword}
        xtreamIncludeEpg={ui.xtreamIncludeEpg}
        setXtreamIncludeEpg={ui.setXtreamIncludeEpg}
        stalkerPortalUrl={ui.stalkerPortalUrl}
        setStalkerPortalUrl={ui.setStalkerPortalUrl}
        stalkerMacAddress={ui.stalkerMacAddress}
        setStalkerMacAddress={ui.setStalkerMacAddress}
        customUserAgent={ui.customUserAgentInput}
        setCustomUserAgent={ui.setCustomUserAgentInput}
        customReferrer={ui.customReferrerInput}
        setCustomReferrer={ui.setCustomReferrerInput}
        error={ui.error}
        isAdding={isAdding}
        onClose={() => ui.setSourceModalOpen(false)}
        onPickLocalFile={() =>
          void onPickLocalFile(ui.sourceName, (patch) => {
            if (patch.sourceType) ui.setSourceType(patch.sourceType);
            if (patch.sourceName !== undefined) ui.setSourceName(patch.sourceName);
            ui.setSourceUrl(patch.sourceUrl);
            ui.setSourceContents(patch.sourceContents);
          })
        }
        onSubmit={() =>
          void onAddSource(
            {
              sourceType: ui.sourceType,
              playlistInputMode: ui.playlistInputMode,
              sourceName: ui.sourceName,
              sourceUrl: ui.sourceUrl,
              sourceContents: ui.sourceContents,
              xtreamServerUrl: ui.xtreamServerUrl,
              xtreamUsername: ui.xtreamUsername,
              xtreamPassword: ui.xtreamPassword,
              xtreamIncludeEpg: ui.xtreamIncludeEpg,
              stalkerPortalUrl: ui.stalkerPortalUrl,
              stalkerMacAddress: ui.stalkerMacAddress,
              customUserAgent: ui.customUserAgentInput,
              customReferrer: ui.customReferrerInput,
            },
            () => {
              ui.setSourceName("");
              ui.setSourceUrl("");
              ui.setSourceContents("");
              ui.setXtreamServerUrl("");
              ui.setXtreamUsername("");
              ui.setXtreamPassword("");
              ui.setStalkerPortalUrl("");
              ui.setStalkerMacAddress("");
              ui.setCustomUserAgentInput("");
              ui.setCustomReferrerInput("");
            },
          )
        }
      />

      <TimelineEpgModal
        visible={ui.epgGridOpen}
        onClose={() => ui.setEpgGridOpen(false)}
        channels={visibleChannels}
        sources={sources}
        loadedGuides={loadedGuides}
        reminders={reminders}
        channelEpgOverrides={settings.channelEpgOverrides}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        colors={colors}
        onTuneLive={onSelectChannel}
        onPlayCatchup={onPlayCatchup}
        onToggleReminder={toggleReminder}
        onScheduleDvr={onScheduleDvr}
      />

      <SeriesEpisodesModal
        modal={ui.seriesEpisodesModal}
        vodResumePositions={settings.vodResumePositions}
        styles={styles}
        isLightTheme={isLightTheme}
        accentGlowColor={colors.accentDark}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        onClose={() => ui.setSeriesEpisodesModal(null)}
        onSelectEpisode={(channel, ep) => {
          const existingRecent = settingsRef.current.recentChannelIds ?? [];
          onSelectEpisode(channel, ep, existingRecent);
        }}
      />

      <VodInfoModal
        modal={ui.vodInfoModal}
        resumeSeconds={
          ui.vodInfoModal
            ? settings.vodResumePositions?.[ui.vodInfoModal.channel.id]
            : undefined
        }
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        onPlay={onSelectChannel}
        onClose={() => ui.setVodInfoModal(null)}
      />

      <EpgMatchModal
        channel={ui.epgMatchTarget}
        loadedGuides={loadedGuides}
        currentOverrideKey={
          ui.epgMatchTarget
            ? settings.channelEpgOverrides?.[ui.epgMatchTarget.id]
            : undefined
        }
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        aiEnabled={settings.aiEnabled !== false && settings.aiSmartEpgEnabled !== false}
        onSelectGuideChannel={(channelId, guideKey) => {
          updateSettings({
            channelEpgOverrides: {
              ...(settingsRef.current.channelEpgOverrides ?? {}),
              [channelId]: guideKey,
            },
          });
          ui.setNotice("EPG channel linked.");
        }}
        onClearOverride={(channelId) => {
          const next = { ...(settingsRef.current.channelEpgOverrides ?? {}) };
          delete next[channelId];
          updateSettings({ channelEpgOverrides: next });
          ui.setNotice("Reset to automatic EPG matching.");
        }}
        onClose={() => ui.setEpgMatchTarget(null)}
      />

      <ChannelEditModal
        channel={ui.channelEditTarget}
        override={
          ui.channelEditTarget
            ? settings.channelOverrides?.[ui.channelEditTarget.id]
            : undefined
        }
        customGroups={settings.customGroups ?? []}
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        onSaveOverride={(channelId, next) => {
          updateSettings({
            channelOverrides: {
              ...(settingsRef.current.channelOverrides ?? {}),
              [channelId]: next,
            },
          });
          ui.setNotice("Saved channel customizations.");
        }}
        onClearOverride={(channelId) => {
          const next = { ...(settingsRef.current.channelOverrides ?? {}) };
          delete next[channelId];
          updateSettings({ channelOverrides: next });
          ui.setNotice("Reset channel edits.");
        }}
        onUpdateCustomGroups={(nextGroups) => {
          updateSettings({ customGroups: nextGroups });
        }}
        onOpenEpgMapper={(ch) => ui.setEpgMatchTarget(ch)}
        onClose={() => ui.setChannelEditTarget(null)}
      />

      <ChannelFilterModal
        filterPicker={ui.filterPicker}
        styles={styles}
        isLightTheme={isLightTheme}
        accentGlowColor={colors.accentDark}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        isParentalLocked={isParentalLocked}
        settings={settings}
        sources={sources}
        loadedSources={loadedSources}
        groupFilter={effectiveGroupFilter}
        countryFilter={effectiveCountryFilter}
        languageFilter={effectiveLanguageFilter}
        groupOptions={groupOptions}
        countryOptions={countryOptions}
        languageOptions={languageOptions}
        onSelectSource={onSelectSource}
        onSetGroupFilter={ui.setGroupFilter}
        onSetCountryFilter={ui.setCountryFilter}
        onSetLanguageFilter={ui.setLanguageFilter}
        onClose={() => ui.setFilterPicker(null)}
      />

      <WhatsOnModal
        visible={ui.utilityModal === "whatsOn"}
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        aiEnabled={settings.aiEnabled !== false}
        whatsOnQuery={ui.whatsOnQuery}
        setWhatsOnQuery={ui.setWhatsOnQuery}
        filteredLiveProgrammes={filteredLiveProgrammes}
        scheduleSearchResults={scheduleSearchResults}
        recommendedProgrammes={recommendedProgrammes}
        watchlistMatches={watchlistMatches}
        watchlistKeywords={settings.epgWatchlistKeywords}
        onUpdateWatchlistKeywords={(next) =>
          updateSettings({ epgWatchlistKeywords: next })
        }
        channels={accessibleChannels}
        reminders={reminders}
        onToggleReminder={toggleReminder}
        onScheduleDvr={onScheduleDvr}
        guideSources={guideSources}
        onSelectChannel={onSelectChannel}
        onClose={() => ui.setUtilityModal(null)}
        nowMs={nowMs}
      />

      <IptvToolsModal
        visible={ui.utilityModal === "tools"}
        colors={colors}
        styles={styles}
        isLightTheme={isLightTheme}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        settings={settings}
        updateSettings={updateSettings}
        keepPlayingAcrossTabs={ui.keepPlayingAcrossTabs}
        setKeepPlayingAcrossTabs={ui.setKeepPlayingAcrossTabs}
        recentChannels={recentChannels}
        reminders={reminders}
        remindersRef={remindersRef}
        saveReminders={saveReminders}
        isCheckingStreams={isCheckingStreams}
        surfChannelCount={surfChannelCount}
        onCheckDeadStreams={onCheckDeadStreams}
        allGroupOptions={allGroupOptions}
        sources={sources}
        recordings={recordings}
        onDeleteRecording={onDeleteRecording}
        onPlayRecording={onPlayRecording}
        onAnalyzeRecording={onAnalyzeRecording}
        onAutoMatchEpg={onAutoMatchEpg}
        onExportM3u={onExportM3u}
        onExportLiveOnlyM3u={onExportLiveOnlyM3u}
        isParentalLocked={isParentalLocked}
        setParentalUnlocked={ui.setParentalUnlocked}
        pinInput={ui.pinInput}
        setPinInput={ui.setPinInput}
        pinFormError={ui.pinFormError}
        setPinFormError={ui.setPinFormError}
        onSelectChannel={onSelectChannel}
        setNotice={ui.setNotice}
        notice={ui.notice}
        error={ui.error}
        onClearNotice={() => ui.setNotice("")}
        onClearError={() => ui.setError("")}
        onClose={() => ui.setUtilityModal(null)}
      />
    </>
  );
}
