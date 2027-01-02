import React from 'react';
import { Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { GlassSheetFrame } from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';

export interface MetadataEditorFields {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  composer: string;
  genre: string;
  year: string;
  bpm: string;
  trackNumber: string;
  discNumber: string;
  comments: string;
}

interface MetadataEditorModalProps {
  visible: boolean;
  fields: MetadataEditorFields;
  isLookingUpOnline?: boolean;
  colors: Pick<ThemeColors, 'muted' | 'accent'>;
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onFieldsChange: (updater: (current: MetadataEditorFields) => MetadataEditorFields) => void;
  onLookupOnline?: () => void;
  onSave: () => void;
}

const METADATA_FIELD_DEFS = [
  ['title', 'Title'],
  ['artist', 'Artist'],
  ['album', 'Album'],
  ['albumArtist', 'Album artist'],
  ['composer', 'Composer'],
  ['genre', 'Genre'],
  ['year', 'Year'],
  ['bpm', 'BPM'],
  ['trackNumber', 'Track number'],
  ['discNumber', 'Disc number'],
  ['comments', 'Comments'],
] as const;

export function MetadataEditorModal({
  visible,
  fields,
  isLookingUpOnline = false,
  colors,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onFieldsChange,
  onLookupOnline,
  onSave,
}: MetadataEditorModalProps) {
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
        sheetStyle={[styles.detailsSheet, styles.playlistEditorSheet]}
        visible={visible}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>TRACK METADATA</Text>
              <Text numberOfLines={1} style={styles.detailsTitle}>Library metadata</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel metadata editing"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.playlistEditorContent}>
            {METADATA_FIELD_DEFS.map(([field, label]) => (
              <TextInput
                accessibilityLabel={label}
                key={field}
                keyboardType={
                  field === 'year' ||
                  field === 'bpm' ||
                  field === 'trackNumber' ||
                  field === 'discNumber'
                    ? 'number-pad'
                    : 'default'
                }
                maxLength={
                  field === 'title' || field === 'artist'
                    ? 120
                    : field === 'comments'
                      ? 500
                      : 180
                }
                onChangeText={(value) =>
                  onFieldsChange((current) => ({ ...current, [field]: value }))
                }
                placeholder={label}
                placeholderTextColor={colors.muted}
                selectionColor={colors.accent}
                style={[styles.playlistNameInput, { marginBottom: 10 }]}
                value={fields[field]}
              />
            ))}
            {onLookupOnline && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: isLookingUpOnline }}
                disabled={isLookingUpOnline}
                onPress={onLookupOnline}
                style={[styles.filterChip, { alignSelf: 'flex-start', marginBottom: 10 }]}
              >
                <Text style={styles.filterChipText}>
                  {isLookingUpOnline
                    ? 'Searching MusicBrainz & LRCLIB…'
                    : '✦ Fetch missing cover art & lyrics (online)'}
                </Text>
              </Pressable>
            )}
            <Text style={styles.settingsNote}>
              Changes are library-only overrides. Source embedded tags are preserved and are not rewritten by this app.
            </Text>
            <View style={styles.playlistEditorActions}>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={styles.playlistCancelButton}
              >
                <Text style={styles.playlistCancelText}>CANCEL</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={onSave}
                style={styles.playlistSaveButton}
              >
                <Text style={styles.playlistSaveText}>SAVE</Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
