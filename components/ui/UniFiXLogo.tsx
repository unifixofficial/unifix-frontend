import React, { memo } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { useAppTheme } from '@/theme';

const LIGHT_LOGO = require('@/assets/images/logo.png');
const LIGHT_SPLASH_LOGO = require('@/assets/1.png');
const DARK_LOGO = require('@/assets/images/logo-dark.png');

export interface UniFiXLogoProps {
  size?: number;
  variant?: 'default' | 'splash';
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/**
 * Centralized theme-aware UniFiX logo.
 * Automatically resolves light/dark/system preference via `useAppTheme`.
 */
export const UniFiXLogo = memo(function UniFiXLogo({
  size = 84,
  variant = 'default',
  style,
  accessibilityLabel = 'UniFiX',
}: UniFiXLogoProps) {
  const { isDark } = useAppTheme();
  const source = isDark
    ? DARK_LOGO
    : variant === 'splash'
    ? LIGHT_SPLASH_LOGO
    : LIGHT_LOGO;

  return (
    <Image
      source={source}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
});
