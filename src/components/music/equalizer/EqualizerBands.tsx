import Slider from '@react-native-community/slider';
import { Text, View } from 'react-native';

import { EQUALIZER_BANDS, type EqualizerSettings } from '../../../types/equalizer';
import type { createEqualizerStyles, EqualizerThemePalette } from './equalizerStyles';

type EqualizerStyles = ReturnType<typeof createEqualizerStyles>;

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
    </View>
  );
}
