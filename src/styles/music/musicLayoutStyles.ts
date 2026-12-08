import { StyleSheet } from 'react-native';
import { type ThemeColors } from '../../constants/theme';

export function createMusicLayoutStyles(COLORS: ThemeColors) {
  return {
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    libraryBlurTarget: {
      flex: 1,
    },
    hiddenTab: {
      display: 'none' as const,
    },
    backgroundActiveTab: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden' as const,
      pointerEvents: 'none' as const,
    },
    listContent: {
      paddingHorizontal: 22,
    },
    settingsContent: {
      paddingHorizontal: 22,
    },
    audioHost: {
      position: 'absolute' as const,
      top: 0,
      left: 0,
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden' as const,
    },
    topBar: {
      height: 56,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
    },
    settingsTopBar: {
      justifyContent: 'flex-start' as const,
      gap: 18,
    },
    screenBackButton: {
      minHeight: 40,
      justifyContent: 'center' as const,
      paddingRight: 4,
    },
    screenBackText: {
      color: COLORS.accent,
      fontSize: 10,
      fontWeight: '800' as const,
      letterSpacing: 1,
    },
    themeToggle: {
      minHeight: 34,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 5,
      paddingHorizontal: 10,
      borderRadius: 18,
      backgroundColor: COLORS.controlSurface,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
    },
    themeToggleIcon: {
      color: COLORS.accent,
      fontSize: 15,
      lineHeight: 18,
    },
    themeToggleText: {
      color: COLORS.primaryText,
      fontSize: 8,
      fontWeight: '800' as const,
      letterSpacing: 0.8,
    },
    themeSwatch: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    themeSwatchSelected: {
      borderColor: COLORS.primaryText,
    },
    themeSwatchText: {
      color: COLORS.ink,
      fontSize: 12,
      fontWeight: '900' as const,
    },
    settingsHeading: {
      marginTop: 20,
      marginBottom: 17,
    },
    settingsCard: {
      borderRadius: 22,
    },
    settingsCardContent: {
      padding: 18,
    },
    settingRow: {
      minHeight: 62,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      gap: 12,
      paddingVertical: 10,
    },
    settingCopy: {
      flex: 1,
      minWidth: 0,
      gap: 5,
    },
    settingTitle: {
      color: COLORS.primaryText,
      fontSize: 13,
      fontWeight: '700' as const,
    },
    settingDescription: {
      color: COLORS.secondaryText,
      fontSize: 10,
      lineHeight: 15,
    },
    settingsDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: COLORS.controlBorder,
      marginVertical: 13,
    },
    settingSwitch: {
      width: 44,
      height: 26,
      padding: 3,
      justifyContent: 'center' as const,
      borderRadius: 13,
      backgroundColor: COLORS.controlBorder,
    },
    settingSwitchKnob: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: COLORS.primaryText,
    },
    settingsNote: {
      color: COLORS.muted,
      fontSize: 9,
      lineHeight: 14,
      marginTop: -4,
    },
    aiRetryButton: {
      alignSelf: 'flex-start' as const,
      minHeight: 40,
      justifyContent: 'center' as const,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: COLORS.selectedSurface,
    },
    aiRetryButtonText: {
      color: COLORS.accent,
      fontSize: 11,
      fontWeight: '700' as const,
    },
    brandLockup: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
    },
    brandIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: COLORS.accent,
    },
    brandIconText: {
      color: COLORS.ink,
      fontSize: 17,
      fontWeight: '900' as const,
    },
    brandName: {
      color: COLORS.primaryText,
      fontSize: 13,
      fontWeight: '800' as const,
      letterSpacing: 2,
    },
    eyebrow: {
      color: COLORS.accent,
      fontSize: 9,
      fontWeight: '800' as const,
      letterSpacing: 2,
    },
    buttonPressed: {
      opacity: 0.82,
      transform: [{ scale: 0.99 }],
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    navigationBar: {
      alignSelf: 'center' as const,
      width: '100%' as const,
      maxWidth: 540,
      borderRadius: 23,
    },
    navigationBarContent: {
      minHeight: 62,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      padding: 4,
    },
    browseMenu: {
      borderRadius: 19,
    },
    browseMenuContent: {
      padding: 8,
      gap: 3,
    },
    settingsImportCard: {
      marginTop: 14,
    },
    addMenuOption: {
      minHeight: 44,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 12,
      paddingHorizontal: 12,
      borderRadius: 12,
    },
    addMenuOptionText: {
      color: COLORS.primaryText,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    addMenuDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: COLORS.controlBorder,
      marginHorizontal: 12,
      marginVertical: 3,
    },
    addMenuStatus: {
      color: COLORS.secondaryText,
      fontSize: 10,
      paddingHorizontal: 12,
      paddingBottom: 3,
    },
    scanButtonContent: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 9,
    },
    browseTab: {
      flex: 1,
      minWidth: 0,
      minHeight: 52,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      gap: 2,
      borderRadius: 18,
    },
    browseTabSelected: {
      backgroundColor: COLORS.selectedSurface,
    },
    browseTabText: {
      color: COLORS.dockText,
      fontSize: 8,
      fontWeight: '700' as const,
    },
    browseTabTextSelected: {
      color: COLORS.dockSelectedText,
    },
    bottomDock: {
      position: 'absolute' as const,
      left: 14,
      right: 14,
      bottom: 0,
    },
    dockContent: {
      alignSelf: 'center' as const,
      width: '100%' as const,
      maxWidth: 540,
      gap: 8,
    },
    iptvMiniDock: {
      position: 'absolute' as const,
      left: 22,
      right: 22,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: COLORS.controlBorder,
      zIndex: 9,
    },
    iptvMiniDockContent: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 10,
    },
    iptvMiniInfo: {
      flex: 1,
      minWidth: 0,
    },
    iptvMiniActions: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
  };
}
