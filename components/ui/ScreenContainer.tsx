import React, { memo } from 'react';
import { StatusBar, StyleSheet, View, type ViewProps } from 'react-native';
import { useAppTheme } from '@/theme';

export interface ScreenContainerProps extends ViewProps {
  statusBarColor?: string;
}

export const ScreenContainer = memo(function ScreenContainer({
  statusBarColor,
  style,
  children,
  ...rest
}: ScreenContainerProps) {
  const { theme, colors } = useAppTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }, style]} {...rest}>
      <StatusBar
        barStyle={theme.statusBarStyle}
        backgroundColor={statusBarColor ?? colors.bg}
      />
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
});
