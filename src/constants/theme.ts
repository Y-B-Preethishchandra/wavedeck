import { type PlayerThemeId } from './music';

export type ThemeMode = 'dark' | 'light';

export type ThemeColors = {
  background: string;
  surface: string;
  surfaceRaised: string;
  ink: string;
  primaryText: string;
  secondaryText: string;
  muted: string;
  accent: string;
  border: string;
  rowSurface: string;
  controlSurface: string;
  controlBorder: string;
  selectedSurface: string;
  selectedBorder: string;
  glassTint: string;
  glassHighlight: string;
  dock: string;
  dockBorder: string;
  dockText: string;
  dockSelectedText: string;
  sheet: string;
  backdrop: string;
  noticeText: string;
  artworkOrb: string;
  artworkNote: string;
  error: string;
  errorSurface: string;
};

export type PlayerThemeColors = ThemeColors & {
  ambientTint: string;
  headerTint: string;
  swatch: string;
  label: string;
};

type PlayerThemeSpec = {
  label: string;
  swatch: string;
  dark: {
    background: string;
    surface: string;
    surfaceRaised: string;
    ink: string;
    accent: string;
    border: string;
    selectedSurface: string;
    selectedBorder: string;
    ambientTint: string;
    headerTint: string;
    noticeText: string;
  };
  light: {
    background: string;
    surface: string;
    surfaceRaised: string;
    ink: string;
    accent: string;
    border: string;
    selectedSurface: string;
    selectedBorder: string;
    ambientTint: string;
    headerTint: string;
    noticeText: string;
  };
};

export const PLAYER_THEME_SPECS: Record<PlayerThemeId, PlayerThemeSpec> = {
  lime: {
    label: 'Lime',
    swatch: '#D6F36A',
    dark: {
      background: '#10110F',
      surface: '#191A17',
      surfaceRaised: '#20211D',
      ink: '#11130D',
      accent: '#D6F36A',
      border: '#2A2B26',
      selectedSurface: 'rgba(214,243,106,0.14)',
      selectedBorder: 'rgba(214,243,106,0.52)',
      ambientTint: 'rgba(214,243,106,0.06)',
      headerTint: 'rgba(214,243,106,0.04)',
      noticeText: '#E4E9D1',
    },
    light: {
      background: '#F5F5EF',
      surface: '#FFFFFF',
      surfaceRaised: '#E8E9E1',
      ink: '#FFFFFF',
      accent: '#5F7D0B',
      border: '#D9DBD1',
      selectedSurface: 'rgba(95,125,11,0.12)',
      selectedBorder: 'rgba(95,125,11,0.44)',
      ambientTint: 'rgba(95,125,11,0.07)',
      headerTint: 'rgba(95,125,11,0.04)',
      noticeText: '#333A24',
    },
  },
  violet: {
    label: 'Violet',
    swatch: '#A99AE8',
    dark: {
      background: '#12101B',
      surface: '#1B1829',
      surfaceRaised: '#242036',
      ink: '#120F1F',
      accent: '#A99AE8',
      border: '#322C4A',
      selectedSurface: 'rgba(169,154,232,0.17)',
      selectedBorder: 'rgba(169,154,232,0.56)',
      ambientTint: 'rgba(169,154,232,0.12)',
      headerTint: 'rgba(169,154,232,0.07)',
      noticeText: '#E3DDF8',
    },
    light: {
      background: '#F3F1FA',
      surface: '#FFFFFF',
      surfaceRaised: '#EAE5F7',
      ink: '#FFFFFF',
      accent: '#6855B8',
      border: '#D6CEE9',
      selectedSurface: 'rgba(104,85,184,0.12)',
      selectedBorder: 'rgba(104,85,184,0.45)',
      ambientTint: 'rgba(104,85,184,0.09)',
      headerTint: 'rgba(104,85,184,0.05)',
      noticeText: '#2F2654',
    },
  },
  sunset: {
    label: 'Sunset',
    swatch: '#E39C76',
    dark: {
      background: '#18110E',
      surface: '#221915',
      surfaceRaised: '#2C211B',
      ink: '#1D110A',
      accent: '#E39C76',
      border: '#3D2E26',
      selectedSurface: 'rgba(227,156,118,0.17)',
      selectedBorder: 'rgba(227,156,118,0.56)',
      ambientTint: 'rgba(227,156,118,0.12)',
      headerTint: 'rgba(227,156,118,0.07)',
      noticeText: '#F5DFD3',
    },
    light: {
      background: '#FBF3EE',
      surface: '#FFFFFF',
      surfaceRaised: '#F3E5DC',
      ink: '#FFFFFF',
      accent: '#BD5E2E',
      border: '#E5D2C5',
      selectedSurface: 'rgba(189,94,46,0.12)',
      selectedBorder: 'rgba(189,94,46,0.45)',
      ambientTint: 'rgba(189,94,46,0.09)',
      headerTint: 'rgba(189,94,46,0.05)',
      noticeText: '#4F2815',
    },
  },
  ocean: {
    label: 'Ocean',
    swatch: '#7FC9B9',
    dark: {
      background: '#0E1615',
      surface: '#16211F',
      surfaceRaised: '#1E2C2A',
      ink: '#0B1917',
      accent: '#7FC9B9',
      border: '#283B37',
      selectedSurface: 'rgba(127,201,185,0.17)',
      selectedBorder: 'rgba(127,201,185,0.56)',
      ambientTint: 'rgba(127,201,185,0.12)',
      headerTint: 'rgba(127,201,185,0.07)',
      noticeText: '#D7EFEA',
    },
    light: {
      background: '#EFF7F5',
      surface: '#FFFFFF',
      surfaceRaised: '#E0EFEC',
      ink: '#FFFFFF',
      accent: '#1E7D6A',
      border: '#C7DFDA',
      selectedSurface: 'rgba(30,125,106,0.12)',
      selectedBorder: 'rgba(30,125,106,0.45)',
      ambientTint: 'rgba(30,125,106,0.09)',
      headerTint: 'rgba(30,125,106,0.05)',
      noticeText: '#13443B',
    },
  },
};

export function getPlayerThemePalette(
  playerTheme: PlayerThemeId,
  mode: ThemeMode,
): PlayerThemeColors {
  const base = THEME_COLORS[mode];
  const spec = PLAYER_THEME_SPECS[playerTheme] ?? PLAYER_THEME_SPECS.lime;
  const variant = spec[mode];
  return {
    ...base,
    ...variant,
    dockSelectedText: variant.accent,
    sheet: variant.surface,
    swatch: spec.swatch,
    label: spec.label,
  };
}

export const THEME_COLORS: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: '#10110F',
    surface: '#191A17',
    surfaceRaised: '#20211D',
    ink: '#11130D',
    primaryText: '#F3F4EC',
    secondaryText: '#A5A79D',
    muted: '#74766E',
    accent: '#D6F36A',
    border: '#2A2B26',
    rowSurface: 'rgba(255,255,255,0.018)',
    controlSurface: 'rgba(255,255,255,0.045)',
    controlBorder: 'rgba(255,255,255,0.1)',
    selectedSurface: 'rgba(214,243,106,0.14)',
    selectedBorder: 'rgba(214,243,106,0.52)',
    glassTint: 'rgba(22,24,20,0.34)',
    glassHighlight: 'rgba(255,255,255,0.42)',
    dock: 'rgba(13,15,13,0.48)',
    dockBorder: 'rgba(255,255,255,0.13)',
    dockText: '#A5A79D',
    dockSelectedText: '#D6F36A',
    sheet: '#191B17',
    backdrop: 'rgba(0,0,0,0.64)',
    noticeText: '#E4E9D1',
    artworkOrb: 'rgba(255,255,255,0.22)',
    artworkNote: 'rgba(20,22,17,0.82)',
    error: '#F08D7E',
    errorSurface: '#3A211F',
  },
  light: {
    background: '#F5F5EF',
    surface: '#FFFFFF',
    surfaceRaised: '#E8E9E1',
    ink: '#FFFFFF',
    primaryText: '#20231B',
    secondaryText: '#56594F',
    muted: '#777A70',
    accent: '#63820D',
    border: '#D9DBD1',
    rowSurface: 'rgba(255,255,255,0.78)',
    controlSurface: 'rgba(32,35,27,0.045)',
    controlBorder: 'rgba(32,35,27,0.12)',
    selectedSurface: 'rgba(99,130,13,0.12)',
    selectedBorder: 'rgba(99,130,13,0.42)',
    glassTint: 'rgba(255,255,255,0.44)',
    glassHighlight: 'rgba(255,255,255,0.88)',
    dock: 'rgba(250,250,246,0.84)',
    dockBorder: 'rgba(32,35,27,0.12)',
    dockText: '#3E4137',
    dockSelectedText: '#405800',
    sheet: '#FFFFFF',
    backdrop: 'rgba(25,28,21,0.38)',
    noticeText: '#333A24',
    artworkOrb: 'rgba(255,255,255,0.38)',
    artworkNote: 'rgba(20,22,17,0.82)',
    error: '#B42318',
    errorSurface: '#FCE9E7',
  },
};
