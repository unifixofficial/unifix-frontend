import React, { memo } from 'react';
import { Text, type TextProps } from 'react-native';
import { useAppTheme, type ThemeColors } from '@/theme';

export type TextVariant =
  | 'hero'
  | 'titleLg'
  | 'titleMd'
  | 'titleSm'
  | 'body'
  | 'bodyMedium'
  | 'label'
  | 'caption'
  | 'micro';

export interface ThemedTextProps extends TextProps {
  variant?: TextVariant;
  colorKey?: keyof ThemeColors;
  color?: string;
}

export const ThemedText = memo(function ThemedText({
  variant = 'body',
  colorKey = 'text',
  color,
  style,
  children,
  ...rest
}: ThemedTextProps) {
  const { theme, colors } = useAppTheme();
  const tokenStyle = theme.typography[variant];
  const resolvedColor = color ?? (colors[colorKey] as string);

  return (
    <Text style={[tokenStyle, { color: resolvedColor }, style]} {...rest}>
      {children}
    </Text>
  );
});
