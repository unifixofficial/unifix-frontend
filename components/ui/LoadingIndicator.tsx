import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';

export const LoadingIndicator = memo(function LoadingIndicator({
  label,
  size = 'small',
}: {
  label?: string;
  size?: 'small' | 'large';
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.wrap}>
      <ActivityIndicator size={size} color={colors.accent} />
      {!!label && <Text style={[styles.text, { color: colors.textSecondary }]}>{label}</Text>}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  text: {
    fontSize: 13,
    fontWeight: '500',
  },
});
