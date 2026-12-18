import { useAppTheme, type ThemeColors } from '@/theme';

export type ErpPalette = ThemeColors;

export function useErpTheme(): ErpPalette {
  const { colors } = useAppTheme();
  return colors;
}

export function getAttendanceTone(percentage: number, palette: ErpPalette) {
  if (percentage >= 75) {
    return {
      color: palette.success,
      bg: palette.successSoft,
      label: 'On track',
    };
  }
  if (percentage >= 65) {
    return {
      color: palette.warning,
      bg: palette.warningSoft,
      label: 'Below 75%',
    };
  }
  return {
    color: palette.danger,
    bg: palette.dangerSoft,
    label: 'Critical',
  };
}
