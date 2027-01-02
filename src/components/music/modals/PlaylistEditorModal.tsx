import React from 'react';
import { Modal, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME_COLORS, type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { GlassSheetFrame } from '../../common/GlassSurface';
import { InAppStatusNotice } from '../../common/InAppNotification';
import Pressable from '../../common/TVFocusablePressable';

interface PlaylistEditorModalProps {
  visible: boolean;
  isEditingExisting: boolean;
  playlistName: string;
  formError: string;
  colors: Pick<ThemeColors, 'muted' | 'accent'>;
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onNameChange: (name: string) => void;
  onSave: () => void;
}

export function PlaylistEditorModal({
  visible,
  isEditingExisting,
  playlistName,
  formError,
  colors,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onNameChange,
  onSave,
}: PlaylistEditorModalProps) {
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
              <Text style={styles.eyebrow}>
                {isEditingExisting ? 'EDIT PLAYLIST' : 'NEW PLAYLIST'}
              </Text>
              <Text style={styles.detailsTitle}>
                {isEditingExisting ? 'Rename playlist' : 'Create a playlist'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel playlist editing"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <View style={styles.playlistEditorContent}>
            <TextInput
              accessibilityLabel="Playlist name"
              autoCapitalize="sentences"
              maxLength={60}
              onChangeText={onNameChange}
              onSubmitEditing={onSave}
              placeholder="Playlist name"
              placeholderTextColor={colors.muted}
              returnKeyType="done"
              selectionColor={colors.accent}
              style={styles.playlistNameInput}
              value={playlistName}
            />
            {formError.length > 0 && (
              <InAppStatusNotice
                colors={{
                  ...THEME_COLORS[isLightTheme ? 'light' : 'dark'],
                  accent: colors.accent,
                }}
                isLightTheme={isLightTheme}
                message={formError}
                style={{ marginTop: 10 }}
                tone="error"
              />
            )}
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
                <Text style={styles.playlistSaveText}>
                  {isEditingExisting ? 'SAVE' : 'CREATE'}
                </Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
