import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import Pressable from '../../common/TVFocusablePressable';

export interface BatchTagDraft {
  artist: string;
  album: string;
  genre: string;
  year: string;
}

interface BatchMetadataModalProps {
  visible: boolean;
  selectedCount: number;
  draft: BatchTagDraft;
  mutedColor: ThemeColors['muted'];
  styles: MusicStyles;
  onClose: () => void;
  onDraftChange: (updater: (prev: BatchTagDraft) => BatchTagDraft) => void;
  onApply: () => void;
}

export function BatchMetadataModal({
  visible,
  selectedCount,
  draft,
  mutedColor,
  styles,
  onClose,
  onDraftChange,
  onApply,
}: BatchMetadataModalProps) {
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
              <Text style={styles.eyebrow}>BATCH TAG EDITOR</Text>
              <Text style={styles.detailsTitle}>{selectedCount} songs selected</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close batch metadata editor"
              onPress={onClose}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.playlistEditorContent}>
            {(['artist', 'album', 'genre', 'year'] as const).map((field) => (
              <TextInput
                key={field}
                accessibilityLabel={`Shared ${field}`}
                keyboardType={field === 'year' ? 'number-pad' : 'default'}
                onChangeText={(value) =>
                  onDraftChange((prev) => ({ ...prev, [field]: value }))
                }
                placeholder={`Leave blank to keep existing ${field}`}
                placeholderTextColor={mutedColor}
                style={[styles.playlistNameInput, { marginBottom: 10 }]}
                value={draft[field]}
              />
            ))}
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
                onPress={onApply}
                style={styles.playlistSaveButton}
              >
                <Text style={styles.playlistSaveText}>APPLY</Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
