import Slider from '@react-native-community/slider';
import { Text, View } from 'react-native';

import Pressable from '../../common/TVFocusablePressable';
import { EQUALIZER_BANDS, type EqualizerSettings } from '../../../types/equalizer';
import type { createEqualizerStyles, EqualizerThemePalette } from './equalizerStyles';

type EqualizerStyles = ReturnType<typeof createEqualizerStyles>;

function formatBalanceLabel(balance: number): string {
  const pct = Math.round(Math.abs(balance) * 100);
  if (pct < 3) return 'CTR';
  return balance < 0 ? `L${pct}` : `R${pct}`;
}

export function EqualizerBands({
  settings,
  colors,
  styles,
  onChange,
}: {
  settings: EqualizerSettings;
  colors: EqualizerThemePalette;
  styles: EqualizerStyles;
  onChange: (settings: EqualizerSettings) => void;
}) {
  const balanceValue =
    typeof settings.balance === 'number' && Number.isFinite(settings.balance)
      ? Math.max(-1, Math.min(1, settings.balance))
      : 0;
  const monoEnabled = settings.mono === true;
  return (
    <View style={[styles.bandList, !settings.enabled && styles.disabled]}>
      <View style={styles.bandRow}>
        <View style={styles.bandLabel}>
          <Text style={styles.bandName}>PREAMP</Text>
          <Text style={styles.bandFrequency}>GAIN DB</Text>
        </View>
        <Slider
          accessibilityLabel="Preamp gain decibels"
          disabled={!settings.enabled}
          maximumTrackTintColor={colors.border}
          maximumValue={12}
          minimumTrackTintColor={colors.accent}
          minimumValue={-12}
          onValueChange={(value) => {
            onChange({ ...settings, preampDb: Math.round(value) });
          }}
          step={1}
          style={styles.slider}
          thumbTintColor={colors.accent}
          value={settings.preampDb ?? 0}
        />
        <Text style={styles.bandValue}>
          {(settings.preampDb ?? 0) > 0 ? '+' : ''}
          {settings.preampDb ?? 0}
        </Text>
      </View>
      {EQUALIZER_BANDS.map((band, index) => (
        <View key={band.name} style={styles.bandRow}>
          <View style={styles.bandLabel}>
            <Text style={styles.bandName}>{band.name}</Text>
            <Text style={styles.bandFrequency}>{band.label} HZ</Text>
          </View>
          <Slider
            accessibilityLabel={`${band.name} equalizer`}
            disabled={!settings.enabled}
            maximumTrackTintColor={colors.border}
            maximumValue={12}
            minimumTrackTintColor={colors.accent}
            minimumValue={-12}
            onValueChange={(value) => {
              const bands = [...settings.bands];
              bands[index] = Math.round(value);
              onChange({ ...settings, bands });
            }}
            step={1}
            style={styles.slider}
            thumbTintColor={colors.accent}
            value={settings.bands[index]}
          />
          <Text style={styles.bandValue}>
            {settings.bands[index] > 0 ? '+' : ''}
            {settings.bands[index]}
          </Text>
        </View>
      ))}
      <View style={styles.audioToolsRow}>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: monoEnabled }}
          accessibilityLabel="Mono audio fold-down"
          disabled={!settings.enabled}
          onPress={() => onChange({ ...settings, mono: !monoEnabled })}
          style={[styles.monoChip, monoEnabled && styles.monoChipSelected]}
        >
          <Text style={[styles.monoChipText, monoEnabled && styles.monoChipTextSelected]}>
            {monoEnabled ? 'MONO ON' : 'MONO'}
          </Text>
        </Pressable>
        <View style={[styles.bandRow, { flex: 1, height: 34 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset L/R balance to center"
            disabled={!settings.enabled}
            onPress={() => onChange({ ...settings, balance: 0 })}
          >
            <Text style={styles.bandName}>BAL</Text>
          </Pressable>
          <Slider
            accessibilityLabel="Left and right channel balance"
            disabled={!settings.enabled}
            maximumTrackTintColor={colors.border}
            maximumValue={1}
            minimumTrackTintColor={colors.accent}
            minimumValue={-1}
            onValueChange={(value) => {
              const snapped = Math.abs(value) < 0.04 ? 0 : Math.round(value * 20) / 20;
              onChange({ ...settings, balance: snapped });
            }}
            step={0.05}
            style={styles.slider}
            thumbTintColor={colors.accent}
            value={balanceValue}
          />
          <Text style={styles.bandValue}>{formatBalanceLabel(balanceValue)}</Text>
        </View>
      </View>
    </View>
  );
}
