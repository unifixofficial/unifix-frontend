import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { AttendanceProgress, computeAttendanceRecovery } from './AttendanceProgress';
import { SemesterSelector, type TermOption } from './SemesterSelector';

export interface AttendanceSummaryProps {
  percentage: number | null;
  attended: number;
  conducted: number;
  terms?: TermOption[];
  selectedTermId?: string;
  semesterLabel?: string | null;
  onSelectTerm?: (term: TermOption) => void;
  onOpenDetail: () => void;
}

export const AttendanceSummary = memo(function AttendanceSummary({
  percentage,
  attended,
  conducted,
  terms = [],
  selectedTermId,
  semesterLabel,
  onSelectTerm,
  onOpenDetail,
}: AttendanceSummaryProps) {
  const { colors, theme } = useAppTheme();
  const pct = percentage ?? (conducted > 0 ? (attended / conducted) * 100 : 0);
  const absent = Math.max(0, conducted - attended);
  const rec = computeAttendanceRecovery(attended, conducted);

  const toneColor =
    rec.tier === 'ok'
      ? colors.success
      : rec.tier === 'warn'
      ? colors.warning
      : colors.danger;
  const toneBg =
    rec.tier === 'ok'
      ? colors.successSoft
      : rec.tier === 'warn'
      ? colors.warningSoft
      : colors.dangerSoft;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: theme.radii.lg,
        },
        theme.cardShadow,
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Overall Attendance</Text>
        {onSelectTerm && (
          <SemesterSelector
            terms={terms}
            selectedTermId={selectedTermId}
            fallbackLabel={semesterLabel}
            onSelectTerm={onSelectTerm}
          />
        )}
      </View>

      <View style={styles.mainRow}>
        <View style={styles.pctWrap}>
          <Text style={[styles.pctText, { color: toneColor }]}>
            {percentage !== null || conducted > 0 ? `${pct.toFixed(2)}%` : '—'}
          </Text>
          <View style={[styles.statusPill, { backgroundColor: toneBg }]}>
            <Ionicons
              name={rec.tier === 'ok' ? 'checkmark-circle' : 'alert-circle'}
              size={12}
              color={toneColor}
            />
            <Text style={[styles.statusText, { color: toneColor }]}>{rec.statusLabel}</Text>
          </View>
        </View>

        <View style={styles.statsGroup}>
          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.statVal, { color: colors.success }]}>{attended}</Text>
            <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Present</Text>
          </View>
          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.statVal, { color: colors.danger }]}>{absent}</Text>
            <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Absent</Text>
          </View>
          <View
            style={[
              styles.statBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.statVal, { color: colors.text }]}>{conducted}</Text>
            <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Total</Text>
          </View>
        </View>
      </View>

      <AttendanceProgress percentage={pct} attended={attended} conducted={conducted} />

      <TouchableOpacity
        onPress={onOpenDetail}
        activeOpacity={0.78}
        style={[
          styles.footerBtn,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}
        accessibilityRole="button"
      >
        <Text style={[styles.footerBtnText, { color: colors.text }]}>
          View detailed attendance
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  pctWrap: {
    gap: 6,
    flexShrink: 1,
  },
  pctText: {
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 34,
    fontVariant: ['tabular-nums'],
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  statBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    minWidth: 50,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    fontSize: 9.5,
    fontWeight: '500',
    marginTop: 2,
  },
  footerBtn: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
