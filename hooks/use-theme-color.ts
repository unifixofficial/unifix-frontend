import { DARK_COLORS, LIGHT_COLORS, useAppTheme } from '@/theme';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: 'text' | 'bg' | 'surface' | 'accent' | 'icon' | 'background' | 'tint'
) {
  const { resolvedScheme, colors } = useAppTheme();
  const colorFromProps = props[resolvedScheme];
  if (colorFromProps) {
    return colorFromProps;
  }
  if (colorName === 'background') return colors.bg;
  if (colorName === 'tint') return colors.accent;
  return (resolvedScheme === 'dark' ? DARK_COLORS : LIGHT_COLORS)[colorName];
}
