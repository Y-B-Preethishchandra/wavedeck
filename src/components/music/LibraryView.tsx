import React, { useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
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
import GlassSurface from '../common/GlassSurface';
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
  | 'spoken'
  | 'instrumental'
  | 'unavailable';

interface LibraryViewProps {
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  libraryItems: LibraryListItem[];
  alphaIndexEntries?: { letter: string; itemIndex: number }[];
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
  onOpenSmartPlaylistBuilder: (existing?: SmartPlaylist) => void;
  onSelectSmartPlaylist: (id: string) => void;
  onDuplicateSmartPlaylist?: (playlist: SmartPlaylist) => void;
  onExportSmartPlaylistM3u8?: (playlist: SmartPlaylist) => void;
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
  onPlayGroup?: (group: LibraryGroup) => void;
  onShuffleGroup?: (group: LibraryGroup) => void;
  onAddGroupToQueue: (group: LibraryGroup) => void;
  onSelectPlaylist: (playlist: Playlist) => void;
  onPlayPlaylist?: (playlist: Playlist) => void;
  onShufflePlaylist?: (playlist: Playlist) => void;
  onDuplicatePlaylist?: (playlist: Playlist) => void;
  onMovePlaylistTrack?: (playlistId: string, trackId: string, targetIndex: number) => void;
  onExportM3u8: (playlist: Playlist) => void;
  onDeletePlaylist: (playlist: Playlist) => void;
  recentViewMode?: 'unique' | 'sessions';
  onRecentViewModeChange?: (mode: 'unique' | 'sessions') => void;
  canUndoQueueChange?: boolean;
  undoQueueLabel?: string;
  onUndoQueueChange?: () => void;
  onDismissQueueUndo?: () => void;
  onOpenDrivingMode?: () => void;
}

export function LibraryView({
  ambientBlurTarget,
  libraryItems,
  alphaIndexEntries = [],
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
  onDuplicateSmartPlaylist,
  onExportSmartPlaylistM3u8,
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
  onPlayGroup,
  onShuffleGroup,
  onAddGroupToQueue,
  onSelectPlaylist,
  onPlayPlaylist,
  onShufflePlaylist,
  onDuplicatePlaylist,
  onMovePlaylistTrack,
  onExportM3u8,
  onDeletePlaylist,
  recentViewMode = 'unique',
  onRecentViewModeChange,
  canUndoQueueChange = false,
  undoQueueLabel,
  onUndoQueueChange,
  onDismissQueueUndo,
  onOpenDrivingMode,
}: LibraryViewProps) {
  const flatListRef = useRef<FlatList<LibraryListItem> | null>(null);
  const alphaRailRef = useRef<ComponentRef<typeof View> | null>(null);
  const alphaRailBoundsRef = useRef({ pageY: 0, height: 0 });
  const lastScrubbedIndexRef = useRef<number | null>(null);
  const [activeAlphaLetter, setActiveAlphaLetter] = useState<string | null>(null);
  const [isScrubbingAlpha, setIsScrubbingAlpha] = useState(false);

  const handleAlphaTouch = (pageY: number, locationY: number) => {
    if (alphaIndexEntries.length === 0) return;
    const { pageY: railTop, height } = alphaRailBoundsRef.current;
    const relY = height > 0 && railTop > 0 ? pageY - railTop : locationY;
    const effectiveHeight = height > 0 ? height : alphaIndexEntries.length * 16;
    const ratio = Math.max(0, Math.min(0.999, relY / Math.max(1, effectiveHeight)));
    const entryIndex = Math.min(
      alphaIndexEntries.length - 1,
      Math.floor(ratio * alphaIndexEntries.length),
    );
    const entry = alphaIndexEntries[entryIndex];
    if (!entry) return;
    setActiveAlphaLetter(entry.letter);
    if (lastScrubbedIndexRef.current !== entry.itemIndex) {
      lastScrubbedIndexRef.current = entry.itemIndex;
      flatListRef.current?.scrollToIndex({
        index: entry.itemIndex,
        animated: false,
        viewPosition: 0,
      });
    }
  };
  const canReorderInPlaylist = Boolean(
    selectedPlaylist &&
      !selectedPlaylist.generatedByAi &&
      sortMode === 'playlistOrder' &&
      sortDirection === 'ascending' &&
      search.trim() === '' &&
      advancedFilter === 'all' &&
      onMovePlaylistTrack,
  );
  const showAlphaRail = !Platform.isTV && alphaIndexEntries.length >= 3;
  const listHeader = (
    <View>
      <LibraryHeader
        ambientBlurTarget={ambientBlurTarget}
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
        onOpenSmartPlaylistBuilder={() => onOpenSmartPlaylistBuilder()}
        onOpenDrivingMode={onOpenDrivingMode}
        onBack={onBackFromSelection}
        onOpenPlaylistEditor={() => onOpenPlaylistEditor()}
        onShuffle={onShuffle}
        onSortModeChange={onSortModeChange}
        onSortDirectionChange={onSortDirectionChange}
        onSearchChange={onSearchChange}
        onAdvancedFilterChange={onAdvancedFilterChange}
        onClearNotice={onClearNotice}
      />
      {browseMode === 'recent' && onRecentViewModeChange && (
        <View style={[styles.filterChips, { marginBottom: 4 }]}>
          {([
            ['unique', 'Unique tracks'],
            ['sessions', 'Play history log'],
          ] as const).map(([mode, label]) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: recentViewMode === mode }}
              onPress={() => onRecentViewModeChange(mode)}
              style={[styles.filterChip, recentViewMode === mode && styles.filterChipSelected]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  recentViewMode === mode && styles.filterChipTextSelected,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {canUndoQueueChange && onUndoQueueChange && (
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          intensity={32}
          style={[
            styles.noticeGlass,
            { marginBottom: 10, borderColor: colors.accent },
          ]}
          contentStyle={[styles.noticeContent, { gap: 10 }]}
        >
          <Text style={[styles.noticeText, { fontWeight: '700' }]}>
            {undoQueueLabel === 'clear'
              ? 'Queue cleared.'
              : undoQueueLabel === 'shuffle'
                ? 'Queue shuffled.'
                : 'Queue updated.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undo last queue change"
            onPress={onUndoQueueChange}
            style={[styles.shuffleButton, { minHeight: 28, paddingHorizontal: 10 }]}
          >
            <Text style={styles.shuffleButtonText}>UNDO</Text>
          </Pressable>
          {onDismissQueueUndo && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss queue undo"
              onPress={onDismissQueueUndo}
            >
              <Text style={styles.noticeClose}>×</Text>
            </Pressable>
          )}
        </GlassSurface>
      )}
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
                  {onExportSmartPlaylistM3u8 && count > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Export smart playlist ${sp.name} as M3U8`}
                      onPress={() => onExportSmartPlaylistM3u8(sp)}
                      style={[
                        styles.filterChip,
                        sp.builtIn && !onDuplicateSmartPlaylist
                          ? styles.smartChipDelete
                          : styles.smartChipMiddle,
                      ]}
                    >
                      <Text style={styles.filterChipText}>↓</Text>
                    </Pressable>
                  )}
                  {sp.builtIn && onDuplicateSmartPlaylist && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Duplicate smart playlist ${sp.name} to customize`}
                      onPress={() => onDuplicateSmartPlaylist(sp)}
                      style={[styles.filterChip, styles.smartChipDelete]}
                    >
                      <Text style={styles.filterChipText}>⧉</Text>
                    </Pressable>
                  )}
                  {!sp.builtIn && (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit smart playlist ${sp.name}`}
                        onPress={() => onOpenSmartPlaylistBuilder(sp)}
                        style={[styles.filterChip, styles.smartChipMiddle]}
                      >
                        <Text style={styles.filterChipText}>✎</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete smart playlist ${sp.name}`}
                        onPress={() => onDeleteSmartPlaylist(sp.id)}
                        style={[styles.filterChip, styles.smartChipDelete]}
                      >
                        <Text style={styles.filterChipText}>×</Text>
                      </Pressable>
                    </>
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
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          intensity={36}
          style={{ borderRadius: 16, marginBottom: 8 }}
          contentStyle={styles.batchActionBar}
        >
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
        </GlassSurface>
      )}
      <FlatList
        ref={flatListRef}
        data={libraryItems}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android' && !Platform.isTV}
        onScrollToIndexFailed={(info) => {
          flatListRef.current?.scrollToOffset({
            offset: Math.max(0, info.averageItemLength * info.index),
            animated: false,
          });
        }}
        keyExtractor={(item) =>
          item.kind === 'discHeader'
            ? item.id
            : item.kind === 'group'
              ? item.group.id
              : item.kind === 'playlist'
                ? item.playlist.id
                : (item.historyKey ?? item.track.id)
        }
        renderItem={({ item, index }) =>
          item.kind === 'discHeader' ? (
            <View style={styles.discHeader}>
              <Text style={styles.discHeaderText}>DISC {item.discNumber}</Text>
            </View>
          ) : item.kind === 'group' ? (
            <GroupListRow
              group={item.group}
              isLightTheme={isLightTheme}
              styles={styles}
              onSelect={onSelectGroup}
              onPlayGroup={onPlayGroup}
              onShuffleGroup={onShuffleGroup}
              onAddToQueue={onAddGroupToQueue}
            />
          ) : item.kind === 'playlist' ? (
            <PlaylistListRow
              playlist={item.playlist}
              tracksById={tracksById}
              isLightTheme={isLightTheme}
              styles={styles}
              onSelect={onSelectPlaylist}
              onPlayPlaylist={onPlayPlaylist}
              onShufflePlaylist={onShufflePlaylist}
              onDuplicatePlaylist={onDuplicatePlaylist}
              onExportM3u8={onExportM3u8}
              onRename={onOpenPlaylistEditor}
              onDelete={onDeletePlaylist}
            />
          ) : (
            <TrackListRow
              item={item.track}
              index={item.displayIndex ?? index}
              playedAt={item.playedAt}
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
              canReorderInPlaylist={canReorderInPlaylist}
              onMoveInPlaylist={
                selectedPlaylist && onMovePlaylistTrack
                  ? (trackId, targetIndex) =>
                      onMovePlaylistTrack(selectedPlaylist.id, trackId, targetIndex)
                  : undefined
              }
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
          showAlphaRail && { paddingRight: 30 },
          { paddingBottom: bottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
      {showAlphaRail && (
        <>
          {isScrubbingAlpha && activeAlphaLetter && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: 34,
                top: '45%',
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 20,
              }}
            >
              <Text style={{ color: '#0B0C0E', fontSize: 18, fontWeight: '900' }}>
                {activeAlphaLetter}
              </Text>
            </View>
          )}
          <View
            ref={alphaRailRef}
            onLayout={(event) => {
              alphaRailBoundsRef.current.height = event.nativeEvent.layout.height;
              alphaRailRef.current?.measureInWindow?.((_x: number, y: number, _w: number, h: number) => {
                if (h > 0) alphaRailBoundsRef.current = { pageY: y, height: h };
              });
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={(event) => {
              setIsScrubbingAlpha(true);
              alphaRailRef.current?.measureInWindow?.((_x: number, y: number, _w: number, h: number) => {
                if (h > 0) alphaRailBoundsRef.current = { pageY: y, height: h };
              });
              handleAlphaTouch(event.nativeEvent.pageY, event.nativeEvent.locationY);
            }}
            onResponderMove={(event) => {
              handleAlphaTouch(event.nativeEvent.pageY, event.nativeEvent.locationY);
            }}
            onResponderRelease={() => {
              setIsScrubbingAlpha(false);
              lastScrubbedIndexRef.current = null;
            }}
            onResponderTerminate={() => {
              setIsScrubbingAlpha(false);
              lastScrubbedIndexRef.current = null;
            }}
            accessibilityLabel="Alphabetical quick jump index"
            style={styles.alphaRail}
          >
            {alphaIndexEntries.map((entry) => (
              <View key={entry.letter} style={styles.alphaRailItem}>
                <Text
                  style={[
                    styles.alphaRailText,
                    activeAlphaLetter === entry.letter && styles.alphaRailTextActive,
                  ]}
                >
                  {entry.letter}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </>
  );
}
