import { Platform } from 'react-native';
import { DARK_COLORS, LIGHT_COLORS } from '@/theme';

export const Colors = {
  light: {
    text: LIGHT_COLORS.text,
    background: LIGHT_COLORS.bg,
    tint: LIGHT_COLORS.accent,
    icon: LIGHT_COLORS.icon,
    tabIconDefault: LIGHT_COLORS.muted,
    tabIconSelected: LIGHT_COLORS.accent,
  },
  dark: {
    text: DARK_COLORS.text,
    background: DARK_COLORS.bg,
    tint: DARK_COLORS.accent,
    icon: DARK_COLORS.icon,
    tabIconDefault: DARK_COLORS.muted,
    tabIconSelected: DARK_COLORS.accent,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
