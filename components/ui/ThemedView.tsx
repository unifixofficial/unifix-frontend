import React, { memo } from 'react';
import { View, type ViewProps } from 'react-native';
import { useAppTheme, type ThemeColors } from '@/theme';

export interface ThemedViewProps extends ViewProps {
  surface?: keyof ThemeColors;
}

export const ThemedView = memo(function ThemedView({
  surface = 'bg',
  style,
  children,
  ...rest
}: ThemedViewProps) {
  const { colors } = useAppTheme();
  const backgroundColor = colors[surface] as string;
  return (
    <View style={[{ backgroundColor }, style]} {...rest}>
      {children}
    </View>
  );
});
