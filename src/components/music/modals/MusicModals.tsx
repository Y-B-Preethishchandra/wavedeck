import React from 'react';
import { Animated, Platform } from 'react-native';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type EqualizerSettings } from '../../../types/equalizer';
import {
  type CustomEqualizerPreset,
  type Playlist,
  type SmartPlaylistRule,
  type Track,
} from '../../../types/music';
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
import { DuplicateReviewModal } from './DuplicateReviewModal';
import { MetadataEditorModal, type MetadataEditorFields } from './MetadataEditorModal';
import { PlaylistEditorModal } from './PlaylistEditorModal';
import { SmartPlaylistBuilderModal } from './SmartPlaylistBuilderModal';
import { TrackPlaylistPickerModal } from './TrackPlaylistPickerModal';

interface MusicModalsProps {
  colors: ThemeColors;
  styles: MusicStyles;
  isLightTheme: boolean;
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
  onSaveQueueAsPlaylist: () => void;
  trackOptionsTrack: Track | null;
  onCloseTrackOptions: () => void;
  onRestoreTrack: () => void;
  onAddOptionTrackToQueue: () => void;
  onPlayOptionTrackNext: () => void;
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
  onCloseMetadataEditor: () => void;
  onMetadataEditorFieldsChange: (
    updater: (current: MetadataEditorFields) => MetadataEditorFields,
  ) => void;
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
  smartBuilderName: string;
  smartBuilderMatchAll: boolean;
  smartBuilderRules: SmartPlaylistRule[];
  onCloseSmartBuilder: () => void;
  onSmartBuilderNameChange: (value: string) => void;
  onSmartBuilderMatchAllChange: (matchAll: boolean) => void;
  onSmartBuilderRulesChange: (
    updater: (prev: SmartPlaylistRule[]) => SmartPlaylistRule[],
  ) => void;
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
  onSaveBatchMetadata: () => void;
  isSleepTimerOpen: boolean;
  sleepTimerMinutes: number;
  stopAfterCurrentTrack: boolean;
  onCloseSleepTimer: () => void;
  onToggleStopAfterTrack: () => void;
  onSelectSleepTimer: (minutes: number) => void;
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

  return (
    <>
      <DuplicateReviewModal
        groups={props.duplicateReviewGroups}
        resolvingGroupKeys={props.resolvingDuplicateGroupKeys}
        styles={styles}
        onClose={props.onCloseDuplicateReview}
        onAutoPrune={props.onAutoPruneDuplicates}
        onKeepTrack={props.onKeepDuplicateTrack}
      />
      <SmartPlaylistBuilderModal
        visible={props.isSmartBuilderOpen}
        name={props.smartBuilderName}
        matchAll={props.smartBuilderMatchAll}
        rules={props.smartBuilderRules}
        mutedColor={colors.muted}
        styles={styles}
        onClose={props.onCloseSmartBuilder}
        onNameChange={props.onSmartBuilderNameChange}
        onMatchAllChange={props.onSmartBuilderMatchAllChange}
        onRulesChange={props.onSmartBuilderRulesChange}
        onSave={props.onSaveSmartPlaylist}
      />
      <BatchPlaylistModal
        visible={props.batchPlaylistModalOpen}
        selectedCount={props.selectedCount}
        playlists={props.playlists}
        styles={styles}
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
        onClose={props.onCloseBatchMetadataModal}
        onDraftChange={props.onBatchTagDraftChange}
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
        onClose={props.onCloseQueue}
        onToggleAdding={props.onToggleAddingQueueTracks}
        onClear={props.onClearQueue}
        onAddTrack={props.onAddTrackToQueue}
        onMoveTrack={props.onMoveQueueTrack}
        onDragStateChange={props.onQueueDragStateChange}
        onRemoveTrack={props.onRemoveQueueTrack}
        onSaveAsPlaylist={props.onSaveQueueAsPlaylist}
      />
      <TrackOptionsSheet
        track={props.trackOptionsTrack}
        playlistsReady={props.playlistsReady}
        styles={styles}
        onClose={props.onCloseTrackOptions}
        onRestore={props.onRestoreTrack}
        onAddToQueue={props.onAddOptionTrackToQueue}
        onPlayNext={props.onPlayOptionTrackNext}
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
        formatMetadataValue={compareMetadataValues}
        onClose={props.onCloseDetailsTrack}
      />
      <TrackPlaylistPickerModal
        track={props.playlistTrack}
        playlists={props.playlists}
        playlistsReady={props.playlistsReady}
        styles={styles}
        onClose={props.onClosePlaylistTrack}
        onCreateWithTrack={props.onCreatePlaylistWithTrack}
        onTogglePlaylistTrack={props.onTogglePlaylistTrack}
      />
      <MetadataEditorModal
        visible={props.isMetadataEditorOpen}
        fields={props.metadataEditorFields}
        colors={{ muted: colors.muted, accent: colors.accent }}
        styles={styles}
        onClose={props.onCloseMetadataEditor}
        onFieldsChange={props.onMetadataEditorFieldsChange}
        onSave={props.onSaveMetadataEditor}
      />
      <PlaylistEditorModal
        visible={props.isPlaylistEditorOpen}
        isEditingExisting={props.isEditingExistingPlaylist}
        playlistName={props.playlistName}
        formError={props.playlistFormError}
        colors={{ muted: colors.muted, accent: colors.accent }}
        styles={styles}
        onClose={props.onClosePlaylistEditor}
        onNameChange={props.onPlaylistNameChange}
        onSave={props.onSavePlaylistEditor}
      />
      <SleepTimerSheet
        visible={props.isSleepTimerOpen}
        selectedMinutes={props.sleepTimerMinutes}
        stopAfterCurrentTrack={props.stopAfterCurrentTrack}
        styles={styles}
        onClose={props.onCloseSleepTimer}
        onToggleStopAfterTrack={props.onToggleStopAfterTrack}
        onSelect={props.onSelectSleepTimer}
      />
      <EqualizerSheet
        light={props.isLightTheme}
        onChange={props.onEqualizerChange}
        onClose={props.onCloseEqualizer}
        settings={props.equalizerSettings}
        visible={props.isEqualizerOpen}
        customPresets={props.customEqPresets}
        audioRouteLabel={Platform.OS === 'web' ? undefined : props.audioRouteName}
        onSaveCustomPreset={props.onSaveCustomEqPreset}
        onRenameCustomPreset={props.onRenameCustomEqPreset}
        onDeleteCustomPreset={props.onDeleteCustomEqPreset}
      />
    </>
  );
}
