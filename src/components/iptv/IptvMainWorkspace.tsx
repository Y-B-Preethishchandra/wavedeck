import type { ComponentRef, MutableRefObject, RefObject } from "react";
import { View } from "react-native";

import type {
  IPTVColors,
  LoadedGuide,
  LoadedSource,
  StreamHealthStatus,
} from "../../constants/iptv";
import type { useIptvChannelView } from "../../hooks/iptv/useIptvChannelView";
import type { useIptvControls } from "../../hooks/iptv/useIptvControls";
import type { useIptvPlayerEngine } from "../../hooks/iptv/useIptvPlayerEngine";
import type { useIptvUiState } from "../../hooks/iptv/useIptvUiState";
import type { PlayerSettings, ProgrammeReminder } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { GuideSource, Programme } from "../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import { IptvChannelSection } from "./IptvChannelSection";
import { IptvPlayerControls } from "./IptvPlayerControls";
import { IptvPlayerStage } from "./IptvPlayerStage";
import { IptvProgrammeSection } from "./IptvProgrammeSection";
import { IptvSidebar } from "./IptvSidebar";
import { MultiViewStage } from "./MultiViewStage";

export function IptvMainWorkspace({
  colors,
  styles,
  isLightTheme = false,
  ambientBlurTarget,
  active,
  windowHeight,
  isTvDevice,
  isAndroidTv,
  isCompact,
  isOffline,
  isLoading,
  isParentalLocked,
  isPlaybackActiveHere,
  hasCastableCandidate,
  castStreamUrls,
  stopCastRef,
  sleepTimerRemainingMinutes,
  onOpenSleepTimer,
  settings,
  updateSettings,
  ui,
  engine,
  controls,
  view,
  selectedChannel,
  allChannels,
  accessibleChannels,
  accessibleChannelsCount,
  sources,
  loadedSources,
  guideSources,
  loadedGuides,
  favoriteChannels,
  favoriteChannelIdSet,
  continueWatchingItems,
  reminders,
  streamHealthByChannelId,
  isRecording,
  recordingElapsedSec,
  onToggleRecording,
  onCaptureSnapshot,
  onVlcRecordingCreated,
  onVlcSnapshot,
  onScheduleDvr,
  onPickExternalSubtitle,
  onLoadHlsSidecarSubtitles,
  onClearExternalSubtitle,
  onPlayUpNext,
  onDismissUpNext,
  onOpenVodInfo,
  onRefreshXtreamStatus,
  onExportM3u,
  onSelectSource,
  onSelectChannel,
  onToggleFavorite,
  onMoveFavorite,
  onToggleReminder,
  onRefreshSources,
  onRemoveSource,
  onRemoveGuide,
}: {
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  active: boolean;
  windowHeight: number;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isCompact: boolean;
  isOffline: boolean;
  isLoading: boolean;
  isParentalLocked: boolean;
  isPlaybackActiveHere: boolean;
  hasCastableCandidate: boolean;
  castStreamUrls: string[];
  stopCastRef: MutableRefObject<(() => void) | null>;
  sleepTimerRemainingMinutes: number;
  onOpenSleepTimer?: () => void;
  settings: PlayerSettings;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  ui: ReturnType<typeof useIptvUiState>;
  engine: ReturnType<typeof useIptvPlayerEngine>;
  controls: ReturnType<typeof useIptvControls>;
  view: ReturnType<typeof useIptvChannelView>;
  selectedChannel: Channel | null;
  allChannels: Channel[];
  accessibleChannels: Channel[];
  accessibleChannelsCount: number;
  sources: PlaylistSource[];
  loadedSources: LoadedSource[];
  guideSources: GuideSource[];
  loadedGuides: LoadedGuide[];
  favoriteChannels: Channel[];
  favoriteChannelIdSet: Set<string>;
  continueWatchingItems: { key: string; channel: Channel; positionSec: number; episodeId?: string }[];
  reminders: ProgrammeReminder[];
  streamHealthByChannelId: Record<string, StreamHealthStatus>;
  isRecording: boolean;
  recordingElapsedSec: number;
  onToggleRecording: () => void;
  onCaptureSnapshot: () => void;
  onVlcRecordingCreated: (path: string) => void;
  onVlcSnapshot: (event: { success: boolean; path?: string; error?: string }) => void;
  onScheduleDvr: (channel: Channel, programme: Programme) => void;
  onPickExternalSubtitle: () => void;
  onLoadHlsSidecarSubtitles?: () => void;
  onClearExternalSubtitle: () => void;
  onPlayUpNext: () => void;
  onDismissUpNext: () => void;
  onOpenVodInfo: (channel: Channel) => void;
  onRefreshXtreamStatus: (source: PlaylistSource) => void;
  onExportM3u: () => void;
  onSelectSource: (sourceId: string) => void;
  onSelectChannel: (channelId: string) => void;
  onToggleFavorite: (channelId: string) => void;
  onMoveFavorite: (channelId: string, delta: -1 | 1) => void;
  onToggleReminder: (programme: Programme, channel: Channel) => void;
  onRefreshSources: () => void;
  onRemoveSource: (source: PlaylistSource) => void;
  onRemoveGuide: (guide: GuideSource) => void;
}) {
  const canSeek = Boolean(
    selectedChannel &&
      !ui.isCasting &&
      (engine.isUsingVlc
        ? engine.vlcDuration > 0
        : !engine.player.isLive &&
          Number.isFinite(engine.player.duration) &&
          engine.player.duration > 0),
  );

  return (
    <View
      style={[
        styles.layout,
        isCompact && styles.layoutCompact,
        ui.isPlayerFullscreen && styles.fullscreenContainer,
      ]}
    >
      <View style={[styles.mainColumn, ui.isPlayerFullscreen && styles.fullscreenMainColumn]}>
        {ui.multiViewEnabled && !ui.isPlayerFullscreen ? (
          <MultiViewStage
            layout={ui.multiViewLayout}
            setLayout={ui.setMultiViewLayout}
            slots={ui.multiViewSlots}
            setSlots={ui.setMultiViewSlots}
            activeAudioIndex={ui.multiViewActiveAudioIndex}
            setActiveAudioIndex={ui.setMultiViewActiveAudioIndex}
            channels={accessibleChannels}
            sources={sources}
            defaultUserAgent={settings.defaultUserAgent}
            colors={colors}
            styles={styles}
            isLightTheme={isLightTheme}
            onExpandChannel={(channelId) => {
              ui.setMultiViewEnabled(false);
              onSelectChannel(channelId);
            }}
            onExitMultiView={() => ui.setMultiViewEnabled(false)}
          />
        ) : (
          <IptvPlayerStage
            styles={styles}
            isLightTheme={isLightTheme}
            active={active}
            windowHeight={windowHeight}
            isTvDevice={isTvDevice}
            isAndroidTv={isAndroidTv}
            isPlayerFullscreen={ui.isPlayerFullscreen}
            showTvOverlayControls={ui.showTvOverlayControls}
            setShowTvOverlayControls={ui.setShowTvOverlayControls}
            selectedChannel={selectedChannel}
            isUsingVlc={engine.isUsingVlc}
            vlcPlayerRef={engine.vlcPlayerRef}
            vlcStreamUrl={engine.vlcStreamUrl}
            vlcPlaybackOptions={engine.resolvedVlcPlaybackOptions}
            vlcRetryKey={engine.vlcRetryKey}
            vlcIsPlaying={engine.vlcIsPlaying}
            vlcAudioTrackId={engine.vlcAudioTrackId}
            vlcTextTrackId={engine.vlcTextTrackId}
            vlcRate={engine.playbackRate}
            externalSubtitleUri={ui.externalSubtitles?.uri}
            externalSubtitleCues={ui.externalSubtitles?.cues}
            isPlaybackActiveHere={isPlaybackActiveHere}
            isCasting={ui.isCasting}
            isMuted={controls.isMuted}
            isPlaying={engine.isPlaying}
            volumePercent={controls.volumePercent}
            currentTime={engine.currentTime}
            canSeek={canSeek}
            settings={settings}
            updateSettings={updateSettings}
            videoViewRef={engine.videoViewRef}
            player={engine.player}
            activeStreamUrl={engine.activeStreamUrl}
            qualityLimitIndex={engine.qualityLimitIndex}
            streamIndex={engine.streamIndex}
            retryAttempt={engine.retryAttempt}
            catchupPlayback={ui.catchupPlayback}
            activeEpisodePlayback={ui.activeEpisodePlayback}
            showEpgOverlay={ui.showEpgOverlay}
            setShowEpgOverlay={ui.setShowEpgOverlay}
            programmeGuide={view.programmeGuide}
            numericZapOsd={view.numericZapOsd}
            livePausedAtMs={engine.livePausedAtMs}
            onJumpToLive={engine.jumpToLive}
            isRecording={isRecording}
            recordingElapsedSec={recordingElapsedSec}
            onToggleRecording={onToggleRecording}
            upNextPrompt={ui.upNextPrompt}
            onPlayUpNext={onPlayUpNext}
            onDismissUpNext={onDismissUpNext}
            fullscreenDrawerOpen={ui.fullscreenDrawerOpen}
            setFullscreenDrawerOpen={ui.setFullscreenDrawerOpen}
            surfChannels={view.surfChannels}
            onSelectChannel={onSelectChannel}
            onSeekBy={engine.seekBy}
            onClearCatchup={() => ui.setCatchupPlayback(null)}
            onVlcError={engine.onVlcError}
            onVlcLoading={engine.onVlcLoading}
            onVlcPlaying={engine.onVlcPlaying}
            onVlcProgress={engine.onVlcProgress}
            onVlcEnd={engine.onVlcEnd}
            onVlcAudioTracksLoaded={engine.setVlcAudioTracks}
            onVlcTextTracksLoaded={engine.setVlcTextTracks}
            onVlcRecordingCreated={onVlcRecordingCreated}
            onVlcSnapshot={onVlcSnapshot}
            onTogglePlayPause={controls.togglePlayPause}
            onStopPlayback={engine.stopPlayback}
            onStepChannel={view.stepChannel}
            onAdjustVolume={controls.adjustVolume}
            onToggleMute={controls.toggleMute}
            onCycleVideoContentFit={controls.cycleVideoContentFit}
            onOpenEpgGrid={() => ui.setEpgGridOpen(true)}
            onToggleDiagnostics={() =>
              updateSettings({ showStreamDiagnostics: !settings.showStreamDiagnostics })
            }
            onToggleFullscreen={controls.togglePlayerFullscreen}
          />
        )}

        {!ui.multiViewEnabled && !ui.isPlayerFullscreen && selectedChannel && !selectedChannel.streamError ? (
          <IptvPlayerControls
            colors={colors}
            styles={styles}
            isLightTheme={isLightTheme}
            ambientBlurTarget={ambientBlurTarget}
            isTvDevice={isTvDevice}
            isAndroidTv={isAndroidTv}
            isPlayerFullscreen={ui.isPlayerFullscreen}
            selectedChannel={selectedChannel}
            isUsingVlc={engine.isUsingVlc}
            isCasting={ui.isCasting}
            hasCastableCandidate={hasCastableCandidate}
            castStreamUrls={castStreamUrls}
            onCastingChange={controls.onCastingChange}
            onCastError={controls.onCastError}
            stopCastRef={stopCastRef}
            canSeek={canSeek}
            isPlaying={engine.isPlaying}
            isMuted={controls.isMuted}
            volumePercent={controls.volumePercent}
            currentTime={engine.currentTime}
            duration={engine.isUsingVlc ? engine.vlcDuration : engine.player.duration}
            isLive={engine.isUsingVlc ? engine.vlcDuration <= 0 : engine.player.isLive}
            playbackRate={engine.playbackRate}
            settings={settings}
            showEpgOverlay={ui.showEpgOverlay}
            setShowEpgOverlay={ui.setShowEpgOverlay}
            previousRecentChannel={view.previousRecentChannel}
            sleepTimerRemainingMinutes={sleepTimerRemainingMinutes}
            onOpenSleepTimer={onOpenSleepTimer}
            playerMenu={ui.playerMenu}
            setPlayerMenu={ui.setPlayerMenu}
            availableSubtitleTracks={engine.availableSubtitleTracks}
            subtitleTrack={engine.subtitleTrack}
            vlcTextTracks={engine.vlcTextTracks}
            vlcTextTrackId={engine.vlcTextTrackId}
            setVlcTextTrackId={engine.setVlcTextTrackId}
            externalSubtitleLabel={ui.externalSubtitles?.label}
            onPickExternalSubtitle={onPickExternalSubtitle}
            onLoadHlsSidecarSubtitles={onLoadHlsSidecarSubtitles}
            onClearExternalSubtitle={onClearExternalSubtitle}
            vlcAudioTracks={engine.vlcAudioTracks}
            vlcAudioTrackId={engine.vlcAudioTrackId}
            setVlcAudioTrackId={engine.setVlcAudioTrackId}
            availableAudioTracks={engine.availableAudioTracks}
            audioTrack={engine.audioTrack}
            isRecording={isRecording}
            onToggleRecording={onToggleRecording}
            onCaptureSnapshot={onCaptureSnapshot}
            onOpenDvrList={() => {
              ui.setPinInput("");
              ui.setPinFormError("");
              ui.setUtilityModal("tools");
            }}
            livePausedAtMs={engine.livePausedAtMs}
            onJumpToLive={engine.jumpToLive}
            onSeekBy={engine.seekBy}
            onSetPlaybackRate={engine.setPlaybackRate}
            onSetSubtitleTrack={engine.setSubtitleTrack}
            onSetAudioTrack={engine.setAudioTrack}
            onTogglePlayPause={controls.togglePlayPause}
            onStopPlayback={engine.stopPlayback}
            onAdjustVolume={controls.adjustVolume}
            onToggleMute={controls.toggleMute}
            onToggleFullscreen={controls.togglePlayerFullscreen}
            onStepChannel={view.stepChannel}
            onSelectChannel={onSelectChannel}
            onUpdateSettings={updateSettings}
          />
        ) : null}

        {!ui.isPlayerFullscreen ? (
          <>
            <IptvProgrammeSection
              colors={colors}
              styles={styles}
              isLightTheme={isLightTheme}
              ambientBlurTarget={ambientBlurTarget}
              nowMs={view.nowMs}
              selectedChannel={selectedChannel}
              isRetrying={engine.isRetrying}
              isUsingVlc={engine.isUsingVlc}
              vlcIsLoading={engine.vlcIsLoading}
              vlcError={engine.vlcError}
              status={engine.status}
              playbackErrorMessage={engine.playbackError?.message}
              recoveryMessage={engine.recoveryMessage}
              isOffline={isOffline}
              onRetryPlayback={engine.retryPlayback}
              guideSources={guideSources}
              guideMatchAmbiguous={view.guideMatchResolution.ambiguous}
              programmeGuide={view.programmeGuide}
              reminders={reminders}
              onToggleReminder={onToggleReminder}
              onScheduleDvr={onScheduleDvr}
              onOpenEpgMapper={(ch) => ui.setEpgMatchTarget(ch)}
              onOpenVodInfo={onOpenVodInfo}
            />
            <IptvChannelSection
              colors={colors}
              styles={styles}
              isLoading={isLoading}
              sources={sources}
              allChannelsCount={allChannels.length}
              favoriteChannels={favoriteChannels}
              favoriteChannelIdSet={favoriteChannelIdSet}
              visibleChannels={view.visibleChannels}
              streamHealthByChannelId={streamHealthByChannelId}
              settings={settings}
              mediaCounts={view.mediaCounts}
              mediaTypeFilter={ui.mediaTypeFilter}
              setMediaTypeFilter={ui.setMediaTypeFilter}
              channelNumberInput={view.channelNumberInput}
              setChannelNumberInput={view.setChannelNumberInput}
              onJumpToChannelNumber={view.jumpToChannelNumber}
              channelSortOrder={ui.channelSortOrder}
              setChannelSortOrder={ui.setChannelSortOrder}
              groupFilter={view.effectiveGroupFilter}
              countryFilter={view.effectiveCountryFilter}
              languageFilter={view.effectiveLanguageFilter}
              setFilterPicker={ui.setFilterPicker}
              onUpdateSettings={updateSettings}
              onSelectChannel={onSelectChannel}
              onToggleFavorite={onToggleFavorite}
              onMoveFavorite={onMoveFavorite}
              onEditChannel={(ch) => ui.setChannelEditTarget(ch)}
              onOpenVodInfo={onOpenVodInfo}
              continueWatchingItems={continueWatchingItems}
              onClearContinueWatching={(key) => {
                const next = { ...(settings.vodResumePositions ?? {}) };
                delete next[key];
                updateSettings({ vodResumePositions: next });
              }}
              aiCategoryCounts={
                settings.aiEnabled !== false && settings.aiChannelCategorizeEnabled !== false
                  ? view.aiCategoryCounts
                  : undefined
              }
              aiCategoryFilter={view.aiCategoryFilter}
              onSelectAiCategory={view.setAiCategoryFilter}
              mirrorClusteringEnabled={view.mirrorClusteringEnabled}
              onToggleMirrorClustering={
                settings.aiEnabled !== false
                  ? () => view.setMirrorClusteringEnabled((prev) => !prev)
                  : undefined
              }
            />
          </>
        ) : null}
      </View>

      {!ui.isPlayerFullscreen ? (
        <IptvSidebar
          styles={styles}
          isLightTheme={isLightTheme}
          ambientBlurTarget={ambientBlurTarget}
          isCompact={isCompact}
          isLoading={isLoading}
          isParentalLocked={isParentalLocked}
          settings={settings}
          accessibleChannelsCount={accessibleChannelsCount}
          sources={sources}
          loadedSources={loadedSources}
          guideSources={guideSources}
          loadedGuides={loadedGuides}
          onRefreshSources={onRefreshSources}
          onSelectSource={onSelectSource}
          onRemoveSource={onRemoveSource}
          onRemoveGuide={onRemoveGuide}
          onOpenAddGuide={() => {
            ui.setError("");
            ui.setNotice("");
            ui.setSourceType("guide");
            ui.setSourceModalOpen(true);
          }}
          onRefreshXtreamStatus={onRefreshXtreamStatus}
          onExportM3u={onExportM3u}
        />
      ) : null}
    </View>
  );
}
