import React, { memo, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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

export type LectureAttendanceRecord = {
  id?: string;
  date?: string;
  status: 'present' | 'absent';
  time?: string | null;
  type?: string | null;
  sessionNo?: string | null;
  faculty?: string | null;
  remark?: string | null;
  subjectCode?: string | null;
  subjectName?: string | null;
};

/**
 * Date-keyed lecture logs using full `YYYY-MM-DD` keys.
 * Only populated when real authenticated date-wise records are returned by ERP.
 */
export type DailyAttendanceLogMap = Record<string, LectureAttendanceRecord[]>;

function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

function parseBoundaryMonth(raw?: string | null): { year: number; month: number } | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return { year: parsed.getFullYear(), month: parsed.getMonth() };
  }
  const isoMatch = /^(\d{4})-(\d{2})/.exec(raw.trim());
  if (isoMatch) {
    return { year: Number(isoMatch[1]), month: Number(isoMatch[2]) - 1 };
  }
  return null;
}

function compareMonth(a: { year: number; month: number }, b: { year: number; month: number }): number {
  if (a.year !== b.year) return a.year - b.year;
  return a.month - b.month;
}

export const SubjectAttendanceCalendar = memo(function SubjectAttendanceCalendar({
  subject,
  semesterStartDate,
  semesterEndDate,
  dailyLogs,
  loadingLogs = false,
  logsError = null,
  onRetryLogs,
  onClose,
}: {
  subject: SubjectAttendanceItem | null;
  semesterStartDate?: string | null;
  semesterEndDate?: string | null;
  dailyLogs?: DailyAttendanceLogMap | null;
  loadingLogs?: boolean;
  logsError?: string | null;
  onRetryLogs?: () => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [today] = useState(() => {
    const d = new Date();
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      key: toDateKey(d.getFullYear(), d.getMonth(), d.getDate()),
    };
  });

  const minMonth = useMemo(() => parseBoundaryMonth(semesterStartDate), [semesterStartDate]);
  const maxMonth = useMemo(() => parseBoundaryMonth(semesterEndDate), [semesterEndDate]);

  const [month, setMonth] = useState(today.month);
  const [year, setYear] = useState(today.year);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(today.key);

  // Reset calendar cleanly whenever a subject sheet is opened or switched.
  useEffect(() => {
    if (!subject) return;
    let init = { year: today.year, month: today.month };
    if (minMonth && compareMonth(init, minMonth) < 0) init = minMonth;
    if (maxMonth && compareMonth(init, maxMonth) > 0) init = maxMonth;
    setYear(init.year);
    setMonth(init.month);
    const todayInView = init.year === today.year && init.month === today.month;
    setSelectedDateKey(todayInView ? today.key : null);
  }, [maxMonth, minMonth, subject, today.key, today.month, today.year]);

  // Once dailyLogs arrive for a subject, if the current view month has no lectures,
  // automatically jump to the most recent month that has recorded lectures.
  useEffect(() => {
    if (!subject || !dailyLogs) return;
    const keys = Object.keys(dailyLogs).filter((k) => (dailyLogs[k]?.length ?? 0) > 0).sort();
    if (keys.length === 0) return;
    const currentPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const hasInCurrentMonth = keys.some((k) => k.startsWith(currentPrefix));
    if (!hasInCurrentMonth) {
      const latestKey = keys[keys.length - 1];
      const parsed = parseDateKey(latestKey);
      if (parsed) {
        setYear(parsed.year);
        setMonth(parsed.month);
        setSelectedDateKey(latestKey);
      }
    } else if (!selectedDateKey) {
      const monthKeys = keys.filter((k) => k.startsWith(currentPrefix));
      if (monthKeys.length > 0) {
        setSelectedDateKey(monthKeys[monthKeys.length - 1]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyLogs, subject?.code]);

  const canGoPrev = !minMonth || compareMonth({ year, month }, minMonth) > 0;
  const canGoNext = !maxMonth || compareMonth({ year, month }, maxMonth) < 0;

  const shiftMonth = (delta: number) => {
    if (delta < 0 && !canGoPrev) return;
    if (delta > 0 && !canGoNext) return;
    const totalMonths = year * 12 + month + delta;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = totalMonths % 12;
    setYear(nextYear);
    setMonth(nextMonth);
    // Reset selected date when changing months so a day never stays stuck across months.
    setSelectedDateKey(null);
  };

  const { leadingBlanks, daysInMonth } = useMemo(() => {
    const first = new Date(year, month, 1);
    const monOffset = (first.getDay() + 6) % 7; // Monday = 0
    const count = new Date(year, month + 1, 0).getDate();
    return { leadingBlanks: monOffset, daysInMonth: count };
  }, [month, year]);

  const hasDailyLogs = Boolean(dailyLogs);

  const monthlySummary = useMemo(() => {
    if (!dailyLogs) return null;
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    let present = 0;
    let absent = 0;
    let mixedDays = 0;
    for (const [key, records] of Object.entries(dailyLogs)) {
      if (!key.startsWith(prefix) || !Array.isArray(records) || records.length === 0) continue;
      let dayPresent = 0;
      let dayAbsent = 0;
      for (const r of records) {
        if (r.status === 'present') dayPresent += 1;
        else if (r.status === 'absent') dayAbsent += 1;
      }
      present += dayPresent;
      absent += dayAbsent;
      if (dayPresent > 0 && dayAbsent > 0) mixedDays += 1;
    }
    return { present, absent, total: present + absent, mixedDays };
  }, [dailyLogs, month, year]);

  if (!subject) return null;

  const pct = subject.conducted > 0 ? subject.percentage : 0;
  const semesterAbsent = Math.max(0, subject.conducted - subject.attended);
  const recovery = computeAttendanceRecovery(subject.attended, subject.conducted);
  const cells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const selectedParsed = selectedDateKey ? parseDateKey(selectedDateKey) : null;
  const selectedRecords =
    selectedDateKey && dailyLogs ? dailyLogs[selectedDateKey] ?? [] : null;
  const selectedLabel = selectedParsed
    ? `${MONTH_NAMES[selectedParsed.month].slice(0, 3)} ${selectedParsed.day}, ${selectedParsed.year}`
    : null;

  return (
    <ThemedBottomSheet
      visible={Boolean(subject)}
      title={subject.name}
      subtitle={`${[subject.code, subject.faculty].filter(Boolean).join(' · ')} · ${pct.toFixed(2)}%`}
      onClose={onClose}
    >
      <View>
        {/* Month Navigation */}
        <View style={styles.calHead}>
          <TouchableOpacity
            onPress={() => shiftMonth(-1)}
            disabled={!canGoPrev}
            style={[styles.calNavBtn, !canGoPrev && styles.calNavDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={17} color={canGoPrev ? colors.text : colors.textTertiary} />
          </TouchableOpacity>
          <Text style={[styles.calMonth, { color: colors.text }]}>
            {MONTH_NAMES[month]} {year}
          </Text>
          <TouchableOpacity
            onPress={() => shiftMonth(1)}
            disabled={!canGoNext}
            style={[styles.calNavBtn, !canGoNext && styles.calNavDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={17} color={canGoNext ? colors.text : colors.textTertiary} />
          </TouchableOpacity>
        </View>

        {/* Monthly Attendance Summary (strictly scoped to selected month) */}
        <View style={styles.summaryRow}>
          {loadingLogs ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[styles.summaryHint, { color: colors.textSecondary }]}>
                Loading lecture breakdown…
              </Text>
            </View>
          ) : monthlySummary ? (
            <>
              <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                <Text style={{ color: colors.success, fontWeight: '700' }}>{monthlySummary.present}</Text> Present
              </Text>
              <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                <Text style={{ color: colors.danger, fontWeight: '700' }}>{monthlySummary.absent}</Text> Absent
              </Text>
              {monthlySummary.mixedDays > 0 && (
                <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                  <Text style={{ color: colors.warningText, fontWeight: '700' }}>{monthlySummary.mixedDays}</Text> Mixed
                </Text>
              )}
              <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{monthlySummary.total}</Text> Total
              </Text>
            </>
          ) : (
            <Text style={[styles.summaryHint, { color: colors.textTertiary }]}>
              {logsError || 'Monthly lecture breakdown unavailable from VCET ERP'}
            </Text>
          )}
        </View>

        {/* Weekday Headers */}
        <View style={styles.gridRow}>
          {WEEKDAYS.map((w, idx) => (
            <Text key={idx} style={[styles.weekdayHdr, { color: colors.textTertiary }]}>
              {w}
            </Text>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={styles.gridWrap}>
          {cells.map((day, idx) => {
            if (day === null) {
              return <View key={`e-${idx}`} style={styles.dayCellOuter} />;
            }
            const dateKey = toDateKey(year, month, day);
            const isSelected = selectedDateKey === dateKey;
            const isToday = today.key === dateKey;
            const records = dailyLogs ? dailyLogs[dateKey] ?? [] : null;
            const isFuture = dateKey > today.key;
            const outOfSemester =
              (minMonth && compareMonth({ year, month }, minMonth) < 0) ||
              (maxMonth && compareMonth({ year, month }, maxMonth) > 0);

            let dayState: 'unavailable' | 'none' | 'present' | 'absent' | 'mixed' = 'unavailable';
            if (records !== null) {
              if (records.length > 0) {
                const hasP = records.some((r) => r.status === 'present');
                const hasA = records.some((r) => r.status === 'absent');
                dayState = hasP && hasA ? 'mixed' : hasP ? 'present' : 'absent';
              } else if (isFuture || outOfSemester) {
                dayState = 'unavailable';
              } else {
                dayState = 'none';
              }
            }

            const cellBg =
              dayState === 'present'
                ? colors.successSoft
                : dayState === 'absent'
                ? colors.dangerSoft
                : dayState === 'mixed'
                ? colors.warningSoft
                : dayState === 'none'
                ? colors.surfaceSubtle
                : 'transparent';

            const textColor =
              dayState === 'present'
                ? colors.success
                : dayState === 'absent'
                ? colors.danger
                : dayState === 'mixed'
                ? colors.warningText
                : dayState === 'unavailable'
                ? colors.textTertiary
                : colors.textSecondary;

            return (
              <View key={dateKey} style={styles.dayCellOuter}>
                <TouchableOpacity
                  onPress={() => setSelectedDateKey(dateKey)}
                  activeOpacity={0.75}
                  style={[
                    styles.dayCell,
                    { backgroundColor: cellBg },
                    dayState === 'unavailable' && {
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: colors.borderSubtle,
                    },
                    isSelected && {
                      borderWidth: 1.5,
                      borderStyle: 'solid',
                      borderColor: colors.accent,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${MONTH_NAMES[month]} ${day}, ${year}`}
                >
                  <Text
                    style={[
                      styles.dayText,
                      { color: textColor },
                      (isToday || isSelected) && { fontWeight: '700' },
                    ]}
                  >
                    {day}
                  </Text>
                  {isToday && (
                    <View
                      style={[
                        styles.todayDot,
                        { backgroundColor: isSelected ? colors.accent : colors.textSecondary },
                      ]}
                    />
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
        </View>

        {/* Selected Date Details */}
        <View
          style={[
            styles.detailBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.divider },
          ]}
        >
          {!selectedLabel ? (
            <Text style={[styles.detailSub, { color: colors.textSecondary }]}>
              Select a date to view lecture details.
            </Text>
          ) : loadingLogs ? (
            <>
              <Text style={[styles.detailTitle, { color: colors.text }]}>{selectedLabel}</Text>
              <Text style={[styles.detailSub, { color: colors.textSecondary }]}>
                Fetching lecture attendance records from VCET ERP…
              </Text>
            </>
          ) : !hasDailyLogs ? (
            <>
              <Text style={[styles.detailTitle, { color: colors.text }]}>{selectedLabel}</Text>
              <Text style={[styles.detailSub, { color: colors.textSecondary }]}>
                {logsError || 'Attendance record unavailable for this date.'}
              </Text>
              {onRetryLogs && (
                <TouchableOpacity onPress={onRetryLogs} style={styles.retryBtn}>
                  <Text style={[styles.retryText, { color: colors.accent }]}>Retry</Text>
                </TouchableOpacity>
              )}
            </>
          ) : selectedRecords && selectedRecords.length > 0 ? (
            <>
              <Text style={[styles.detailTitle, { color: colors.text }]}>
                {selectedLabel} · {selectedRecords.length}{' '}
                {selectedRecords.length === 1 ? 'class' : 'classes'}
              </Text>
              <View style={styles.lectureList}>
                {selectedRecords.map((rec, i) => {
                  const isPresent = rec.status === 'present';
                  return (
                    <View
                      key={rec.id || `${selectedDateKey}-${i}`}
                      style={[
                        styles.lectureRow,
                        i > 0 && { borderTopWidth: 1, borderTopColor: colors.dividerLight },
                      ]}
                    >
                      <View style={styles.lectureMeta}>
                        <Text style={[styles.lectureTitle, { color: colors.text }]} numberOfLines={1}>
                          {[rec.type || 'Lecture', rec.time].filter(Boolean).join(' · ')}
                        </Text>
                        {!!rec.faculty && (
                          <Text style={[styles.lectureSub, { color: colors.textSecondary }]} numberOfLines={1}>
                            {rec.faculty}
                          </Text>
                        )}
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: isPresent ? colors.successSoft : colors.dangerSoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: isPresent ? colors.success : colors.danger },
                          ]}
                        >
                          {isPresent ? 'Present' : 'Absent'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.detailTitle, { color: colors.text }]}>{selectedLabel}</Text>
              <Text style={[styles.detailSub, { color: colors.textSecondary }]}>
                No lectures recorded for this date.
              </Text>
            </>
          )}
        </View>

        {/* Clearly Separated Semester Cumulative Totals */}
        <View
          style={[
            styles.semTotalsBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.divider },
          ]}
        >
          <Text style={[styles.semTotalsLabel, { color: colors.textTertiary }]}>
            SEMESTER TOTAL
          </Text>
          <View style={styles.semTotalsRow}>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
              <Text style={{ color: colors.success, fontWeight: '700' }}>{subject.attended}</Text> Present
            </Text>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
              <Text style={{ color: colors.danger, fontWeight: '700' }}>{semesterAbsent}</Text> Absent
            </Text>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{subject.conducted}</Text> Total
            </Text>
          </View>
        </View>

        <View style={[styles.recoveryNote, { backgroundColor: colors.accentSoftBg }]}>
          <Text style={[styles.recoveryText, { color: colors.text }]}>{recovery.message}</Text>
        </View>

        {/* Legend */}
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
            <View style={[styles.lgDot, { backgroundColor: colors.warning }]} />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>Mixed</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.lgDot,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderWidth: 1,
                  borderColor: colors.divider,
                },
              ]}
            />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>No Class</Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.lgDot,
                {
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.textTertiary,
                },
              ]}
            />
            <Text style={[styles.lgText, { color: colors.textSecondary }]}>Unavailable</Text>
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
    marginBottom: 8,
  },
  calNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calNavDisabled: {
    opacity: 0.35,
  },
  calMonth: {
    fontSize: 14,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 12,
    minHeight: 18,
    alignItems: 'center',
  },
  summaryText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  summaryHint: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  retryBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayHdr: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 10.5,
    fontWeight: '600',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellOuter: {
    width: '14.28%',
    aspectRatio: 1,
    padding: 3,
  },
  dayCell: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  detailBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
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
  lectureList: {
    marginTop: 8,
  },
  lectureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 7,
  },
  lectureMeta: {
    flex: 1,
    minWidth: 0,
  },
  lectureTitle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  lectureSub: {
    fontSize: 11,
    marginTop: 1,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  semTotalsBox: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  semTotalsLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  semTotalsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  recoveryNote: {
    marginTop: 10,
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
    borderRadius: 3,
  },
  lgText: {
    fontSize: 10.5,
  },
});
