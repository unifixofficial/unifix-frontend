import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';

export interface SettingsRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  label: string;
  subtitle?: string;
  valueText?: string;
  onPress?: () => void;
  rightSlot?: React.ReactNode;
  showDivider?: boolean;
  danger?: boolean;
}

export const SettingsRow = memo(function SettingsRow({
  icon,
  iconColor,
  label,
  subtitle,
  valueText,
  onPress,
  rightSlot,
  showDivider = true,
  danger = false,
}: SettingsRowProps) {
  const { colors } = useAppTheme();
  const tint = danger ? colors.danger : iconColor ?? colors.accent;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.75}
      style={[
        styles.row,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.dividerLight },
      ]}
    >
      <View
        style={[
          styles.iconBox,
          { backgroundColor: danger ? colors.dangerSoft : `${tint}18` },
        ]}
      >
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={styles.copy}>
        <Text
          style={[styles.label, { color: danger ? colors.danger : colors.text }]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {!!subtitle && (
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {rightSlot ?? (
        <View style={styles.trailing}>
          {!!valueText && (
            <Text style={[styles.valueText, { color: colors.textSecondary }]}>
              {valueText}
            </Text>
          )}
          {onPress && <Ionicons name="chevron-forward" size={16} color={colors.muted} />}
        </View>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 54,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  sub: {
    fontSize: 12,
    marginTop: 2,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  valueText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
