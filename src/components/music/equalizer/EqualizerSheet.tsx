import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

import { GlassSheetFrame } from '../../common/GlassSurface';
import { InAppNotificationHost } from '../../common/InAppNotification';
import { type PlayerThemeId } from '../../../constants/music';
import { getPlayerThemePalette } from '../../../constants/theme';
import { inferNotificationTone } from '../../../utils/notificationTone';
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
  playerTheme = 'lime',
  customPresets = [],
  audioRouteLabel,
  onSaveCustomPreset,
  onRenameCustomPreset,
  onDeleteCustomPreset,
  notice = '',
  onClearNotice,
  reduceMotion = false,
}: {
  visible: boolean;
  settings: EqualizerSettings;
  onChange: (settings: EqualizerSettings) => void;
  onClose: () => void;
  light?: boolean;
  playerTheme?: PlayerThemeId;
  customPresets?: CustomEqualizerPreset[];
  audioRouteLabel?: string;
  onSaveCustomPreset?: (name: string, routeName?: string) => void;
  onRenameCustomPreset?: (id: string, nextName: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
  notice?: string;
  onClearNotice?: () => void;
  reduceMotion?: boolean;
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

  const palette = useMemo(
    () => getPlayerThemePalette(playerTheme, light ? 'light' : 'dark'),
    [light, playerTheme],
  );
  const COLORS = useMemo(
    () => ({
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
    }),
    [palette],
  );
  const styles = useMemo(() => createEqualizerStyles(COLORS), [COLORS]);

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={{ flex: 1 }}>
      <GlassSheetFrame
        accentGlowColor={COLORS.selectedSurface}
        backdropAccessible
        backdropLabel="Close equalizer"
        backdropStyle={styles.overlay}
        contentStyle={styles.sheetContent}
        intensity={72}
        light={light}
        onBackdropPress={onClose}
        sheetStyle={styles.sheet}
      >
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
      </GlassSheetFrame>
      {onClearNotice && (
        <InAppNotificationHost
          colors={palette}
          isLightTheme={light}
          items={
            notice
              ? [
                  {
                    key: 'eq-notice',
                    message: notice,
                    tone: inferNotificationTone(notice),
                    onDismiss: onClearNotice,
                  },
                ]
              : []
          }
          reduceMotion={reduceMotion}
          topOffset={Platform.OS === 'ios' ? 54 : 16}
        />
      )}
      </View>
    </Modal>
  );
}
