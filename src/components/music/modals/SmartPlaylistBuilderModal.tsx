import React from 'react';
import { Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import {
  type SmartPlaylistRule,
  type SmartPlaylistRuleField,
  type SmartPlaylistSortBy,
} from '../../../types/music';
import {
  SMART_PLAYLIST_FIELDS,
  SMART_PLAYLIST_SORT_OPTIONS,
} from '../../../utils/music/smartPlaylists';
import { GlassSheetFrame } from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';

interface SmartPlaylistBuilderModalProps {
  visible: boolean;
  isEditing?: boolean;
  name: string;
  matchAll: boolean;
  rules: SmartPlaylistRule[];
  sortBy?: SmartPlaylistSortBy;
  sortDirection?: 'ascending' | 'descending';
  limit?: string;
  mutedColor: ThemeColors['muted'];
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onNameChange: (value: string) => void;
  onMatchAllChange: (matchAll: boolean) => void;
  onRulesChange: (updater: (prev: SmartPlaylistRule[]) => SmartPlaylistRule[]) => void;
  onSortByChange?: (sortBy: SmartPlaylistSortBy) => void;
  onSortDirectionChange?: (direction: 'ascending' | 'descending') => void;
  onLimitChange?: (limit: string) => void;
  onSave: () => void;
}

export function SmartPlaylistBuilderModal({
  visible,
  isEditing = false,
  name,
  matchAll,
  rules,
  sortBy = 'default',
  sortDirection = 'descending',
  limit = '',
  mutedColor,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onNameChange,
  onMatchAllChange,
  onRulesChange,
  onSortByChange,
  onSortDirectionChange,
  onLimitChange,
  onSave,
}: SmartPlaylistBuilderModalProps) {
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
              <Text style={styles.eyebrow}>RULE-BASED PLAYLIST</Text>
              <Text style={styles.detailsTitle}>
                {isEditing ? 'Edit Smart Playlist' : 'New Smart Playlist'}
              </Text>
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
            {onSortByChange && (
              <View style={{ marginBottom: 12 }}>
                <Text style={[styles.eyebrow, { marginBottom: 6 }]}>SORT & LIMIT</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterChips}
                >
                  {SMART_PLAYLIST_SORT_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sortBy === opt.id }}
                      onPress={() => onSortByChange(opt.id)}
                      style={[styles.filterChip, sortBy === opt.id && styles.filterChipSelected]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          sortBy === opt.id && styles.filterChipTextSelected,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  {onSortDirectionChange && sortBy !== 'default' && sortBy !== 'random' && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        onSortDirectionChange(
                          sortDirection === 'ascending' ? 'descending' : 'ascending',
                        )
                      }
                      style={styles.filterChip}
                    >
                      <Text style={styles.filterChipText}>
                        {sortDirection === 'ascending' ? '↑ ASC' : '↓ DESC'}
                      </Text>
                    </Pressable>
                  )}
                  {onLimitChange && (
                    <TextInput
                      accessibilityLabel="Maximum track limit"
                      keyboardType="number-pad"
                      onChangeText={onLimitChange}
                      placeholder="Track limit (optional)"
                      placeholderTextColor={mutedColor}
                      style={[styles.playlistNameInput, { flex: 1, marginBottom: 0 }]}
                      value={limit}
                    />
                  )}
                </View>
              </View>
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
                <Text style={styles.playlistSaveText}>SAVE</Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
