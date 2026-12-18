import React, { memo } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

const ORIGINAL_LOGO = require('@/assets/images/logo.png');
const ORIGINAL_SPLASH_LOGO = require('@/assets/1.png');

export interface UniFiXLogoProps {
  size?: number;
  variant?: 'default' | 'splash';
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/**
 * Reusable UniFiX logo component rendering the original logo asset in both
 * light and dark modes.
 */
export const UniFiXLogo = memo(function UniFiXLogo({
  size = 84,
  variant = 'default',
  style,
  accessibilityLabel = 'UniFiX',
}: UniFiXLogoProps) {
  return (
    <Image
      source={variant === 'splash' ? ORIGINAL_SPLASH_LOGO : ORIGINAL_LOGO}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel={accessibilityLabel}
    />
  );
});
