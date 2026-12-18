import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SectionHeader } from '@/components/ui';
import { useAppTheme } from '@/theme';

export type QuickActionKey =
  | 'attendance'
  | 'results'
  | 'assignments'
  | 'timetable'
  | 'internalMarks'
  | 'subjects'
  | 'fees'
  | 'hallTickets';

export interface QuickActionItem {
  key: QuickActionKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  { key: 'attendance', label: 'Attendance', icon: 'calendar-outline' },
  { key: 'results', label: 'Results', icon: 'ribbon-outline' },
  { key: 'assignments', label: 'Assignments', icon: 'document-text-outline' },
  { key: 'timetable', label: 'Timetable', icon: 'time-outline' },
  { key: 'internalMarks', label: 'Internal Marks', icon: 'bar-chart-outline' },
  { key: 'subjects', label: 'Subjects', icon: 'book-outline' },
  { key: 'fees', label: 'Fee Details', icon: 'receipt-outline' },
  { key: 'hallTickets', label: 'Hall Tickets', icon: 'ticket-outline' },
];

export const AcademicQuickActions = memo(function AcademicQuickActions({
  onAction,
  onViewAllServices,
}: {
  onAction: (key: QuickActionKey) => void;
  onViewAllServices: () => void;
}) {
  const { colors, theme } = useAppTheme();
  const { width } = useWindowDimensions();
  const cols = width < 340 ? 3 : 4;

  return (
    <View>
      <SectionHeader
        title="Quick Actions"
        actionLabel="View all services"
        onActionPress={onViewAllServices}
      />
      <View style={styles.grid}>
        {QUICK_ACTIONS.map((item) => (
          <TouchableOpacity
            key={item.key}
            onPress={() => onAction(item.key)}
            activeOpacity={0.78}
            style={[
              styles.tile,
              {
                width: `${(100 - (cols - 1) * 2.4) / cols}%`,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: theme.radii.md,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.accentSoftBg }]}>
              <Ionicons name={item.icon} size={18} color={colors.accent} />
            </View>
            <Text style={[styles.label, { color: colors.text }]} numberOfLines={2}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  tile: {
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 7,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 13,
  },
});
