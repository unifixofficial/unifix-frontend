import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type AppearanceMode, useAppTheme } from '@/theme';

const OPTIONS: {
  mode: AppearanceMode;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    mode: 'light',
    title: 'Light',
    description: 'Bright high-contrast surfaces for daytime readability',
    icon: 'sunny-outline',
  },
  {
    mode: 'dark',
    title: 'Dark',
    description: 'Refined neutral charcoal surfaces for low-light comfort',
    icon: 'moon-outline',
  },
  {
    mode: 'system',
    title: 'System Default',
    description: 'Automatically matches your device display settings',
    icon: 'phone-portrait-outline',
  },
];

export const ThemeSelection = memo(function ThemeSelection() {
  const { mode, setMode, colors, resolvedScheme } = useAppTheme();

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {OPTIONS.map((opt, idx) => {
          const selected = mode === opt.mode;
          return (
            <TouchableOpacity
              key={opt.mode}
              onPress={() => setMode(opt.mode)}
              activeOpacity={0.78}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[
                styles.row,
                idx < OPTIONS.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.dividerLight,
                },
                selected && { backgroundColor: colors.accentSoftBg },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                  },
                ]}
              >
                <Ionicons
                  name={opt.icon}
                  size={19}
                  color={selected ? colors.accent : colors.textSecondary}
                />
              </View>
              <View style={styles.copy}>
                <Text style={[styles.title, { color: colors.text }]}>{opt.title}</Text>
                <Text style={[styles.desc, { color: colors.textSecondary }]}>
                  {opt.description}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  {
                    borderColor: selected ? colors.accent : colors.border,
                    backgroundColor: selected ? colors.accent : 'transparent',
                  },
                ]}
              >
                {selected && <Ionicons name="checkmark" size={13} color={colors.onPrimary} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        style={[
          styles.noteBox,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
        ]}
      >
        <Ionicons name="color-palette-outline" size={16} color={colors.accent} />
        <Text style={[styles.noteText, { color: colors.textSecondary }]}>
          Active theme: <Text style={{ color: colors.text, fontWeight: '700' }}>{resolvedScheme === 'dark' ? 'Dark' : 'Light'}</Text>. Applied across UniFiX and the Student ERP portal.
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 15,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  desc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  noteText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
});
