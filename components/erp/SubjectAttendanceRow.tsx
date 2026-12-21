import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useAppTheme } from '@/theme';

export interface SubjectAttendanceItem {
  code: string;
  name: string;
  faculty?: string | null;
  type?: 'theory' | 'practical' | string;
  attended: number;
  conducted: number;
  percentage: number;
}

export function inferSubjectType(item: SubjectAttendanceItem): 'theory' | 'practical' {
  const lower = `${item.type || ''} ${item.name || ''}`.toLowerCase();
  if (lower.includes('lab') || lower.includes('practical') || lower.includes('workshop')) {
    return 'practical';
  }
  return 'theory';
}

export const SubjectAttendanceRow = memo(function SubjectAttendanceRow({
  item,
  isLast,
  onPress,
}: {
  item: SubjectAttendanceItem;
  isLast: boolean;
  onPress: (item: SubjectAttendanceItem) => void;
}) {
  const { colors } = useAppTheme();
  const absent = Math.max(0, item.conducted - item.attended);
  const pct = item.conducted > 0 ? item.percentage : 0;
  const toneColor =
    pct >= 75 ? colors.success : pct >= 65 ? colors.warning : colors.danger;
  const kind = inferSubjectType(item);

  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      activeOpacity={0.72}
      style={[
        styles.row,
        !isLast && { borderBottomWidth: 1, borderBottomColor: colors.dividerLight },
      ]}
      accessibilityRole="button"
    >
      <View style={styles.top}>
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {[item.code, item.faculty].filter(Boolean).join(' · ') || 'Registered course'}
          </Text>
        </View>
        <View style={styles.right}>
          <Text style={[styles.pct, { color: toneColor }]}>{pct.toFixed(2)}%</Text>
          <AppIcon name="calendar-outline" size={16} color={colors.textTertiary} />
        </View>
      </View>

      <View style={[styles.barTrack, { backgroundColor: colors.surfaceSubtle }]}>
        <View
          style={[
            styles.barFill,
            {
              width: `${Math.max(0, Math.min(100, pct))}%`,
              backgroundColor: toneColor,
            },
          ]}
        />
      </View>

      <View style={styles.meta}>
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
          {item.attended} present · {absent} absent · {item.conducted} total
        </Text>
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
          {kind === 'practical' ? 'Lab' : 'Theory'}
        </Text>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  row: {
    paddingVertical: 15,
    gap: 8,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  sub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  pct: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 4,
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 99,
  },
  meta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
