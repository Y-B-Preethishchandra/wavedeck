import { StyleSheet } from 'react-native';

export type EqualizerThemePalette = {
  raised: string;
  text: string;
  secondary: string;
  muted: string;
  accent: string;
  border: string;
  ink: string;
  controlSurface: string;
  controlBorder: string;
  selectedSurface: string;
  selectedBorder: string;
  backdrop: string;
};

export function createEqualizerStyles(COLORS: EqualizerThemePalette) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: COLORS.backdrop,
    },
    sheet: {
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderBottomWidth: 0,
      borderColor: COLORS.controlBorder,
    },
    sheetContent: {
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: 30,
    },
    handle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: COLORS.border,
      alignSelf: 'center',
      marginBottom: 22,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    eyebrow: {
      color: COLORS.accent,
      fontSize: 9,
      fontWeight: '800',
      letterSpacing: 1.8,
    },
    title: {
      color: COLORS.text,
      fontSize: 27,
      fontWeight: '700',
      letterSpacing: -0.8,
      marginTop: 5,
    },
    toggle: {
      width: 48,
      height: 28,
      borderRadius: 16,
      backgroundColor: COLORS.raised,
      justifyContent: 'center',
      paddingHorizontal: 3,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    toggleOn: {
      backgroundColor: COLORS.accent,
      borderColor: COLORS.accent,
    },
    toggleKnob: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: COLORS.secondary,
    },
    toggleKnobOn: {
      alignSelf: 'flex-end',
      backgroundColor: COLORS.ink,
    },
    presets: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 22,
      marginBottom: 18,
      paddingRight: 4,
    },
    preset: {
      width: 70,
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 36,
      borderRadius: 12,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
    },
    presetSelected: {
      backgroundColor: COLORS.selectedSurface,
      borderColor: COLORS.selectedBorder,
    },
    presetText: {
      color: COLORS.secondary,
      fontSize: 10,
      fontWeight: '700',
    },
    presetTextSelected: {
      color: COLORS.accent,
    },
    customPresetWrap: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    customPreset: {
      minWidth: 74,
      maxWidth: 150,
      paddingHorizontal: 10,
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 36,
      borderTopLeftRadius: 12,
      borderBottomLeftRadius: 12,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
    },
    customPresetAction: {
      minHeight: 36,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderLeftWidth: 0,
      borderColor: COLORS.controlBorder,
    },
    customPresetDelete: {
      minHeight: 36,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderTopRightRadius: 12,
      borderBottomRightRadius: 12,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderLeftWidth: 0,
      borderColor: COLORS.controlBorder,
    },
    customPresetDeleteText: {
      color: COLORS.muted,
      fontSize: 13,
      fontWeight: '700',
    },
    savePresetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 14,
    },
    savePresetInput: {
      flex: 1,
      height: 36,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
      color: COLORS.text,
      fontSize: 12,
    },
    routeBindChip: {
      maxWidth: 110,
      height: 36,
      paddingHorizontal: 9,
      borderRadius: 10,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    routeBindText: {
      color: COLORS.secondary,
      fontSize: 10,
      fontWeight: '700',
    },
    savePresetButton: {
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: COLORS.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    savePresetButtonText: {
      color: COLORS.ink,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.8,
    },
    bandList: {
      gap: 9,
    },
    disabled: {
      opacity: 0.4,
    },
    bandRow: {
      height: 39,
      flexDirection: 'row',
      alignItems: 'center',
    },
    bandLabel: {
      width: 66,
    },
    bandName: {
      color: COLORS.text,
      fontSize: 8,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    bandFrequency: {
      color: COLORS.muted,
      fontSize: 8,
      marginTop: 4,
    },
    slider: {
      flex: 1,
      height: 35,
      marginHorizontal: 5,
    },
    bandValue: {
      width: 30,
      textAlign: 'right',
      color: COLORS.accent,
      fontSize: 10,
      fontVariant: ['tabular-nums'],
      fontWeight: '700',
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 17,
    },
    footerLabel: {
      width: 66,
      color: COLORS.muted,
      fontSize: 8,
      fontWeight: '800',
      letterSpacing: 1,
    },
    gainScale: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
    },
    scaleLabel: {
      color: COLORS.muted,
      fontSize: 8,
    },
    doneButton: {
      height: 48,
      borderRadius: 14,
      marginTop: 24,
      backgroundColor: COLORS.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneText: {
      color: COLORS.ink,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.5,
    },
    audioToolsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: COLORS.border,
    },
    monoChip: {
      minHeight: 32,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monoChipSelected: {
      backgroundColor: COLORS.selectedSurface,
      borderColor: COLORS.selectedBorder,
    },
    monoChipText: {
      color: COLORS.secondary,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.6,
    },
    monoChipTextSelected: {
      color: COLORS.accent,
    },
  });
}
