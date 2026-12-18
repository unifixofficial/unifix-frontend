import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useErpTheme } from '@/constants/erpTheme';

interface ErpHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  rightAction?: {
    label?: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    tone?: 'default' | 'danger';
    accessibilityLabel?: string;
  };
}

export const ErpHeader = memo(function ErpHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: ErpHeaderProps) {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();

  const isDanger = rightAction?.tone === 'danger';
  const actionColor = isDanger ? palette.danger : palette.text;

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top + 8,
          backgroundColor: palette.card,
          borderBottomColor: palette.border,
        },
      ]}
    >
      <TouchableOpacity
        style={[
          styles.iconBtn,
          { backgroundColor: palette.inputBg, borderColor: palette.border },
        ]}
        onPress={onBack}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="arrow-back" size={20} color={palette.text} />
      </TouchableOpacity>

      <View style={styles.center}>
        <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={[styles.subtitle, { color: palette.subtext }]} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      {rightAction ? (
        <TouchableOpacity
          style={[
            rightAction.label ? styles.labeledBtn : styles.iconBtn,
            {
              backgroundColor: isDanger ? palette.dangerSoft : palette.inputBg,
              borderColor: isDanger ? palette.danger : palette.border,
            },
          ]}
          onPress={rightAction.onPress}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={rightAction.accessibilityLabel || rightAction.label || 'Action'}
        >
          <Ionicons name={rightAction.icon} size={17} color={actionColor} />
          {!!rightAction.label && (
            <Text style={[styles.rightLabel, { color: actionColor }]}>
              {rightAction.label}
            </Text>
          )}
        </TouchableOpacity>
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labeledBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  center: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  rightLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  spacer: {
    width: 44,
  },
});
