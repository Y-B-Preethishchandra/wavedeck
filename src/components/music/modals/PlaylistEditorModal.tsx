import React from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import Pressable from '../../common/TVFocusablePressable';

interface PlaylistEditorModalProps {
  visible: boolean;
  isEditingExisting: boolean;
  playlistName: string;
  formError: string;
  colors: Pick<ThemeColors, 'muted' | 'accent'>;
  styles: MusicStyles;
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
      <View style={styles.detailsBackdrop}>
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView style={[styles.detailsSheet, styles.playlistEditorSheet]}>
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
              <Text accessibilityRole="alert" style={styles.playlistFormError}>
                {formError}
              </Text>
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
      </View>
    </Modal>
  );
}
