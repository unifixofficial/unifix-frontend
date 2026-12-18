import React, { memo } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  type StyleProp,
  type TouchableOpacityProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

export interface ThemedButtonProps extends Omit<TouchableOpacityProps, 'style'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
}

export const ThemedButton = memo(function ThemedButton({
  label,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
  ...rest
}: ThemedButtonProps) {
  const { colors, theme } = useAppTheme();
  const isDisabled = disabled || loading;

  const bg =
    isDisabled && variant === 'primary'
      ? colors.disabledBg
      : variant === 'primary'
      ? colors.primary
      : variant === 'secondary'
      ? colors.surfaceSubtle
      : variant === 'danger'
      ? colors.dangerSoft
      : 'transparent';

  const borderColor =
    variant === 'outline'
      ? colors.border
      : variant === 'danger'
      ? colors.danger
      : variant === 'secondary'
      ? colors.borderSubtle
      : 'transparent';

  const textColor =
    isDisabled && variant === 'primary'
      ? colors.disabledText
      : variant === 'primary'
      ? colors.onPrimary
      : variant === 'danger'
      ? colors.danger
      : variant === 'ghost'
      ? colors.accent
      : colors.text;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={isDisabled}
      style={[
        styles.btn,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' || variant === 'danger' || variant === 'secondary' ? 1 : 0,
          borderRadius: theme.radii.md,
        },
        isDisabled && variant !== 'primary' && styles.disabled,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {!!icon && <Ionicons name={icon} size={17} color={textColor} />}
          <Text style={[styles.label, { color: textColor }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  btn: {
    minHeight: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.55,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
});
