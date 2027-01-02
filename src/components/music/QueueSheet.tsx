import {
  Alert,
  Animated,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassSheetFrame } from '../common/GlassSurface';
import {
  InAppNotificationHost,
  type InAppNotificationColors,
} from '../common/InAppNotification';
import Pressable from '../common/TVFocusablePressable';
import type { Track } from '../../types/music';
import { getTrackArtworkUri } from '../../utils/music/musicUtils';
import { inferNotificationTone } from '../../utils/notificationTone';
import { Artwork, QueueDragHandle } from './PlaybackPrimitives';

type QueueSheetStyles = {
  artwork: ViewStyle;
  artworkOrb: ViewStyle;
  artworkNote: TextStyle;
  detailsBackdrop: ViewStyle;
  detailsSheet: ViewStyle;
  queueSheet: ViewStyle;
  detailsHeader: ViewStyle;
  detailsHeading: ViewStyle;
  eyebrow: TextStyle;
  detailsTitle: TextStyle;
  queueHint: TextStyle;
  queueHeaderActions: ViewStyle;
  queueAddButton: ViewStyle;
  queueAddButtonText: TextStyle;
  detailsClose: TextStyle;
  queueList: ViewStyle;
  playlistEmptyHint: TextStyle;
  queueRow: ViewStyle;
  queueRowDragging: ViewStyle;
  queueTrackCopy: ViewStyle;
  queueTrackTitle: TextStyle;
  activeTrackTitle: TextStyle;
  queueTrackArtist: TextStyle;
  queueActionButton: ViewStyle;
  removeButtonText: TextStyle;
  queueActions: ViewStyle;
  queueDragHandle: ViewStyle;
  queueDragGlyph: TextStyle;
};

export function QueueSheet({
  visible,
  tracks,
  playbackQueue,
  currentTrack,
  isAddingQueueTracks,
  draggingQueueTrackId,
  queueRowOffsets,
  styles,
  onClose,
  onToggleAdding,
  onClear,
  onAddTrack,
  onMoveTrack,
  onDragStateChange,
  onRemoveTrack,
  onJumpToTrack,
  onUndoQueueChange,
  canUndoQueueChange = false,
  onSmoothOrderQueue,
  onSaveAsPlaylist,
  isLightTheme = false,
  accentGlowColor,
  notificationColors,
  notice = '',
  onClearNotice,
  reduceMotion = false,
}: {
  visible: boolean;
  tracks: Track[];
  playbackQueue: Track[];
  currentTrack: Track | null;
  isAddingQueueTracks: boolean;
  draggingQueueTrackId: string | null;
  queueRowOffsets: Map<string, Animated.Value>;
  styles: QueueSheetStyles;
  onClose: () => void;
  onToggleAdding: () => void;
  onClear: () => void;
  onAddTrack: (track: Track) => void;
  onMoveTrack: (trackId: string, targetIndex: number) => void;
  onDragStateChange: (trackId: string | null) => void;
  onRemoveTrack: (track: Track, index: number) => void;
  onJumpToTrack?: (track: Track, index: number) => void;
  onUndoQueueChange?: () => void;
  canUndoQueueChange?: boolean;
  onSmoothOrderQueue?: () => void;
  onSaveAsPlaylist?: () => void;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  notificationColors?: InAppNotificationColors;
  notice?: string;
  onClearNotice?: () => void;
  reduceMotion?: boolean;
}) {
  const availableTracks = tracks.filter(
    (track) =>
      track.unavailable !== true &&
      !playbackQueue.some((item) => item.id === track.id),
  );

  const clearQueue = () => {
    onClear();
  };

  const requestClear = () => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm('Clear the playback queue?')) clearQueue();
      return;
    }
    Alert.alert(
      'Clear playback queue?',
      'This removes queue entries only. Your library and playlists will remain unchanged.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: clearQueue },
      ],
    );
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={{ flex: 1 }}>
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.detailsSheet, styles.queueSheet]}
      >
        <SafeAreaView style={{ flex: 1 }}>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>
                {isAddingQueueTracks ? 'YOUR LIBRARY' : 'PLAYBACK QUEUE'}
              </Text>
              <Text style={styles.detailsTitle}>
                {isAddingQueueTracks ? 'Add songs' : `Up next · ${playbackQueue.length}`}
              </Text>
              {!isAddingQueueTracks && (
                <Text style={styles.queueHint}>Drag ⠿ to rearrange</Text>
              )}
            </View>
            <View style={styles.queueHeaderActions}>
              {!isAddingQueueTracks && canUndoQueueChange && onUndoQueueChange && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Undo last queue change"
                  onPress={onUndoQueueChange}
                  style={styles.queueAddButton}
                >
                  <Text style={styles.queueAddButtonText}>UNDO</Text>
                </Pressable>
              )}
              {!isAddingQueueTracks && playbackQueue.length >= 3 && onSmoothOrderQueue && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Smoothly reorder queue by AI harmonic and energy flow"
                  onPress={onSmoothOrderQueue}
                  style={styles.queueAddButton}
                >
                  <Text style={styles.queueAddButtonText}>SMOOTH</Text>
                </Pressable>
              )}
              {!isAddingQueueTracks && playbackQueue.length > 0 && onSaveAsPlaylist && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save queue as playlist"
                  onPress={onSaveAsPlaylist}
                  style={styles.queueAddButton}
                >
                  <Text style={styles.queueAddButtonText}>SAVE</Text>
                </Pressable>
              )}
              {!isAddingQueueTracks && playbackQueue.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear playback queue"
                  onPress={requestClear}
                  style={styles.queueAddButton}
                >
                  <Text style={styles.queueAddButtonText}>CLEAR</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isAddingQueueTracks ? 'Back to queue' : 'Add songs to queue'}
                onPress={onToggleAdding}
                style={styles.queueAddButton}
              >
                <Text style={styles.queueAddButtonText}>
                  {isAddingQueueTracks ? 'QUEUE' : '＋ ADD'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close playback queue"
                onPress={onClose}
                hitSlop={10}
              >
                <Text style={styles.detailsClose}>×</Text>
              </Pressable>
            </View>
          </View>
          <ScrollView
            contentContainerStyle={styles.queueList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {isAddingQueueTracks ? (
              availableTracks.length === 0 ? (
                <Text style={styles.playlistEmptyHint}>
                  Every library song is already in the queue.
                </Text>
              ) : (
                availableTracks.map((track) => (
                  <View key={track.id} style={styles.queueRow}>
                    <Artwork
                      seed={track.id}
                      size={42}
                      uri={getTrackArtworkUri(track)}
                      styles={styles}
                    />
                    <View style={styles.queueTrackCopy}>
                      <Text numberOfLines={1} style={styles.queueTrackTitle}>
                        {track.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.queueTrackArtist}>
                        {track.artist}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${track.title} to queue`}
                      onPress={() => onAddTrack(track)}
                      style={styles.queueActionButton}
                    >
                      <Text style={styles.queueAddButtonText}>＋</Text>
                    </Pressable>
                  </View>
                ))
              )
            ) : playbackQueue.length === 0 ? (
              <Text style={styles.playlistEmptyHint}>
                The playback queue is empty.
              </Text>
            ) : (
              playbackQueue.map((track, index) => (
                <Animated.View
                  key={track.id}
                  style={[
                    styles.queueRow,
                    draggingQueueTrackId === track.id && styles.queueRowDragging,
                    Platform.OS === 'web' &&
                      queueRowOffsets.has(track.id) && {
                        transform: [
                          { translateY: queueRowOffsets.get(track.id) ?? 0 },
                        ],
                      },
                  ]}
                >
                  <Artwork
                    seed={track.id}
                    size={42}
                    uri={getTrackArtworkUri(track)}
                    styles={styles}
                  />
                  <QueueDragHandle
                    id={track.id}
                    index={index}
                    onDragStateChange={onDragStateChange}
                    onMove={onMoveTrack}
                    styles={styles}
                    title={track.title}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${track.title} from queue`}
                    disabled={track.unavailable === true || !onJumpToTrack}
                    onPress={() => onJumpToTrack?.(track, index)}
                    style={styles.queueTrackCopy}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.queueTrackTitle,
                        currentTrack?.id === track.id && styles.activeTrackTitle,
                      ]}
                    >
                      {currentTrack?.id === track.id ? '♫  ' : ''}{track.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.queueTrackArtist}>
                      {track.artist}
                    </Text>
                  </Pressable>
                  <View style={styles.queueActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${track.title} from queue`}
                      onPress={() => onRemoveTrack(track, index)}
                      style={styles.queueActionButton}
                    >
                      <Text style={styles.removeButtonText}>×</Text>
                    </Pressable>
                  </View>
                </Animated.View>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
      {notificationColors && onClearNotice && (
        <InAppNotificationHost
          colors={notificationColors}
          isLightTheme={isLightTheme}
          items={
            notice
              ? [
                  {
                    key: 'queue-notice',
                    message: notice,
                    tone: inferNotificationTone(notice),
                    onDismiss: onClearNotice,
                  },
                ]
              : []
          }
          reduceMotion={reduceMotion}
          topOffset={Platform.OS === 'ios' ? 54 : 16}
        />
      )}
      </View>
    </Modal>
  );
}
