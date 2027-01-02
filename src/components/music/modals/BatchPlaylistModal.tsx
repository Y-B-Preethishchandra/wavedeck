import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type Playlist } from '../../../types/music';
import { GlassSheetFrame } from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';

interface BatchPlaylistModalProps {
  visible: boolean;
  selectedCount: number;
  playlists: Playlist[];
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onCreateNewFromSelection: () => void;
  onAddToPlaylist: (playlist: Playlist) => void;
}

export function BatchPlaylistModal({
  visible,
  selectedCount,
  playlists,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onCreateNewFromSelection,
  onAddToPlaylist,
}: BatchPlaylistModalProps) {
  const userPlaylists = playlists.filter((playlist) => !playlist.generatedByAi);

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={styles.detailsSheet}
        visible={visible}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>BATCH ADD TO PLAYLIST</Text>
              <Text style={styles.detailsTitle}>{selectedCount} songs selected</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close batch playlist picker"
              onPress={onClose}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.detailsList}>
            {userPlaylists.length === 0 ? (
              <View style={{ paddingVertical: 14, gap: 12 }}>
                <Text style={styles.emptyCaption}>
                  No playlists yet. Create a playlist to save these {selectedCount} selected songs.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Create new playlist from selected songs"
                  onPress={onCreateNewFromSelection}
                  style={[styles.playlistSaveButton, { alignSelf: 'flex-start' }]}
                >
                  <Text style={styles.playlistSaveText}>＋ CREATE NEW PLAYLIST</Text>
                </Pressable>
              </View>
            ) : (
              userPlaylists.map((playlist) => (
                <Pressable
                  accessibilityRole="button"
                  key={playlist.id}
                  onPress={() => onAddToPlaylist(playlist)}
                  style={styles.playlistChoice}
                >
                  <View style={styles.playlistChoiceCopy}>
                    <Text numberOfLines={1} style={styles.playlistChoiceName}>
                      {playlist.name}
                    </Text>
                    <Text style={styles.playlistChoiceCount}>
                      {playlist.trackIds.length} songs
                    </Text>
                  </View>
                  <Text style={styles.groupArrow}>＋</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
