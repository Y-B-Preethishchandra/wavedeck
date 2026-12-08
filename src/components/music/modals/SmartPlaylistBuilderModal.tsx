import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import {
  type SmartPlaylistRule,
  type SmartPlaylistRuleField,
} from '../../../types/music';
import { SMART_PLAYLIST_FIELDS } from '../../../utils/music/smartPlaylists';
import Pressable from '../../common/TVFocusablePressable';

interface SmartPlaylistBuilderModalProps {
  visible: boolean;
  name: string;
  matchAll: boolean;
  rules: SmartPlaylistRule[];
  mutedColor: ThemeColors['muted'];
  styles: MusicStyles;
  onClose: () => void;
  onNameChange: (value: string) => void;
  onMatchAllChange: (matchAll: boolean) => void;
  onRulesChange: (updater: (prev: SmartPlaylistRule[]) => SmartPlaylistRule[]) => void;
  onSave: () => void;
}

export function SmartPlaylistBuilderModal({
  visible,
  name,
  matchAll,
  rules,
  mutedColor,
  styles,
  onClose,
  onNameChange,
  onMatchAllChange,
  onRulesChange,
  onSave,
}: SmartPlaylistBuilderModalProps) {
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
              <Text style={styles.eyebrow}>RULE-BASED PLAYLIST</Text>
              <Text style={styles.detailsTitle}>New Smart Playlist</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close smart playlist builder"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.playlistEditorContent}>
            <TextInput
              accessibilityLabel="Smart playlist name"
              onChangeText={onNameChange}
              placeholder="Smart playlist name (e.g. Night Chill)"
              placeholderTextColor={mutedColor}
              style={[styles.playlistNameInput, { marginBottom: 12 }]}
              value={name}
            />
            <View style={[styles.playlistEditorActions, { marginBottom: 12 }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: matchAll }}
                onPress={() => onMatchAllChange(true)}
                style={[styles.filterChip, matchAll && styles.filterChipSelected]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    matchAll && styles.filterChipTextSelected,
                  ]}
                >
                  Match ALL rules
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !matchAll }}
                onPress={() => onMatchAllChange(false)}
                style={[styles.filterChip, !matchAll && styles.filterChipSelected]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    !matchAll && styles.filterChipTextSelected,
                  ]}
                >
                  Match ANY rule
                </Text>
              </Pressable>
            </View>
            {rules.map((rule, ruleIndex) => {
              const fieldMeta =
                SMART_PLAYLIST_FIELDS.find((f) => f.field === rule.field) ??
                SMART_PLAYLIST_FIELDS[0];
              return (
                <View key={ruleIndex} style={{ marginBottom: 12 }}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChips}
                  >
                    {SMART_PLAYLIST_FIELDS.map((opt) => (
                      <Pressable
                        key={opt.field}
                        accessibilityRole="button"
                        accessibilityState={{ selected: rule.field === opt.field }}
                        onPress={() =>
                          onRulesChange((prev) =>
                            prev.map((item, idx) =>
                              idx === ruleIndex
                                ? {
                                    field: opt.field as SmartPlaylistRuleField,
                                    value: opt.kind === 'flag' ? true : '',
                                  }
                                : item,
                            ),
                          )
                        }
                        style={[
                          styles.filterChip,
                          rule.field === opt.field && styles.filterChipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            rule.field === opt.field && styles.filterChipTextSelected,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {fieldMeta.kind !== 'flag' && (
                    <TextInput
                      accessibilityLabel={`Rule value for ${fieldMeta.label}`}
                      keyboardType={fieldMeta.kind === 'number' ? 'number-pad' : 'default'}
                      onChangeText={(value) =>
                        onRulesChange((prev) =>
                          prev.map((item, idx) =>
                            idx === ruleIndex ? { ...item, value } : item,
                          ),
                        )
                      }
                      placeholder={fieldMeta.placeholder}
                      placeholderTextColor={mutedColor}
                      style={[styles.playlistNameInput, { marginTop: 6 }]}
                      value={rule.value === undefined ? '' : String(rule.value)}
                    />
                  )}
                </View>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                onRulesChange((prev) => [...prev, { field: 'artist', value: '' }])
              }
              style={[styles.filterChip, { alignSelf: 'flex-start', marginBottom: 14 }]}
            >
              <Text style={styles.filterChipText}>＋ Add rule</Text>
            </Pressable>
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
      </View>
    </Modal>
  );
}
