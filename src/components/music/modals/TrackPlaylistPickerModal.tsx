import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type Playlist, type Track } from '../../../types/music';
import { GlassSheetFrame } from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';

interface TrackPlaylistPickerModalProps {
  track: Track | null;
  playlists: Playlist[];
  playlistsReady: boolean;
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onCreateWithTrack: (trackId: string) => void;
  onTogglePlaylistTrack: (playlist: Playlist, track: Track, updatedAt: number) => void;
}

export function TrackPlaylistPickerModal({
  track,
  playlists,
  playlistsReady,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onCreateWithTrack,
  onTogglePlaylistTrack,
}: TrackPlaylistPickerModalProps) {
  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={track !== null}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={styles.detailsSheet}
        visible={track !== null}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>PLAYLISTS</Text>
              <Text numberOfLines={1} style={styles.detailsTitle}>
                {track?.title}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close playlist manager"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !playlistsReady }}
            disabled={!playlistsReady}
            onPress={() => track && onCreateWithTrack(track.id)}
            style={styles.createPlaylistRow}
          >
            <Text style={styles.playlistAddText}>＋</Text>
            <Text style={styles.createPlaylistText}>Create playlist with this song</Text>
          </Pressable>
          <ScrollView
            contentContainerStyle={styles.detailsList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {playlists.every((playlist) => playlist.generatedByAi) ? (
              <Text style={styles.playlistEmptyHint}>
                Create a playlist to keep songs together. AI-generated playlists update
                automatically.
              </Text>
            ) : (
              playlists
                .filter((playlist) => !playlist.generatedByAi)
                .map((playlist) => {
                  const containsTrack = playlist.trackIds.includes(track?.id ?? '');
                  return (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: containsTrack }}
                      key={playlist.id}
                      onPress={() => {
                        if (track) {
                          onTogglePlaylistTrack(playlist, track, Date.now());
                        }
                      }}
                      style={styles.playlistChoice}
                    >
                      <View style={styles.playlistChoiceCopy}>
                        <Text numberOfLines={1} style={styles.playlistChoiceName}>
                          {playlist.name}
                        </Text>
                        <Text style={styles.playlistChoiceCount}>
                          {playlist.trackIds.length} {playlist.trackIds.length === 1 ? 'song' : 'songs'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.playlistCheckbox,
                          containsTrack && styles.playlistCheckboxSelected,
                        ]}
                      >
                        {containsTrack && <Text style={styles.playlistCheckboxMark}>✓</Text>}
                      </View>
                    </Pressable>
                  );
                })
            )}
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
