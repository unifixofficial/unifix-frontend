import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedBottomSheet } from '@/components/ui';
import { useAppTheme } from '@/theme';
import { computeAttendanceRecovery } from './AttendanceProgress';
import type { SubjectAttendanceItem } from './SubjectAttendanceRow';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const SubjectAttendanceCalendar = memo(function SubjectAttendanceCalendar({
  subject,
  onClose,
}: {
  subject: SubjectAttendanceItem | null;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [now] = useState(() => new Date());
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [selectedDay, setSelectedDay] = useState<number>(now.getDate());

  const { leadingBlanks, daysInMonth } = useMemo(() => {
    const first = new Date(year, month, 1);
    const monOffset = (first.getDay() + 6) % 7; // Monday = 0
    const count = new Date(year, month + 1, 0).getDate();
    return { leadingBlanks: monOffset, daysInMonth: count };
  }, [month, year]);

  const shiftMonth = (delta: number) => {
    const next = month + delta;
    if (next < 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else if (next > 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth(next);
    }
  };

  if (!subject) return null;

  const pct = subject.conducted > 0 ? subject.percentage : 0;
  const absent = Math.max(0, subject.conducted - subject.attended);
  const recovery = computeAttendanceRecovery(subject.attended, subject.conducted);
  const cells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <ThemedBottomSheet
      visible={Boolean(subject)}
      title={subject.name}
      subtitle={`${[subject.code, subject.faculty].filter(Boolean).join(' · ')} · ${pct.toFixed(2)}%`}
      onClose={onClose}
    >
      <View>
        <View style={styles.calHead}>
          <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.calNavBtn}>
            <Ionicons name="chevron-back" size={17} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.calMonth, { color: colors.text }]}>
            {MONTH_NAMES[month]} {year}
          </Text>
          <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.calNavBtn}>
            <Ionicons name="chevron-forward" size={17} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.summaryRow}>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            <Text style={{ color: colors.success, fontWeight: '700' }}>{subject.attended}</Text> Present
          </Text>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            <Text style={{ color: colors.danger, fontWeight: '700' }}>{absent}</Text> Absent
          </Text>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{subject.conducted}</Text> Total
          </Text>
        </View>

        <View style={styles.gridRow}>
          {WEEKDAYS.map((w, idx) => (
            <Text key={idx} style={[styles.weekdayHdr, { color: colors.textTertiary }]}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.gridWrap}>
          {cells.map((day, idx) => {
            if (day === null) {
              return <View key={`e-${idx}`} style={styles.dayCell} />;
            }
            const isSelected = day === selectedDay;
            return (
              <TouchableOpacity
                key={day}
                onPress={() => setSelectedDay(day)}
                style={[
                  styles.dayCell,
                  styles.dayUnavail,
                  { borderColor: colors.divider },
                  isSelected && { borderColor: colors.accent, borderWidth: 1.8 },
                ]}
              >
                <Text style={[styles.dayText, { color: colors.textTertiary }]}>{day}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View
          style={[
            styles.detailBox,
            { backgroundColor: colors.bgSubtle, borderColor: colors.divider },
          ]}
        >
          <Text style={[styles.detailTitle, { color: colors.text }]}>
            {MONTH_NAMES[month].slice(0, 3)} {selectedDay}, {year}
          </Text>
          <Text style={[styles.detailSub, { color: colors.textSecondary }]}>
            Date-wise lecture logs are not exposed by VCET ERP&apos;s cumulative subject attendance API. Cumulative course totals are shown accurately above.
          </Text>
        </View>

        <View style={[styles.recoveryNote, { backgroundColor: colors.accentSoftBg }]}>
          <Text style={[styles.recoveryText, { color: colors.text }]}>{recovery.message}</Text>
        </View>

        <View style={[styles.legend, { borderTopColor: colors.dividerLight }]}>
          <View style={styles.legendItem}>
            <View style={[styles.lgDot, { backgroundColor: colors.success }]} />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>Present</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.lgDot, { backgroundColor: colors.danger }]} />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>Absent</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.lgDot, { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.unavailable }]} />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>Day log unavailable</Text>
          </View>
        </View>
      </View>
    </ThemedBottomSheet>
  );
});

const styles = StyleSheet.create({
  calHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  calNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonth: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 12,
  },
  summaryText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayHdr: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayUnavail: {
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  dayText: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  detailTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  detailSub: {
    fontSize: 11.5,
    lineHeight: 16.5,
    marginTop: 3,
  },
  recoveryNote: {
    marginTop: 12,
    padding: 11,
    borderRadius: 10,
  },
  recoveryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lgDot: {
    width: 9,
    height: 9,
    borderRadius: 2,
  },
  lgText: {
    fontSize: 10.5,
  },
});
