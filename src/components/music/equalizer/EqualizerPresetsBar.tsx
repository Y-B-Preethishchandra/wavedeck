import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import {
  EQUALIZER_PRESETS,
  type EqualizerSettings,
} from '../../../types/equalizer';
import type { CustomEqualizerPreset } from '../../../types/music';
import type { createEqualizerStyles, EqualizerThemePalette } from './equalizerStyles';

type EqualizerStyles = ReturnType<typeof createEqualizerStyles>;

export function EqualizerPresetsBar({
  settings,
  customPresets,
  audioRouteLabel,
  presetName,
  bindToRoute,
  editingPresetId,
  editingPresetName,
  colors,
  styles,
  onChange,
  onPresetNameChange,
  onToggleBindToRoute,
  onStartEditPreset,
  onEditPresetNameChange,
  onClearEditPreset,
  onSaveCustomPreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
}: {
  settings: EqualizerSettings;
  customPresets: CustomEqualizerPreset[];
  audioRouteLabel?: string;
  presetName: string;
  bindToRoute: boolean;
  editingPresetId: string | null;
  editingPresetName: string;
  colors: EqualizerThemePalette;
  styles: EqualizerStyles;
  onChange: (settings: EqualizerSettings) => void;
  onPresetNameChange: (name: string) => void;
  onToggleBindToRoute: () => void;
  onStartEditPreset: (id: string, name: string) => void;
  onEditPresetNameChange: (name: string) => void;
  onClearEditPreset: () => void;
  onSaveCustomPreset?: (name: string, routeName?: string) => void;
  onRenameCustomPreset?: (id: string, nextName: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
}) {
  return (
    <>
      <ScrollView
        contentContainerStyle={styles.presets}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {EQUALIZER_PRESETS.map((preset) => {
          const selected = preset.bands.every((value, index) => value === settings.bands[index]);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={preset.name}
              onPress={() =>
                onChange({
                  ...settings,
                  enabled: true,
                  bands: [...preset.bands],
                })
              }
              style={[styles.preset, selected && styles.presetSelected]}
            >
              <Text style={[styles.presetText, selected && styles.presetTextSelected]}>
                {preset.name}
              </Text>
            </Pressable>
          );
        })}
        {customPresets.map((preset) => {
          const selected = preset.bands.every((value, index) => value === settings.bands[index]);
          return (
            <View key={preset.id} style={styles.customPresetWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() =>
                  onChange({
                    ...settings,
                    enabled: true,
                    bands: [...preset.bands],
                    preampDb: preset.preampDb ?? settings.preampDb ?? 0,
                  })
                }
                style={[styles.customPreset, selected && styles.presetSelected]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.presetText, selected && styles.presetTextSelected]}
                >
                  {preset.name}
                  {preset.routeName ? ` · ${preset.routeName}` : ''}
                </Text>
              </Pressable>
              {onRenameCustomPreset && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Rename preset ${preset.name}`}
                  onPress={() => onStartEditPreset(preset.id, preset.name)}
                  style={styles.customPresetAction}
                >
                  <Text style={styles.customPresetDeleteText}>✎</Text>
                </Pressable>
              )}
              {onDeleteCustomPreset && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete preset ${preset.name}`}
                  onPress={() => {
                    if (editingPresetId === preset.id) {
                      onClearEditPreset();
                    }
                    onDeleteCustomPreset(preset.id);
                  }}
                  style={styles.customPresetDelete}
                >
                  <Text style={styles.customPresetDeleteText}>×</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>

      {editingPresetId && onRenameCustomPreset && (
        <View style={styles.savePresetRow}>
          <TextInput
            accessibilityLabel="Rename custom preset"
            onChangeText={onEditPresetNameChange}
            placeholder="New preset name…"
            placeholderTextColor={colors.muted}
            style={styles.savePresetInput}
            value={editingPresetName}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const trimmed = editingPresetName.trim();
              if (!trimmed) return;
              onRenameCustomPreset(editingPresetId, trimmed);
              onClearEditPreset();
            }}
            style={styles.savePresetButton}
          >
            <Text style={styles.savePresetButtonText}>RENAME</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onClearEditPreset}
            style={styles.routeBindChip}
          >
            <Text style={styles.routeBindText}>Cancel</Text>
          </Pressable>
        </View>
      )}

      {onSaveCustomPreset && (
        <View style={styles.savePresetRow}>
          <TextInput
            accessibilityLabel="Custom preset name"
            onChangeText={onPresetNameChange}
            placeholder="Save preset name…"
            placeholderTextColor={colors.muted}
            style={styles.savePresetInput}
            value={presetName}
          />
          {audioRouteLabel ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: bindToRoute }}
              onPress={onToggleBindToRoute}
              style={[styles.routeBindChip, bindToRoute && styles.presetSelected]}
            >
              <Text
                numberOfLines={1}
                style={[styles.routeBindText, bindToRoute && styles.presetTextSelected]}
              >
                {bindToRoute ? '✓ ' : ''}
                {audioRouteLabel}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save custom equalizer preset"
            onPress={() => {
              const trimmed = presetName.trim();
              if (!trimmed) return;
              onSaveCustomPreset(
                trimmed,
                bindToRoute && audioRouteLabel ? audioRouteLabel : undefined,
              );
              onPresetNameChange('');
              if (bindToRoute) onToggleBindToRoute();
            }}
            style={styles.savePresetButton}
          >
            <Text style={styles.savePresetButtonText}>SAVE</Text>
          </Pressable>
        </View>
      )}
    </>
  );
}
