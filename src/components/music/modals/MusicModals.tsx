import React, { useMemo } from 'react';
import { Animated, Platform } from 'react-native';
import { type PlayerThemeId } from '../../../constants/music';
import { getPlayerThemePalette, type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type EqualizerSettings } from '../../../types/equalizer';
import {
  type CustomEqualizerPreset,
  type Playlist,
  type SmartPlaylistRule,
  type SmartPlaylistSortBy,
  type Track,
} from '../../../types/music';
import { type BatchTagCleanupAction } from '../../../utils/music/tagCleanup';
import { compareMetadataValues } from '../../../utils/music/musicUtils';
import EqualizerSheet from '../equalizer/EqualizerSheet';
import { QueueSheet } from '../QueueSheet';
import {
  SleepTimerSheet,
  TrackDetailsSheet,
  TrackOptionsSheet,
} from '../TrackSheets';
import { BatchMetadataModal, type BatchTagDraft } from './BatchMetadataModal';
import { BatchPlaylistModal } from './BatchPlaylistModal';
import { DrivingModeModal } from './DrivingModeModal';
import { DuplicateReviewModal } from './DuplicateReviewModal';
import { MetadataEditorModal, type MetadataEditorFields } from './MetadataEditorModal';
import { PlaylistEditorModal } from './PlaylistEditorModal';
import { SmartPlaylistBuilderModal } from './SmartPlaylistBuilderModal';
import { TrackPlaylistPickerModal } from './TrackPlaylistPickerModal';

interface MusicModalsProps {
  colors: ThemeColors;
  styles: MusicStyles;
  isLightTheme: boolean;
  playerTheme?: PlayerThemeId;
  notice?: string;
  onClearNotice?: () => void;
  reduceMotion?: boolean;
  tracks: Track[];
  playlists: Playlist[];
  playlistsReady: boolean;
  currentTrack: Track | null;
  playbackQueue: Track[];
  queueRowOffsets: Map<string, Animated.Value>;
  isQueueOpen: boolean;
  isAddingQueueTracks: boolean;
  draggingQueueTrackId: string | null;
  onCloseQueue: () => void;
  onToggleAddingQueueTracks: () => void;
  onClearQueue: () => void;
  onAddTrackToQueue: (track: Track) => void;
  onMoveQueueTrack: (trackId: string, targetIndex: number) => void;
  onQueueDragStateChange: (trackId: string | null) => void;
  onRemoveQueueTrack: (track: Track, index: number) => void;
  onJumpToQueueTrack?: (track: Track, index: number) => void;
  onUndoQueueChange?: () => void;
  canUndoQueueChange?: boolean;
  onSmoothOrderQueue?: () => void;
  onSaveQueueAsPlaylist: () => void;
  trackOptionsTrack: Track | null;
  onCloseTrackOptions: () => void;
  onRestoreTrack: () => void;
  onAddOptionTrackToQueue: () => void;
  onPlayOptionTrackNext: () => void;
  onPlayOptionTrackSimilarRadio?: () => void;
  onPreviewOptionTrackHook?: () => void;
  onToggleOptionTrackFavorite: () => void;
  onToggleOptionTrackRememberPosition: () => void;
  onOpenOptionTrackBookmarks: () => void;
  onManageOptionTrackPlaylists: () => void;
  onEditOptionTrackMetadata: () => void;
  onViewOptionTrackDetails: () => void;
  onChangeOptionTrackArtwork: () => void;
  onClearOptionTrackArtwork: () => void;
  onRemoveOptionTrack: () => void;
  detailsTrack: Track | null;
  onCloseDetailsTrack: () => void;
  playlistTrack: Track | null;
  onClosePlaylistTrack: () => void;
  onCreatePlaylistWithTrack: (trackId: string) => void;
  onTogglePlaylistTrack: (playlist: Playlist, track: Track, updatedAt: number) => void;
  isMetadataEditorOpen: boolean;
  metadataEditorFields: MetadataEditorFields;
  isLookingUpOnlineMetadata?: boolean;
  onCloseMetadataEditor: () => void;
  onMetadataEditorFieldsChange: (
    updater: (current: MetadataEditorFields) => MetadataEditorFields,
  ) => void;
  onLookupOnlineMetadata?: () => void;
  onSaveMetadataEditor: () => void;
  isPlaylistEditorOpen: boolean;
  isEditingExistingPlaylist: boolean;
  playlistName: string;
  playlistFormError: string;
  onClosePlaylistEditor: () => void;
  onPlaylistNameChange: (name: string) => void;
  onSavePlaylistEditor: () => void;
  duplicateReviewGroups: Track[][];
  resolvingDuplicateGroupKeys: Set<string>;
  onCloseDuplicateReview: () => void;
  onAutoPruneDuplicates: () => void;
  onKeepDuplicateTrack: (keeper: Track, group: Track[]) => void;
  isSmartBuilderOpen: boolean;
  isEditingSmartPlaylist?: boolean;
  smartBuilderName: string;
  smartBuilderMatchAll: boolean;
  smartBuilderRules: SmartPlaylistRule[];
  smartBuilderSortBy?: SmartPlaylistSortBy;
  smartBuilderSortDirection?: 'ascending' | 'descending';
  smartBuilderLimit?: string;
  onCloseSmartBuilder: () => void;
  onSmartBuilderNameChange: (value: string) => void;
  onSmartBuilderMatchAllChange: (matchAll: boolean) => void;
  onSmartBuilderRulesChange: (
    updater: (prev: SmartPlaylistRule[]) => SmartPlaylistRule[],
  ) => void;
  onSmartBuilderSortByChange?: (sortBy: SmartPlaylistSortBy) => void;
  onSmartBuilderSortDirectionChange?: (dir: 'ascending' | 'descending') => void;
  onSmartBuilderLimitChange?: (limit: string) => void;
  onSaveSmartPlaylist: () => void;
  batchPlaylistModalOpen: boolean;
  selectedCount: number;
  onCloseBatchPlaylistModal: () => void;
  onCreateNewFromBatchSelection: () => void;
  onBatchAddToPlaylist: (playlist: Playlist) => void;
  batchMetadataModalOpen: boolean;
  batchTagDraft: BatchTagDraft;
  onCloseBatchMetadataModal: () => void;
  onBatchTagDraftChange: (updater: (prev: BatchTagDraft) => BatchTagDraft) => void;
  onBatchCleanupTags?: (action: BatchTagCleanupAction) => void;
  onSaveBatchMetadata: () => void;
  isSleepTimerOpen: boolean;
  sleepTimerMinutes: number;
  sleepTimerEndsAt?: number | null;
  stopAfterCurrentTrack: boolean;
  sleepTimerFadeOut?: boolean;
  onCloseSleepTimer: () => void;
  onToggleStopAfterTrack: () => void;
  onToggleSleepTimerFadeOut?: () => void;
  onExtendSleepTimer?: (extraMinutes: number) => void;
  onSelectSleepTimer: (minutes: number) => void;
  isDrivingModeOpen?: boolean;
  drivingPlayback?: { currentTime: number; duration: number; playing: boolean };
  skipIntervalSeconds?: 15 | 30;
  onCloseDrivingMode?: () => void;
  onDrivingTogglePlayback?: () => void;
  onDrivingPrevious?: () => void;
  onDrivingNext?: () => void;
  onDrivingSeek?: (seconds: number) => void;
  onDrivingToggleFavorite?: () => void;
  onDrivingShuffleLibrary?: () => void;
  onDrivingPlayPlaylist?: (playlist: Playlist) => void;
  isEqualizerOpen: boolean;
  equalizerSettings: EqualizerSettings;
  customEqPresets: CustomEqualizerPreset[];
  audioRouteName: string;
  onCloseEqualizer: () => void;
  onEqualizerChange: (settings: EqualizerSettings) => void;
  onSaveCustomEqPreset: (name: string, routeName?: string) => void;
  onRenameCustomEqPreset: (id: string, nextName: string) => void;
  onDeleteCustomEqPreset: (id: string) => void;
}

export function MusicModals(props: MusicModalsProps) {
  const { colors, styles } = props;
  const playerPalette = useMemo(
    () => getPlayerThemePalette(props.playerTheme ?? 'lime', props.isLightTheme ? 'light' : 'dark'),
    [props.isLightTheme, props.playerTheme],
  );

  return (
    <>
      <DuplicateReviewModal
        groups={props.duplicateReviewGroups}
        resolvingGroupKeys={props.resolvingDuplicateGroupKeys}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseDuplicateReview}
        onAutoPrune={props.onAutoPruneDuplicates}
        onKeepTrack={props.onKeepDuplicateTrack}
      />
      <SmartPlaylistBuilderModal
        visible={props.isSmartBuilderOpen}
        isEditing={props.isEditingSmartPlaylist}
        name={props.smartBuilderName}
        matchAll={props.smartBuilderMatchAll}
        rules={props.smartBuilderRules}
        sortBy={props.smartBuilderSortBy}
        sortDirection={props.smartBuilderSortDirection}
        limit={props.smartBuilderLimit}
        mutedColor={colors.muted}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseSmartBuilder}
        onNameChange={props.onSmartBuilderNameChange}
        onMatchAllChange={props.onSmartBuilderMatchAllChange}
        onRulesChange={props.onSmartBuilderRulesChange}
        onSortByChange={props.onSmartBuilderSortByChange}
        onSortDirectionChange={props.onSmartBuilderSortDirectionChange}
        onLimitChange={props.onSmartBuilderLimitChange}
        onSave={props.onSaveSmartPlaylist}
      />
      <BatchPlaylistModal
        visible={props.batchPlaylistModalOpen}
        selectedCount={props.selectedCount}
        playlists={props.playlists}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseBatchPlaylistModal}
        onCreateNewFromSelection={props.onCreateNewFromBatchSelection}
        onAddToPlaylist={props.onBatchAddToPlaylist}
      />
      <BatchMetadataModal
        visible={props.batchMetadataModalOpen}
        selectedCount={props.selectedCount}
        draft={props.batchTagDraft}
        mutedColor={colors.muted}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseBatchMetadataModal}
        onDraftChange={props.onBatchTagDraftChange}
        onCleanupTags={props.onBatchCleanupTags}
        onApply={props.onSaveBatchMetadata}
      />
      <QueueSheet
        visible={props.isQueueOpen}
        tracks={props.tracks}
        playbackQueue={props.playbackQueue}
        currentTrack={props.currentTrack}
        isAddingQueueTracks={props.isAddingQueueTracks}
        draggingQueueTrackId={props.draggingQueueTrackId}
        queueRowOffsets={props.queueRowOffsets}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={playerPalette.selectedSurface}
        onClose={props.onCloseQueue}
        onToggleAdding={props.onToggleAddingQueueTracks}
        onClear={props.onClearQueue}
        onAddTrack={props.onAddTrackToQueue}
        onMoveTrack={props.onMoveQueueTrack}
        onDragStateChange={props.onQueueDragStateChange}
        onRemoveTrack={props.onRemoveQueueTrack}
        onJumpToTrack={props.onJumpToQueueTrack}
        onUndoQueueChange={props.onUndoQueueChange}
        canUndoQueueChange={props.canUndoQueueChange}
        onSmoothOrderQueue={props.onSmoothOrderQueue}
        onSaveAsPlaylist={props.onSaveQueueAsPlaylist}
        notificationColors={playerPalette}
        notice={props.notice}
        onClearNotice={props.onClearNotice}
        reduceMotion={props.reduceMotion}
      />
      <TrackOptionsSheet
        track={props.trackOptionsTrack}
        playlistsReady={props.playlistsReady}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseTrackOptions}
        onRestore={props.onRestoreTrack}
        onAddToQueue={props.onAddOptionTrackToQueue}
        onPlayNext={props.onPlayOptionTrackNext}
        onPlaySimilarRadio={props.onPlayOptionTrackSimilarRadio}
        onPreviewHook={props.onPreviewOptionTrackHook}
        onToggleFavorite={props.onToggleOptionTrackFavorite}
        onToggleRememberPosition={props.onToggleOptionTrackRememberPosition}
        onOpenBookmarks={props.onOpenOptionTrackBookmarks}
        onManagePlaylists={props.onManageOptionTrackPlaylists}
        onEditMetadata={props.onEditOptionTrackMetadata}
        onViewDetails={props.onViewOptionTrackDetails}
        onChangeArtwork={props.onChangeOptionTrackArtwork}
        onClearArtwork={props.onClearOptionTrackArtwork}
        onRemove={props.onRemoveOptionTrack}
      />
      <TrackDetailsSheet
        track={props.detailsTrack}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        formatMetadataValue={compareMetadataValues}
        onClose={props.onCloseDetailsTrack}
      />
      <TrackPlaylistPickerModal
        track={props.playlistTrack}
        playlists={props.playlists}
        playlistsReady={props.playlistsReady}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onClosePlaylistTrack}
        onCreateWithTrack={props.onCreatePlaylistWithTrack}
        onTogglePlaylistTrack={props.onTogglePlaylistTrack}
      />
      <MetadataEditorModal
        visible={props.isMetadataEditorOpen}
        fields={props.metadataEditorFields}
        isLookingUpOnline={props.isLookingUpOnlineMetadata}
        colors={{ muted: colors.muted, accent: colors.accent }}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onCloseMetadataEditor}
        onFieldsChange={props.onMetadataEditorFieldsChange}
        onLookupOnline={props.onLookupOnlineMetadata}
        onSave={props.onSaveMetadataEditor}
      />
      <PlaylistEditorModal
        visible={props.isPlaylistEditorOpen}
        isEditingExisting={props.isEditingExistingPlaylist}
        playlistName={props.playlistName}
        formError={props.playlistFormError}
        colors={{ muted: colors.muted, accent: colors.accent }}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={colors.selectedSurface}
        onClose={props.onClosePlaylistEditor}
        onNameChange={props.onPlaylistNameChange}
        onSave={props.onSavePlaylistEditor}
      />
      <SleepTimerSheet
        visible={props.isSleepTimerOpen}
        selectedMinutes={props.sleepTimerMinutes}
        sleepTimerEndsAt={props.sleepTimerEndsAt}
        stopAfterCurrentTrack={props.stopAfterCurrentTrack}
        sleepTimerFadeOut={props.sleepTimerFadeOut}
        styles={styles}
        isLightTheme={props.isLightTheme}
        accentGlowColor={playerPalette.selectedSurface}
        onClose={props.onCloseSleepTimer}
        onExtendTimer={props.onExtendSleepTimer}
        onToggleFadeOut={props.onToggleSleepTimerFadeOut}
        onToggleStopAfterTrack={props.onToggleStopAfterTrack}
        onSelect={props.onSelectSleepTimer}
      />
      {props.onCloseDrivingMode && props.drivingPlayback && (
        <DrivingModeModal
          visible={Boolean(props.isDrivingModeOpen)}
          track={props.currentTrack}
          playback={props.drivingPlayback}
          skipIntervalSeconds={props.skipIntervalSeconds ?? 15}
          playlists={props.playlists}
          colors={playerPalette}
          styles={styles}
          onClose={props.onCloseDrivingMode}
          onTogglePlayback={props.onDrivingTogglePlayback ?? (() => undefined)}
          onPrevious={props.onDrivingPrevious ?? (() => undefined)}
          onNext={props.onDrivingNext ?? (() => undefined)}
          onSeek={props.onDrivingSeek ?? (() => undefined)}
          onToggleFavorite={props.onDrivingToggleFavorite ?? (() => undefined)}
          onShuffleLibrary={props.onDrivingShuffleLibrary ?? (() => undefined)}
          onPlayPlaylist={props.onDrivingPlayPlaylist ?? (() => undefined)}
          notice={props.notice}
          onClearNotice={props.onClearNotice}
          reduceMotion={props.reduceMotion}
        />
      )}
      <EqualizerSheet
        light={props.isLightTheme}
        playerTheme={props.playerTheme}
        onChange={props.onEqualizerChange}
        onClose={props.onCloseEqualizer}
        settings={props.equalizerSettings}
        visible={props.isEqualizerOpen}
        customPresets={props.customEqPresets}
        audioRouteLabel={Platform.OS === 'web' ? undefined : props.audioRouteName}
        onSaveCustomPreset={props.onSaveCustomEqPreset}
        onRenameCustomPreset={props.onRenameCustomEqPreset}
        onDeleteCustomPreset={props.onDeleteCustomEqPreset}
        notice={props.notice}
        onClearNotice={props.onClearNotice}
        reduceMotion={props.reduceMotion}
      />
    </>
  );
}
