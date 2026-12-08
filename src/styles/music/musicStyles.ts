import { StyleSheet } from 'react-native';
import { type ThemeColors } from '../../constants/theme';
import { createMusicLayoutStyles } from './musicLayoutStyles';
import { createMusicLibraryStyles } from './musicLibraryStyles';
import { createMusicPlayerStyles } from './musicPlayerStyles';
import { createMusicSheetStyles } from './musicSheetStyles';

export function createMusicStyles(COLORS: ThemeColors, _isLight: boolean) {
  return StyleSheet.create({
    ...createMusicLayoutStyles(COLORS),
    ...createMusicLibraryStyles(COLORS),
    ...createMusicSheetStyles(COLORS),
    ...createMusicPlayerStyles(COLORS),
  });
}

export type MusicStyles = ReturnType<typeof createMusicStyles>;
