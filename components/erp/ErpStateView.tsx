import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useErpTheme } from '@/constants/erpTheme';

interface ErpStateViewProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  tone?: 'neutral' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

export const ErpStateView = memo(function ErpStateView({
  icon,
  title,
  message,
  tone = 'neutral',
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
}: ErpStateViewProps) {
  const palette = useErpTheme();
  const isError = tone === 'error';

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: isError ? palette.dangerSoft : palette.accentSoft },
        ]}
      >
        <Ionicons
          name={icon}
          size={28}
          color={isError ? palette.danger : palette.accent}
        />
      </View>
      <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.message, { color: palette.subtext }]}>{message}</Text>

      {(actionLabel || secondaryLabel) && (
        <View style={styles.actions}>
          {actionLabel && onAction && (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
              onPress={onAction}
              activeOpacity={0.85}
            >
              <Text style={[styles.primaryText, { color: palette.onPrimary }]}>{actionLabel}</Text>
            </TouchableOpacity>
          )}
          {secondaryLabel && onSecondaryAction && (
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}
              onPress={onSecondaryAction}
              activeOpacity={0.85}
            >
              <Text style={[styles.secondaryText, { color: palette.text }]}>
                {secondaryLabel}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginTop: 8,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 5,
    maxWidth: 320,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
