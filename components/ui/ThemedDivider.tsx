import React, { memo } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useAppTheme } from '@/theme';

export const ThemedDivider = memo(function ThemedDivider({
  subtle = false,
  style,
}: { subtle?: boolean } & Pick<ViewProps, 'style'>) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.line,
        { backgroundColor: subtle ? colors.dividerLight : colors.divider },
        style,
      ]}
    />
  );
});

const styles = StyleSheet.create({
  line: { height: 1, width: '100%' },
});
