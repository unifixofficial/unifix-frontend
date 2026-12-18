import { Platform, type StatusBarStyle } from 'react-native';

export type AppearanceMode = 'light' | 'dark' | 'system';
export type ResolvedScheme = 'light' | 'dark';

export interface ThemeColors {
  isDark: boolean;
  // Backgrounds & Surfaces
  bg: string;
  bgSubtle: string;
  surface: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  card: string;
  cardElevated: string;
  sheetBg: string;
  modalBg: string;
  backdrop: string;
  modalBackdrop: string;
  overlay: string;
  surfaceAlt: string;
  surfaceMuted: string;
  shadow: string;
  shadowColor: string;

  // Text
  text: string;
  textSecondary: string;
  textTertiary: string;
  textMuted: string;
  subtext: string;
  muted: string;
  onPrimary: string;
  textOnAccent: string;
  white: string;

  // Borders & Dividers
  border: string;
  borderSubtle: string;
  divider: string;
  dividerLight: string;

  // Brand Primary & Accent
  primary: string;
  primaryHover: string;
  primarySoft: string;
  primarySoftBg: string;
  primaryBorder: string;
  secondary: string;
  secondarySoft: string;
  accent: string;
  accentSoft: string;
  accentSoftBg: string;
  accentBorder: string;

  // Semantic
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  warningText: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  dangerText: string;
  info: string;
  infoSoft: string;
  infoBorder: string;
  infoText: string;
  purple: string;
  purpleSoft: string;
  unavailable: string;
  good: string;
  goodSoft: string;

  // Inputs, Tracks & Navigation
  inputBg: string;
  inputBorder: string;
  inputPlaceholder: string;
  progressTrack: string;
  icon: string;
  headerBg: string;
  headerBorder: string;
  tabBarBg: string;
  tabBarBorder: string;
  navBarBg: string;

  // Digital Student Identity Card
  idBg: string;
  idSurface: string;
  idText: string;
  idMuted: string;
  idBorder: string;
  idAccent: string;
}

export interface AppTheme {
  scheme: ResolvedScheme;
  isDark: boolean;
  statusBarStyle: StatusBarStyle;
  colors: ThemeColors;
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
  };
  radii: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    pill: number;
  };
  typography: {
    hero: { fontSize: number; fontWeight: '800'; letterSpacing: number };
    titleLg: { fontSize: number; fontWeight: '800'; letterSpacing: number };
    titleMd: { fontSize: number; fontWeight: '700'; letterSpacing: number };
    titleSm: { fontSize: number; fontWeight: '700'; letterSpacing: number };
    body: { fontSize: number; fontWeight: '400'; lineHeight: number };
    bodyMedium: { fontSize: number; fontWeight: '500'; lineHeight: number };
    label: { fontSize: number; fontWeight: '600' };
    caption: { fontSize: number; fontWeight: '500' };
    micro: { fontSize: number; fontWeight: '600'; letterSpacing: number };
  };
  cardShadow: object;
}

const SHARED_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

const SHARED_RADII = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 999,
} as const;

const SHARED_TYPOGRAPHY = {
  hero: { fontSize: 44, fontWeight: '800' as const, letterSpacing: -1.4 },
  titleLg: { fontSize: 22, fontWeight: '800' as const, letterSpacing: -0.4 },
  titleMd: { fontSize: 18, fontWeight: '700' as const, letterSpacing: -0.25 },
  titleSm: { fontSize: 15, fontWeight: '700' as const, letterSpacing: -0.15 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20 },
  label: { fontSize: 12.5, fontWeight: '600' as const },
  caption: { fontSize: 11.5, fontWeight: '500' as const },
  micro: { fontSize: 10, fontWeight: '600' as const, letterSpacing: 0.5 },
};

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#F8FAFC',
  bgSubtle: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
  surfaceElevated: '#FFFFFF',
  card: '#FFFFFF',
  cardElevated: '#FFFFFF',
  sheetBg: '#FFFFFF',
  modalBg: '#FFFFFF',
  backdrop: 'rgba(15, 23, 42, 0.48)',
  modalBackdrop: 'rgba(15, 23, 42, 0.48)',
  overlay: 'rgba(15, 23, 42, 0.48)',
  surfaceAlt: '#F1F5F9',
  surfaceMuted: '#F1F5F9',
  shadow: '#000000',
  shadowColor: '#000000',

  text: '#0F172A',
  textSecondary: '#64748B',
  textTertiary: '#94A3B8',
  textMuted: '#94A3B8',
  subtext: '#64748B',
  muted: '#94A3B8',
  onPrimary: '#FFFFFF',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  border: '#E2E8F0',
  borderSubtle: '#EEF2F6',
  divider: '#E2E8F0',
  dividerLight: '#F1F5F9',

  primary: '#16A34A',
  primaryHover: '#15803D',
  primarySoft: '#DCFCE7',
  primarySoftBg: 'rgba(22, 163, 74, 0.08)',
  primaryBorder: 'rgba(22, 163, 74, 0.24)',
  secondary: '#2563EB',
  secondarySoft: 'rgba(37, 99, 235, 0.1)',
  accent: '#16A34A',
  accentSoft: '#DCFCE7',
  accentSoftBg: 'rgba(22, 163, 74, 0.08)',
  accentBorder: 'rgba(22, 163, 74, 0.24)',

  success: '#16A34A',
  successSoft: 'rgba(22, 163, 74, 0.1)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.11)',
  warningBorder: 'rgba(217, 119, 6, 0.28)',
  warningText: '#92400E',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.1)',
  dangerBorder: 'rgba(220, 38, 38, 0.28)',
  dangerText: '#991B1B',
  info: '#2563EB',
  infoSoft: 'rgba(37, 99, 235, 0.1)',
  infoBorder: 'rgba(37, 99, 235, 0.28)',
  infoText: '#1E40AF',
  purple: '#7C3AED',
  purpleSoft: 'rgba(124, 58, 237, 0.12)',
  unavailable: '#94A3B8',
  good: '#16A34A',
  goodSoft: '#DCFCE7',

  inputBg: '#F8FAFC',
  inputBorder: '#E2E8F0',
  inputPlaceholder: '#94A3B8',
  progressTrack: '#E2E8F0',
  icon: '#334155',
  headerBg: '#FFFFFF',
  headerBorder: '#E2E8F0',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
  navBarBg: '#FFFFFF',

  idBg: '#0F172A',
  idSurface: '#1E293B',
  idText: '#F8FAFC',
  idMuted: '#94A3B8',
  idBorder: 'rgba(255, 255, 255, 0.1)',
  idAccent: '#4ADE80',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#0B1120',
  bgSubtle: '#0F172A',
  surface: '#131C2B',
  surfaceSubtle: '#1A2538',
  surfaceElevated: '#172235',
  card: '#131C2B',
  cardElevated: '#172235',
  sheetBg: '#111827',
  modalBg: '#131C2B',
  backdrop: 'rgba(0, 0, 0, 0.68)',
  modalBackdrop: 'rgba(0, 0, 0, 0.68)',
  overlay: 'rgba(0, 0, 0, 0.68)',
  surfaceAlt: '#1A2538',
  surfaceMuted: '#1A2538',
  shadow: '#000000',
  shadowColor: '#000000',

  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textTertiary: '#64748B',
  textMuted: '#64748B',
  subtext: '#94A3B8',
  muted: '#64748B',
  onPrimary: '#052E16',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  border: '#243044',
  borderSubtle: '#1C273A',
  divider: '#1E293B',
  dividerLight: '#162033',

  primary: '#22C55E',
  primaryHover: '#16A34A',
  primarySoft: 'rgba(74, 222, 128, 0.15)',
  primarySoftBg: 'rgba(74, 222, 128, 0.1)',
  primaryBorder: 'rgba(74, 222, 128, 0.25)',
  secondary: '#60A5FA',
  secondarySoft: 'rgba(96, 165, 250, 0.14)',
  accent: '#4ADE80',
  accentSoft: 'rgba(74, 222, 128, 0.14)',
  accentSoftBg: 'rgba(74, 222, 128, 0.1)',
  accentBorder: 'rgba(74, 222, 128, 0.25)',

  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  warningBorder: 'rgba(251, 191, 36, 0.3)',
  warningText: '#FDE68A',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  dangerBorder: 'rgba(248, 113, 113, 0.3)',
  dangerText: '#FCA5A5',
  info: '#60A5FA',
  infoSoft: 'rgba(96, 165, 250, 0.14)',
  infoBorder: 'rgba(96, 165, 250, 0.3)',
  infoText: '#93C5FD',
  purple: '#A78BFA',
  purpleSoft: 'rgba(167, 139, 250, 0.14)',
  unavailable: '#475569',
  good: '#4ADE80',
  goodSoft: 'rgba(74, 222, 128, 0.14)',

  inputBg: '#0F172A',
  inputBorder: '#243044',
  inputPlaceholder: '#64748B',
  progressTrack: '#1E293B',
  icon: '#CBD5E1',
  headerBg: '#111827',
  headerBorder: '#1E293B',
  tabBarBg: '#111827',
  tabBarBorder: '#1E293B',
  navBarBg: '#0B1120',

  idBg: '#152236',
  idSurface: '#1E2F47',
  idText: '#F8FAFC',
  idMuted: '#94A3B8',
  idBorder: 'rgba(74, 222, 128, 0.18)',
  idAccent: '#4ADE80',
};

export const LIGHT_THEME: AppTheme = {
  scheme: 'light',
  isDark: false,
  statusBarStyle: 'dark-content',
  colors: LIGHT_COLORS,
  spacing: { ...SHARED_SPACING },
  radii: { ...SHARED_RADII },
  typography: SHARED_TYPOGRAPHY,
  cardShadow: Platform.select({
    ios: { shadowColor: '#0F172A', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
    android: { elevation: 1 },
    default: {},
  }) || {},
};

export const DARK_THEME: AppTheme = {
  scheme: 'dark',
  isDark: true,
  statusBarStyle: 'light-content',
  colors: DARK_COLORS,
  spacing: { ...SHARED_SPACING },
  radii: { ...SHARED_RADII },
  typography: SHARED_TYPOGRAPHY,
  cardShadow: Platform.select({
    ios: { shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } },
    android: { elevation: 2 },
    default: {},
  }) || {},
};
