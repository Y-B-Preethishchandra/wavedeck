import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';

import GlassSurface from '../../common/GlassSurface';
import { THEME_COLORS } from '../../../constants/theme';
import { supportsNativeBlur } from '../../../utils/platformCompat';
import {
  EQUALIZER_BANDS,
  isEqualizerSettings,
  type EqualizerSettings,
} from '../../../types/equalizer';
import type { CustomEqualizerPreset } from '../../../types/music';
import { EqualizerBands } from './EqualizerBands';
import { EqualizerPresetsBar } from './EqualizerPresetsBar';
import { createEqualizerStyles } from './equalizerStyles';

export { EQUALIZER_BANDS, isEqualizerSettings, type EqualizerSettings };

export default function EqualizerSheet({
  visible,
  settings,
  onChange,
  onClose,
  light = false,
  customPresets = [],
  audioRouteLabel,
  onSaveCustomPreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
}: {
  visible: boolean;
  settings: EqualizerSettings;
  onChange: (settings: EqualizerSettings) => void;
  onClose: () => void;
  light?: boolean;
  customPresets?: CustomEqualizerPreset[];
  audioRouteLabel?: string;
  onSaveCustomPreset?: (name: string, routeName?: string) => void;
  onRenameCustomPreset?: (id: string, nextName: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
}) {
  const [presetName, setPresetName] = useState('');
  const [bindToRoute, setBindToRoute] = useState(false);
  const [editingState, setEditingState] = useState<{
    openSession: boolean;
    id: string | null;
    name: string;
  }>({ openSession: false, id: null, name: '' });

  const editingPresetId = visible && editingState.openSession ? editingState.id : null;
  const editingPresetName = visible && editingState.openSession ? editingState.name : '';

  const COLORS = useMemo(() => {
    const palette = THEME_COLORS[light ? 'light' : 'dark'];
    return {
      raised: palette.surfaceRaised,
      text: palette.primaryText,
      secondary: palette.secondaryText,
      muted: palette.muted,
      accent: palette.accent,
      border: palette.border,
      ink: palette.ink,
      controlSurface: palette.controlSurface,
      controlBorder: palette.controlBorder,
      selectedSurface: palette.selectedSurface,
      selectedBorder: palette.selectedBorder,
      backdrop: palette.backdrop,
    };
  }, [light]);
  const styles = useMemo(() => createEqualizerStyles(COLORS), [COLORS]);

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={styles.overlay}>
        {supportsNativeBlur(Platform.OS, Platform.Version) && (
          <BlurView
            blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
            intensity={24}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            tint={light ? 'light' : 'dark'}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close equalizer"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <GlassSurface light={light} contentStyle={styles.sheetContent} intensity={72} style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>SHAPE YOUR SOUND</Text>
              <Text style={styles.title}>Equalizer</Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: settings.enabled }}
              accessibilityLabel="Equalizer"
              onPress={() => onChange({ ...settings, enabled: !settings.enabled })}
              style={[styles.toggle, settings.enabled && styles.toggleOn]}
            >
              <View style={[styles.toggleKnob, settings.enabled && styles.toggleKnobOn]} />
            </Pressable>
          </View>

          <EqualizerPresetsBar
            settings={settings}
            customPresets={customPresets}
            audioRouteLabel={audioRouteLabel}
            presetName={presetName}
            bindToRoute={bindToRoute}
            editingPresetId={editingPresetId}
            editingPresetName={editingPresetName}
            colors={COLORS}
            styles={styles}
            onChange={onChange}
            onPresetNameChange={setPresetName}
            onToggleBindToRoute={() => setBindToRoute((value) => !value)}
            onStartEditPreset={(id, name) =>
              setEditingState({ openSession: visible, id, name })
            }
            onEditPresetNameChange={(name) =>
              setEditingState((prev) => ({
                openSession: visible,
                id: prev.openSession ? prev.id : null,
                name,
              }))
            }
            onClearEditPreset={() =>
              setEditingState({ openSession: visible, id: null, name: '' })
            }
            onSaveCustomPreset={onSaveCustomPreset}
            onRenameCustomPreset={onRenameCustomPreset}
            onDeleteCustomPreset={onDeleteCustomPreset}
          />

          <EqualizerBands
            settings={settings}
            colors={COLORS}
            styles={styles}
            onChange={onChange}
          />

          <View style={styles.footer}>
            <Text style={styles.footerLabel}>GAIN</Text>
            <View style={styles.gainScale}>
              <Text style={styles.scaleLabel}>−12 dB</Text>
              <Text style={styles.scaleLabel}>0</Text>
              <Text style={styles.scaleLabel}>+12 dB</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.doneButton}
          >
            <Text style={styles.doneText}>DONE</Text>
          </Pressable>
        </GlassSurface>
      </View>
    </Modal>
  );
}
