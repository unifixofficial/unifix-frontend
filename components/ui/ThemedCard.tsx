import React, { memo } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useAppTheme } from '@/theme';

export interface ThemedCardProps extends ViewProps {
  elevated?: boolean;
  padding?: number;
}

export const ThemedCard = memo(function ThemedCard({
  elevated = false,
  padding = 16,
  style,
  children,
  ...rest
}: ThemedCardProps) {
  const { theme, colors } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
          borderColor: colors.isDark ? colors.borderSubtle : colors.border,
          borderRadius: theme.radii.lg,
          padding,
        },
        theme.cardShadow,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
});
