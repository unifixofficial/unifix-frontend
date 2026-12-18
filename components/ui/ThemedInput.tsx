import React, { memo } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';

export interface ThemedInputProps extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  errorText?: string;
}

export const ThemedInput = memo(function ThemedInput({
  label,
  icon,
  rightElement,
  containerStyle,
  errorText,
  style,
  ...rest
}: ThemedInputProps) {
  const { colors, theme, resolvedScheme } = useAppTheme();

  return (
    <View style={containerStyle}>
      {!!label && <Text style={[styles.label, { color: colors.text }]}>{label}</Text>}
      <View
        style={[
          styles.wrap,
          {
            backgroundColor: colors.inputBg,
            borderColor: errorText ? colors.danger : colors.inputBorder,
            borderRadius: theme.radii.md,
          },
        ]}
      >
        {!!icon && (
          <Ionicons name={icon} size={18} color={colors.muted} style={styles.leftIcon} />
        )}
        <TextInput
          placeholderTextColor={colors.inputPlaceholder}
          keyboardAppearance={resolvedScheme}
          style={[styles.input, { color: colors.text }, style]}
          {...rest}
        />
        {rightElement}
      </View>
      {!!errorText && (
        <Text style={[styles.errText, { color: colors.danger }]}>{errorText}</Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  wrap: {
    minHeight: 46,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  leftIcon: {
    marginRight: 9,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 10,
  },
  errText: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
});
