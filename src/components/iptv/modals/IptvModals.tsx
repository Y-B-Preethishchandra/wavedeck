import type { MutableRefObject } from "react";

import type { useIptvSources } from "../../../hooks/iptv/useIptvSources";
import type { useIptvUiState } from "../../../hooks/iptv/useIptvUiState";
import type { IPTVColors, LoadedGuide, LoadedSource } from "../../../constants/iptv";
import type { PlayerSettings, ProgrammeReminder } from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { GuideSource, LiveProgrammeEntry, Programme } from "../../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../../utils/iptv/playlist";
import type { XtreamEpisodeItem } from "../../../utils/iptv/xtream";
import { AddSourceModal } from "./AddSourceModal";
import { ChannelFilterModal } from "./ChannelFilterModal";
import { IptvToolsModal } from "./IptvToolsModal";
import { SeriesEpisodesModal } from "./SeriesEpisodesModal";
import { TimelineEpgModal } from "./TimelineEpgModal";
import { WhatsOnModal } from "./WhatsOnModal";

type SourcesResult = ReturnType<typeof useIptvSources>;
type UiState = ReturnType<typeof useIptvUiState>;

export function IptvModals({
  colors,
  styles,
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
  allGroupOptions,
  recentChannels,
  reminders,
  remindersRef,
  saveReminders,
  toggleReminder,
  isCheckingStreams,
  surfChannelCount,
  onCheckDeadStreams,
  isAdding,
  onPickLocalFile,
  onAddSource,
  filteredLiveProgrammes,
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
  allGroupOptions: string[];
  recentChannels: Channel[];
  reminders: ProgrammeReminder[];
  remindersRef: MutableRefObject<ProgrammeReminder[]>;
  saveReminders: (next: ProgrammeReminder[]) => void;
  toggleReminder: (programme: Programme, channel: Channel) => void;
  isCheckingStreams: boolean;
  surfChannelCount: number;
  onCheckDeadStreams: () => void;
  isAdding: boolean;
  onPickLocalFile: SourcesResult["pickLocalSourceFile"];
  onAddSource: SourcesResult["addSource"];
  filteredLiveProgrammes: LiveProgrammeEntry[];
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
            },
            () => {
              ui.setSourceName("");
              ui.setSourceUrl("");
              ui.setSourceContents("");
              ui.setXtreamServerUrl("");
              ui.setXtreamUsername("");
              ui.setXtreamPassword("");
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
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        colors={colors}
        onTuneLive={onSelectChannel}
        onPlayCatchup={onPlayCatchup}
        onToggleReminder={toggleReminder}
      />

      <SeriesEpisodesModal
        modal={ui.seriesEpisodesModal}
        styles={styles}
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        onClose={() => ui.setSeriesEpisodesModal(null)}
        onSelectEpisode={(channel, ep) => {
          const existingRecent = settingsRef.current.recentChannelIds ?? [];
          onSelectEpisode(channel, ep, existingRecent);
        }}
      />

      <ChannelFilterModal
        filterPicker={ui.filterPicker}
        styles={styles}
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
        isTvDevice={isTvDevice}
        isAndroidTv={isAndroidTv}
        whatsOnQuery={ui.whatsOnQuery}
        setWhatsOnQuery={ui.setWhatsOnQuery}
        filteredLiveProgrammes={filteredLiveProgrammes}
        guideSources={guideSources}
        onSelectChannel={onSelectChannel}
        onClose={() => ui.setUtilityModal(null)}
      />

      <IptvToolsModal
        visible={ui.utilityModal === "tools"}
        colors={colors}
        styles={styles}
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
        isParentalLocked={isParentalLocked}
        setParentalUnlocked={ui.setParentalUnlocked}
        pinInput={ui.pinInput}
        setPinInput={ui.setPinInput}
        pinFormError={ui.pinFormError}
        setPinFormError={ui.setPinFormError}
        onSelectChannel={onSelectChannel}
        setNotice={ui.setNotice}
        onClose={() => ui.setUtilityModal(null)}
      />
    </>
  );
}
