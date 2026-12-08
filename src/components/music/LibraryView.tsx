import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { type ThemeColors } from '../../constants/theme';
import { type MusicStyles } from '../../styles/music/musicStyles';
import {
  type BrowseMode,
  type LibraryGroup,
  type LibraryListItem,
  type Playlist,
  type SmartPlaylist,
  type SortMode,
  type Track,
} from '../../types/music';
import { evaluateSmartPlaylist } from '../../utils/music/smartPlaylists';
import Pressable from '../common/TVFocusablePressable';
import { LibraryHeader } from './LibraryHeader';
import {
  GroupListRow,
  PlaylistListRow,
  TrackListRow,
} from './TrackListRows';

export type AdvancedFilterMode =
  | 'all'
  | 'lyrics'
  | 'favorites'
  | 'unplayed'
  | 'ai'
  | 'unavailable';

interface LibraryViewProps {
  libraryItems: LibraryListItem[];
  tracks: Track[];
  visibleTracks: Track[];
  tracksById: Map<string, Track>;
  playlists: Playlist[];
  allSmartPlaylists: SmartPlaylist[];
  sortedTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  browseMode: BrowseMode;
  selectedGroup: LibraryGroup | null;
  selectedPlaylist: Playlist | null;
  selectedSmartPlaylist: SmartPlaylist | null;
  activeModeLabel: string;
  listingPlaylists: boolean;
  listingGroups: boolean;
  currentCount: number;
  fixedHistoryView: boolean;
  sortOptionsForView: { id: SortMode; label: string }[];
  sortMode: SortMode;
  sortDirection: 'ascending' | 'descending';
  search: string;
  advancedFilter: AdvancedFilterMode;
  playlistsReady: boolean;
  isLoading: boolean;
  isBrowseMenuOpen: boolean;
  bottomPadding: number;
  notice: string;
  colors: Pick<ThemeColors, 'muted' | 'accent'>;
  isLightTheme: boolean;
  styles: MusicStyles;
  selectionMode: boolean;
  selectedTrackIds: Set<string>;
  onSelectAllVisible: () => void;
  onBatchEnqueue: () => void;
  onBatchFavorite: () => void;
  onOpenBatchPlaylistModal: () => void;
  onOpenBatchMetadataModal: () => void;
  onBatchRemove: () => void;
  onToggleSelectionMode: () => void;
  onOpenSmartPlaylistBuilder: () => void;
  onSelectSmartPlaylist: (id: string) => void;
  onDeleteSmartPlaylist: (id: string) => void;
  onBackFromSelection: () => void;
  onOpenPlaylistEditor: (playlist?: Playlist) => void;
  onShuffle: () => void;
  onSortModeChange: (mode: SortMode) => void;
  onSortDirectionChange: () => void;
  onSearchChange: (text: string) => void;
  onAdvancedFilterChange: (filter: AdvancedFilterMode) => void;
  onClearNotice: () => void;
  onStartSelection: (trackId: string) => void;
  onToggleTrackSelected: (trackId: string) => void;
  onPlayTrack: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onOpenTrackOptions: (track: Track) => void;
  onSelectGroup: (group: LibraryGroup) => void;
  onAddGroupToQueue: (group: LibraryGroup) => void;
  onSelectPlaylist: (playlist: Playlist) => void;
  onExportM3u8: (playlist: Playlist) => void;
  onDeletePlaylist: (playlist: Playlist) => void;
}

export function LibraryView({
  libraryItems,
  tracks,
  visibleTracks,
  tracksById,
  playlists,
  allSmartPlaylists,
  sortedTracks,
  currentTrack,
  isPlaying,
  browseMode,
  selectedGroup,
  selectedPlaylist,
  selectedSmartPlaylist,
  activeModeLabel,
  listingPlaylists,
  listingGroups,
  currentCount,
  fixedHistoryView,
  sortOptionsForView,
  sortMode,
  sortDirection,
  search,
  advancedFilter,
  playlistsReady,
  isLoading,
  bottomPadding,
  notice,
  colors,
  isLightTheme,
  styles,
  selectionMode,
  selectedTrackIds,
  onSelectAllVisible,
  onBatchEnqueue,
  onBatchFavorite,
  onOpenBatchPlaylistModal,
  onOpenBatchMetadataModal,
  onBatchRemove,
  onToggleSelectionMode,
  onOpenSmartPlaylistBuilder,
  onSelectSmartPlaylist,
  onDeleteSmartPlaylist,
  onBackFromSelection,
  onOpenPlaylistEditor,
  onShuffle,
  onSortModeChange,
  onSortDirectionChange,
  onSearchChange,
  onAdvancedFilterChange,
  onClearNotice,
  onStartSelection,
  onToggleTrackSelected,
  onPlayTrack,
  onToggleFavorite,
  onOpenTrackOptions,
  onSelectGroup,
  onAddGroupToQueue,
  onSelectPlaylist,
  onExportM3u8,
  onDeletePlaylist,
}: LibraryViewProps) {
  const listHeader = (
    <View>
      <LibraryHeader
        browseMode={browseMode}
        selectedGroupTitle={selectedGroup?.title}
        selectedPlaylistName={selectedPlaylist?.name ?? selectedSmartPlaylist?.name}
        activeModeLabel={activeModeLabel}
        listingPlaylists={listingPlaylists}
        listingGroups={listingGroups}
        tracksExist={tracks.length > 0}
        playlistsExist={playlists.length > 0 || allSmartPlaylists.length > 0}
        currentCount={currentCount}
        fixedHistoryView={fixedHistoryView}
        sortOptions={sortOptionsForView}
        sortMode={sortMode}
        sortDirection={sortDirection}
        search={search}
        advancedFilter={advancedFilter}
        playlistsReady={playlistsReady}
        sortedTracksEmpty={sortedTracks.length === 0}
        notice={notice}
        colors={colors}
        isLight={isLightTheme}
        styles={styles}
        selectionMode={selectionMode}
        selectedCount={selectedTrackIds.size}
        onToggleSelectionMode={onToggleSelectionMode}
        onOpenSmartPlaylistBuilder={onOpenSmartPlaylistBuilder}
        onBack={onBackFromSelection}
        onOpenPlaylistEditor={() => onOpenPlaylistEditor()}
        onShuffle={onShuffle}
        onSortModeChange={onSortModeChange}
        onSortDirectionChange={onSortDirectionChange}
        onSearchChange={onSearchChange}
        onAdvancedFilterChange={onAdvancedFilterChange}
        onClearNotice={onClearNotice}
      />
      {listingPlaylists && (
        <View style={styles.smartPlaylistSection}>
          <Text style={[styles.eyebrow, { marginBottom: 8 }]}>SMART PLAYLISTS</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChips}
          >
            {allSmartPlaylists.map((sp) => {
              const count = evaluateSmartPlaylist(sp, visibleTracks).length;
              return (
                <View key={sp.id} style={styles.smartChipWrap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open smart playlist ${sp.name}, ${count} songs`}
                    onPress={() => onSelectSmartPlaylist(sp.id)}
                    style={[styles.filterChip, styles.smartChip]}
                  >
                    <Text style={styles.filterChipText}>
                      ⚡ {sp.name} ({count})
                    </Text>
                  </Pressable>
                  {!sp.builtIn && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete smart playlist ${sp.name}`}
                      onPress={() => onDeleteSmartPlaylist(sp.id)}
                      style={[styles.filterChip, styles.smartChipDelete]}
                    >
                      <Text style={styles.filterChipText}>×</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );

  return (
    <>
      {selectionMode && (
        <View style={styles.batchActionBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select all visible songs"
            onPress={onSelectAllVisible}
            style={styles.batchButton}
          >
            <Text style={styles.batchButtonText}>All</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Queue selected songs"
            onPress={onBatchEnqueue}
            style={styles.batchButton}
          >
            <Text style={styles.batchButtonText}>+ Queue</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Favorite selected songs"
            onPress={onBatchFavorite}
            style={styles.batchButton}
          >
            <Text style={styles.batchButtonText}>♥ Fav</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add selected songs to playlist"
            onPress={onOpenBatchPlaylistModal}
            style={styles.batchButton}
          >
            <Text style={styles.batchButtonText}>+ Playlist</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Batch edit tags on selected songs"
            onPress={onOpenBatchMetadataModal}
            style={styles.batchButton}
          >
            <Text style={styles.batchButtonText}>✎ Tag</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove selected songs"
            onPress={onBatchRemove}
            style={[styles.batchButton, { borderColor: '#E86A6A' }]}
          >
            <Text style={[styles.batchButtonText, { color: '#E86A6A' }]}>✕</Text>
          </Pressable>
        </View>
      )}
      <FlatList
        data={libraryItems}
        keyExtractor={(item) =>
          item.kind === 'group'
            ? item.group.id
            : item.kind === 'playlist'
              ? item.playlist.id
              : item.track.id
        }
        renderItem={({ item, index }) =>
          item.kind === 'group' ? (
            <GroupListRow
              group={item.group}
              isLightTheme={isLightTheme}
              styles={styles}
              onSelect={onSelectGroup}
              onAddToQueue={onAddGroupToQueue}
            />
          ) : item.kind === 'playlist' ? (
            <PlaylistListRow
              playlist={item.playlist}
              tracksById={tracksById}
              isLightTheme={isLightTheme}
              styles={styles}
              onSelect={onSelectPlaylist}
              onExportM3u8={onExportM3u8}
              onRename={onOpenPlaylistEditor}
              onDelete={onDeletePlaylist}
            />
          ) : (
            <TrackListRow
              item={item.track}
              index={index}
              isCurrent={currentTrack?.id === item.track.id}
              isPlaying={isPlaying}
              isSelected={selectionMode && selectedTrackIds.has(item.track.id)}
              selectionMode={selectionMode}
              isLightTheme={isLightTheme}
              accentColor={colors.accent}
              styles={styles}
              onStartSelection={onStartSelection}
              onToggleSelected={onToggleTrackSelected}
              onPlay={onPlayTrack}
              onToggleFavorite={onToggleFavorite}
              onOpenOptions={onOpenTrackOptions}
            />
          )
        }
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.emptyCaption}>Opening your library…</Text>
            </View>
          ) : listingPlaylists && playlists.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyArtwork}>
                <Text style={styles.emptyNote}>♫</Text>
              </View>
              <Text style={styles.emptyTitle}>Make it yours.</Text>
              <Text style={styles.emptyCaption}>
                Create a playlist, then add songs from your library.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !playlistsReady }}
                disabled={!playlistsReady}
                onPress={() => onOpenPlaylistEditor()}
                style={styles.emptyCreateButton}
              >
                <Text style={styles.newPlaylistButtonText}>＋ CREATE PLAYLIST</Text>
              </Pressable>
            </View>
          ) : tracks.length === 0 && !selectedPlaylist && !listingPlaylists ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyArtwork}>
                <Text style={styles.emptyNote}>♫</Text>
              </View>
              <Text style={styles.emptyTitle}>A little quiet in here.</Text>
              <Text style={styles.emptyCaption}>
                Add songs from your device and they’ll be ready whenever you are.
              </Text>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {selectedPlaylist
                  ? 'This playlist is empty'
                  : listingGroups
                    ? `No ${activeModeLabel.toLowerCase()} found`
                    : 'No matches'}
              </Text>
              <Text style={styles.emptyCaption}>
                {selectedPlaylist
                  ? 'Use the plus button beside a song to add it to this playlist.'
                  : listingGroups
                    ? 'Try another search or choose a different category.'
                    : 'Try a different search or category.'}
              </Text>
            </View>
          )
        }
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: bottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
    </>
  );
}
