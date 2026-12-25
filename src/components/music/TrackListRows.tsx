import React from 'react';
import { Text, View } from 'react-native';
import { type ThemeColors } from '../../constants/theme';
import { type MusicStyles } from '../../styles/music/musicStyles';
import {
  type LibraryGroup,
  type Playlist,
  type Track,
} from '../../types/music';
import { getTrackArtworkUri } from '../../utils/music/musicUtils';
import GlassSurface from '../common/GlassSurface';
import Pressable from '../common/TVFocusablePressable';
import { Artwork, QueueDragHandle } from './PlaybackPrimitives';

function formatPlayedAgo(playedAt: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - playedAt) / 1000));
  if (diffSec < 60) return 'JUST NOW';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}M AGO`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}H AGO`;
  const d = new Date(playedAt);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
}

interface TrackListRowProps {
  item: Track;
  index: number;
  playedAt?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isSelected: boolean;
  selectionMode: boolean;
  isLightTheme: boolean;
  accentColor: ThemeColors['accent'];
  styles: MusicStyles;
  onStartSelection: (trackId: string) => void;
  onToggleSelected: (trackId: string) => void;
  onPlay: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onOpenOptions: (track: Track) => void;
  canReorderInPlaylist?: boolean;
  onMoveInPlaylist?: (trackId: string, targetIndex: number) => void;
}

export function TrackListRow({
  item,
  index,
  playedAt,
  isCurrent,
  isPlaying,
  isSelected,
  selectionMode,
  isLightTheme,
  accentColor,
  styles,
  onStartSelection,
  onToggleSelected,
  onPlay,
  onToggleFavorite,
  onOpenOptions,
  canReorderInPlaylist = false,
  onMoveInPlaylist,
}: TrackListRowProps) {
  const unavailable = item.unavailable === true;
  const unavailableLabel =
    item.unavailableReason === 'permission'
      ? 'FOLDER ACCESS LOST'
      : item.unavailableReason === 'unsupported'
        ? 'UNSUPPORTED FORMAT'
        : unavailable
          ? 'FILE UNAVAILABLE'
          : playedAt !== undefined && playedAt > 0
            ? formatPlayedAgo(playedAt)
            : item.rememberPosition
              ? 'LONG-FORM'
              : 'LOCAL';

  return (
    <GlassSurface
      light={isLightTheme}
      contentStyle={[styles.trackRow, isSelected && { borderColor: accentColor, borderWidth: 1 }]}
      intensity={25}
      style={styles.trackCard}
    >
      <Pressable
        accessibilityRole={selectionMode ? 'checkbox' : 'button'}
        accessibilityLabel={
          selectionMode
            ? `${isSelected ? 'Deselect' : 'Select'} ${item.title}`
            : unavailable
              ? `${item.title} is unavailable: ${unavailableLabel}`
              : `Play ${item.title} by ${item.artist}`
        }
        accessibilityState={selectionMode ? { checked: isSelected } : { disabled: unavailable }}
        disabled={!selectionMode && unavailable}
        onLongPress={() => {
          if (!selectionMode) {
            onStartSelection(item.id);
          }
        }}
        onPress={() => {
          if (selectionMode) {
            onToggleSelected(item.id);
            return;
          }
          if (!unavailable) onPlay(item);
        }}
        style={styles.trackMain}
      >
        {selectionMode ? (
          <View
            style={[
              styles.playlistCheckbox,
              isSelected && styles.playlistCheckboxSelected,
              { marginRight: 6 },
            ]}
          >
            {isSelected && <Text style={styles.playlistCheckboxMark}>✓</Text>}
          </View>
        ) : (
          <Text style={styles.trackNumber}>
            {isCurrent && isPlaying ? '♫' : String(index + 1).padStart(2, '0')}
          </Text>
        )}
        {canReorderInPlaylist && onMoveInPlaylist && !selectionMode && (
          <QueueDragHandle
            id={item.id}
            index={index}
            title={item.title}
            onMove={onMoveInPlaylist}
            onDragStateChange={() => undefined}
            styles={styles}
          />
        )}
        <Artwork seed={item.id} size={48} uri={getTrackArtworkUri(item)} styles={styles} />
        <View style={styles.trackInfo}>
          <Text numberOfLines={1} style={[styles.trackTitle, isCurrent && styles.activeTrackTitle]}>
            {item.title}
          </Text>
          <Text numberOfLines={1} style={styles.trackArtist}>
            {item.artist}
          </Text>
        </View>
        <Text style={styles.trackTag}>{unavailableLabel}</Text>
      </Pressable>
      {!unavailable && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            item.favorite
              ? `Remove ${item.title} from favorites`
              : `Add ${item.title} to favorites`
          }
          accessibilityState={{ selected: item.favorite === true }}
          onPress={() => onToggleFavorite(item)}
          hitSlop={8}
          style={styles.trackFavoriteButton}
        >
          <Text
            style={[
              styles.trackFavoriteGlyph,
              item.favorite && { color: accentColor },
            ]}
          >
            {item.favorite ? '♥' : '♡'}
          </Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${item.title}`}
        onPress={() => onOpenOptions(item)}
        hitSlop={8}
        style={styles.trackOptionsButton}
      >
        <View style={styles.trackOptionsIcon}>
          {[0, 1, 2].map((dot) => (
            <View key={dot} style={styles.trackOptionsDot} />
          ))}
        </View>
      </Pressable>
    </GlassSurface>
  );
}

interface GroupListRowProps {
  group: LibraryGroup;
  isLightTheme: boolean;
  styles: MusicStyles;
  onSelect: (group: LibraryGroup) => void;
  onPlayGroup?: (group: LibraryGroup) => void;
  onShuffleGroup?: (group: LibraryGroup) => void;
  onAddToQueue: (group: LibraryGroup) => void;
}

export function GroupListRow({
  group,
  isLightTheme,
  styles,
  onSelect,
  onPlayGroup,
  onShuffleGroup,
  onAddToQueue,
}: GroupListRowProps) {
  return (
    <GlassSurface
      light={isLightTheme}
      contentStyle={styles.trackRow}
      intensity={25}
      style={styles.trackCard}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${group.title}, ${group.count} songs`}
        onPress={() => onSelect(group)}
        style={styles.trackMain}
      >
        <Artwork seed={group.id} size={48} uri={group.artworkUri} styles={styles} />
        <View style={styles.trackInfo}>
          <Text numberOfLines={1} style={styles.trackTitle}>{group.title}</Text>
          <Text numberOfLines={1} style={styles.trackArtist}>
            {group.subtitle || `${group.count} ${group.count === 1 ? 'song' : 'songs'}`}
          </Text>
        </View>
        <Text style={styles.groupArrow}>›</Text>
      </Pressable>
      {onPlayGroup && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${group.title}`}
          onPress={() => onPlayGroup(group)}
          hitSlop={8}
          style={styles.groupQuickButton}
        >
          <Text style={styles.groupQuickGlyph}>▶</Text>
        </Pressable>
      )}
      {onShuffleGroup && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Shuffle ${group.title}`}
          onPress={() => onShuffleGroup(group)}
          hitSlop={8}
          style={styles.groupQuickButton}
        >
          <Text style={styles.groupQuickGlyph}>⤨</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${group.title} songs to playback queue`}
        onPress={() => onAddToQueue(group)}
        hitSlop={8}
        style={styles.groupQueueButton}
      >
        <Text style={styles.queueAddGlyph}>＋</Text>
      </Pressable>
      <Text style={styles.groupCount}>{group.count}</Text>
    </GlassSurface>
  );
}

interface PlaylistListRowProps {
  playlist: Playlist;
  tracksById: Map<string, Track>;
  isLightTheme: boolean;
  styles: MusicStyles;
  onSelect: (playlist: Playlist) => void;
  onPlayPlaylist?: (playlist: Playlist) => void;
  onShufflePlaylist?: (playlist: Playlist) => void;
  onDuplicatePlaylist?: (playlist: Playlist) => void;
  onExportM3u8: (playlist: Playlist) => void;
  onRename: (playlist: Playlist) => void;
  onDelete: (playlist: Playlist) => void;
}

export function PlaylistListRow({
  playlist,
  tracksById,
  isLightTheme,
  styles,
  onSelect,
  onPlayPlaylist,
  onShufflePlaylist,
  onDuplicatePlaylist,
  onExportM3u8,
  onRename,
  onDelete,
}: PlaylistListRowProps) {
  const playlistTracks = playlist.trackIds
    .map((id) => tracksById.get(id))
    .filter((track): track is Track => track !== undefined);
  const artworkTrack = playlistTracks.find((item) => getTrackArtworkUri(item));
  const artworkUri = artworkTrack ? getTrackArtworkUri(artworkTrack) : undefined;

  return (
    <GlassSurface light={isLightTheme} contentStyle={styles.trackRow} intensity={25} style={styles.trackCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open playlist ${playlist.name}, ${playlistTracks.length} songs`}
        onPress={() => onSelect(playlist)}
        style={styles.trackMain}
      >
        <Artwork
          seed={playlist.id}
          size={48}
          uri={artworkUri}
          styles={styles}
        />
        <View style={styles.trackInfo}>
          <Text numberOfLines={1} style={styles.trackTitle}>{playlist.name}</Text>
          <Text numberOfLines={1} style={styles.trackArtist}>
            {playlist.generatedByAi ? 'AI-generated · ' : ''}
            {playlistTracks.length} {playlistTracks.length === 1 ? 'song' : 'songs'}
          </Text>
        </View>
        <Text style={styles.groupArrow}>›</Text>
      </Pressable>
      {onPlayPlaylist && playlistTracks.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play playlist ${playlist.name}`}
          onPress={() => onPlayPlaylist(playlist)}
          hitSlop={8}
          style={styles.groupQuickButton}
        >
          <Text style={styles.groupQuickGlyph}>▶</Text>
        </Pressable>
      )}
      {onShufflePlaylist && playlistTracks.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Shuffle playlist ${playlist.name}`}
          onPress={() => onShufflePlaylist(playlist)}
          hitSlop={8}
          style={styles.groupQuickButton}
        >
          <Text style={styles.groupQuickGlyph}>⤨</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Export playlist ${playlist.name} as M3U8`}
        onPress={() => onExportM3u8(playlist)}
        hitSlop={8}
        style={styles.playlistManageButton}
      >
        <Text style={styles.playlistManageText}>↓</Text>
      </Pressable>
      {onDuplicatePlaylist && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Duplicate playlist ${playlist.name}`}
          onPress={() => onDuplicatePlaylist(playlist)}
          hitSlop={8}
          style={styles.playlistManageButton}
        >
          <Text style={styles.playlistManageText}>⧉</Text>
        </Pressable>
      )}
      {!playlist.generatedByAi && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rename playlist ${playlist.name}`}
            onPress={() => onRename(playlist)}
            hitSlop={8}
            style={styles.playlistManageButton}
          >
            <Text style={styles.playlistManageText}>✎</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete playlist ${playlist.name}`}
            onPress={() => onDelete(playlist)}
            hitSlop={8}
            style={styles.removeButton}
          >
            <Text style={styles.removeButtonText}>×</Text>
          </Pressable>
        </>
      )}
    </GlassSurface>
  );
}
