import React, { memo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedBottomSheet } from '@/components/ui';
import { useAppTheme } from '@/theme';

export interface TermOption {
  termId: string;
  name: string;
  isCurrent?: boolean;
  startDate?: string | null;
  endDate?: string | null;
}

export interface SemesterSelectorProps {
  terms: TermOption[];
  selectedTermId?: string;
  fallbackLabel?: string | null;
  onSelectTerm: (term: TermOption) => void;
}

export const SemesterSelector = memo(function SemesterSelector({
  terms,
  selectedTermId,
  fallbackLabel,
  onSelectTerm,
}: SemesterSelectorProps) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);

  const selected =
    terms.find((t) => t.termId === selectedTermId) ||
    terms.find((t) => t.isCurrent) ||
    terms[0];

  const label = selected?.name || fallbackLabel || 'Current Sem';
  const canSwitch = terms.length > 1;

  return (
    <>
      <TouchableOpacity
        disabled={!canSwitch}
        onPress={() => setOpen(true)}
        activeOpacity={0.78}
        style={[
          styles.pill,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Select semester"
      >
        <Text style={[styles.pillText, { color: colors.text }]} numberOfLines={1}>
          {label}
        </Text>
        {canSwitch && <Ionicons name="chevron-down" size={13} color={colors.textSecondary} />}
      </TouchableOpacity>

      <ThemedBottomSheet
        visible={open}
        title="Select Semester"
        subtitle="Switch semester academic records"
        onClose={() => setOpen(false)}
      >
        <View style={{ gap: 8 }}>
          {terms.map((t) => {
            const active = t.termId === selected?.termId;
            return (
              <TouchableOpacity
                key={t.termId}
                onPress={() => {
                  setOpen(false);
                  if (t.termId !== selected?.termId) {
                    onSelectTerm(t);
                  }
                }}
                activeOpacity={0.78}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: active ? colors.accentSoftBg : colors.surfaceSubtle,
                    borderColor: active ? colors.accentBorder : colors.borderSubtle,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optionTitle, { color: colors.text }]}>{t.name}</Text>
                  {t.isCurrent && (
                    <Text style={[styles.currentTag, { color: colors.accent }]}>
                      Current Semester
                    </Text>
                  )}
                </View>
                {active && <Ionicons name="checkmark-circle" size={19} color={colors.accent} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </ThemedBottomSheet>
    </>
  );
});

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 140,
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  currentTag: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
});
