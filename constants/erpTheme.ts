import { useColorScheme } from '@/hooks/use-color-scheme';

export interface ErpPalette {
  isDark: boolean;
  bg: string;
  card: string;
  cardElevated: string;
  border: string;
  text: string;
  subtext: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  inputBg: string;
  inputBorder: string;
  progressTrack: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  good: string;
  goodSoft: string;
}

const LIGHT_PALETTE: ErpPalette = {
  isDark: false,
  bg: '#f8fafc',
  card: '#ffffff',
  cardElevated: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  subtext: '#64748b',
  muted: '#94a3b8',
  accent: '#16a34a',
  accentSoft: '#f0fdf4',
  accentBorder: '#bbf7d0',
  inputBg: '#f8fafc',
  inputBorder: '#e2e8f0',
  progressTrack: '#e2e8f0',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  warning: '#d97706',
  warningSoft: '#fef3c7',
  good: '#16a34a',
  goodSoft: '#dcfce7',
};

const DARK_PALETTE: ErpPalette = {
  isDark: true,
  bg: '#0b1220',
  card: '#111827',
  cardElevated: '#1e293b',
  border: '#1f2937',
  text: '#f8fafc',
  subtext: '#94a3b8',
  muted: '#64748b',
  accent: '#22c55e',
  accentSoft: 'rgba(34, 197, 94, 0.14)',
  accentBorder: 'rgba(34, 197, 94, 0.3)',
  inputBg: '#0f172a',
  inputBorder: '#334155',
  progressTrack: '#1f2937',
  danger: '#f87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#fbbf24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  good: '#4ade80',
  goodSoft: 'rgba(74, 222, 128, 0.14)',
};

export function useErpTheme(): ErpPalette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export function getAttendanceTone(percentage: number, palette: ErpPalette) {
  if (percentage >= 75) {
    return {
      color: palette.good,
      bg: palette.goodSoft,
      label: 'On Track',
    };
  }
  if (percentage >= 65) {
    return {
      color: palette.warning,
      bg: palette.warningSoft,
      label: 'Borderline',
    };
  }
  return {
    color: palette.danger,
    bg: palette.dangerSoft,
    label: 'Low',
  };
}
