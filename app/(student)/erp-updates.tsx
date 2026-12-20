import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import {
  buildMonthCells,
  compareMonth,
  MONTH_NAMES,
  parseBoundaryMonth,
  parseDateKey,
  toDateKey,
  WEEKDAYS,
} from '@/utils/calendarGrid';
import { loadUserCache } from '@/utils/cache';
import { loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type EventCategory = 'holiday' | 'weekly_off' | 'academic';

type CalendarEvent = {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  color: string | null;
  category: EventCategory;
};

type CalendarTerm = {
  termId: string;
  termName: string;
  isCurrent: boolean;
  teachingStartDate: string;
  teachingEndDate: string;
};

type AcademicCalendarPayload = {
  calendarMonth: number | null;
  calendarYear: number | null;
  teachingPlanStartDate: string | null;
  teachingPlanEndDate: string | null;
  terms: CalendarTerm[];
  events: CalendarEvent[];
  byDate: Record<string, CalendarEvent[]>;
  summary: {
    totalEvents: number;
    weeklyOffCount: number;
    holidayCount: number;
    academicCount: number;
  };
  lastSyncedAt?: string;
};

function parseTermFullDate(raw?: string | null): { year: number; month: number; day: number } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const iso = parseDateKey(trimmed);
  if (iso) return iso;
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth(),
      day: parsed.getDate(),
    };
  }
  return null;
}

function getTodayInIST() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();
  return {
    year,
    month,
    day,
    key: toDateKey(year, month, day),
  };
}

export default memo(function ErpAcademicCalendarScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [today, setToday] = useState(() => getTodayInIST());
  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(today.key);
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(undefined);

  const [data, setData] = useState<AcademicCalendarPayload | null>(() =>
    uid
      ? loadErpResourceCache<AcademicCalendarPayload>(
          uid,
          `calendar_v2:${today.year}-${today.month + 1}`
        )?.data ?? null
      : null
  );
  const dataRef = useRef<AcademicCalendarPayload | null>(data);
  dataRef.current = data;

  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const nextToday = getTodayInIST();
      setToday(nextToday);
      setViewYear(nextToday.year);
      setViewMonth(nextToday.month);
      setSelectedDateKey(nextToday.key);
    }, [])
  );

  const loadCalendar = useCallback(
    async (m: number, y: number, isRefresh = false) => {
      const cacheKey = `calendar_v2:${y}-${m}`;
      if (!isRefresh && !dataRef.current) {
        const cached = uid ? loadErpResourceCache<AcademicCalendarPayload>(uid, cacheKey)?.data : null;
        if (cached) {
          setData(cached);
          dataRef.current = cached;
        } else {
          setLoading(true);
        }
      }
      setError(null);
      try {
        const res = await erpAPI.getUpdates(m, y, isRefresh);
        const next: AcademicCalendarPayload | null = res?.updates ?? null;
        if (next) {
          setData(next);
          if (uid) saveErpResourceCache(uid, cacheKey, next);
          if (!selectedTermId && next.terms?.length) {
            const cur = next.terms.find((t) => t.isCurrent) || next.terms[next.terms.length - 1];
            if (cur) setSelectedTermId(cur.termId);
          }
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!dataRef.current) {
          setError(err?.message || 'Unable to load academic calendar from VCET ERP.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, selectedTermId, uid]
  );

  useEffect(() => {
    loadCalendar(viewMonth + 1, viewYear, false);
  }, [viewMonth, viewYear, loadCalendar]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadCalendar(viewMonth + 1, viewYear, true);
  }, [loadCalendar, viewMonth, viewYear]);

  const shiftMonth = (delta: number) => {
    const totalMonths = viewYear * 12 + viewMonth + delta;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = totalMonths % 12;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDateKey(toDateKey(nextYear, nextMonth, 1));
  };

  const jumpToToday = () => {
    const nextToday = getTodayInIST();
    setToday(nextToday);
    setViewYear(nextToday.year);
    setViewMonth(nextToday.month);
    setSelectedDateKey(nextToday.key);
  };

  const handleSelectTerm = (term: CalendarTerm) => {
    setSelectedTermId(term.termId);
    if (term.isCurrent) {
      jumpToToday();
      return;
    }
    const endFull = parseTermFullDate(term.teachingEndDate) || parseTermFullDate(term.teachingStartDate);
    if (endFull) {
      setViewYear(endFull.year);
      setViewMonth(endFull.month);
      setSelectedDateKey(toDateKey(endFull.year, endFull.month, endFull.day));
      return;
    }
    const boundary = parseBoundaryMonth(term.teachingEndDate || term.teachingStartDate);
    if (boundary) {
      const lastDay = new Date(boundary.year, boundary.month + 1, 0).getDate();
      setViewYear(boundary.year);
      setViewMonth(boundary.month);
      setSelectedDateKey(toDateKey(boundary.year, boundary.month, lastDay));
    }
  };

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthStats = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    let holidays = 0;
    let weeklyOffs = 0;
    let academic = 0;
    if (data?.byDate) {
      for (const [k, list] of Object.entries(data.byDate)) {
        if (!k.startsWith(prefix)) continue;
        for (const ev of list) {
          if (ev.category === 'holiday') holidays++;
          else if (ev.category === 'weekly_off') weeklyOffs++;
          else academic++;
        }
      }
    }
    return { holidays, weeklyOffs, academic };
  }, [data?.byDate, viewMonth, viewYear]);

  const selectedEvents = useMemo(
    () => data?.byDate?.[selectedDateKey] ?? [],
    [data?.byDate, selectedDateKey]
  );

  const selectedDateLabel = useMemo(() => {
    const parsed = parseDateKey(selectedDateKey);
    if (!parsed) return selectedDateKey;
    return `${MONTH_NAMES[parsed.month].slice(0, 3)} ${parsed.day}, ${parsed.year}`;
  }, [selectedDateKey]);

  const holidayBg = palette.isDark ? 'rgba(245, 158, 11, 0.18)' : '#FEF3C7';
  const holidayText = palette.isDark ? '#FBBF24' : '#B45309';
  const holidayDot = '#F59E0B';

  const academicBg = palette.accentSoft;
  const academicText = palette.accent;
  const academicDot = palette.accent;

  const weeklyBg = palette.surfaceSubtle;
  const weeklyText = palette.textSecondary;
  const weeklyDot = palette.textTertiary;

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={palette.isDark ? 'light-content' : 'dark-content'} />
      <ErpHeader
        title="Academic Calendar"
        subtitle="Holidays, weekly offs & schedule"
        onBack={handleBack}
      />

      {loading && !data ? (
        <View style={styles.skeletonWrap}>
          <Skeleton colorMode={colorMode} width="100%" height={42} radius={12} />
          <Skeleton colorMode={colorMode} width="100%" height={300} radius={16} />
          <Skeleton colorMode={colorMode} width="100%" height={110} radius={16} />
        </View>
      ) : error && !data ? (
        <ErpStateView
          icon="cloud-offline-outline"
          title="Could not load Academic Calendar"
          message={error}
          actionLabel="Retry"
          onAction={() => loadCalendar(viewMonth + 1, viewYear, true)}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={palette.accent}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Semester Selector */}
          {(data?.terms?.length ?? 0) > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {data!.terms.map((term) => {
                const startB = parseBoundaryMonth(term.teachingStartDate);
                const endB = parseBoundaryMonth(term.teachingEndDate);
                const inRange =
                  startB &&
                  endB &&
                  compareMonth({ year: viewYear, month: viewMonth }, startB) >= 0 &&
                  compareMonth({ year: viewYear, month: viewMonth }, endB) <= 0;
                const active = selectedTermId ? selectedTermId === term.termId : Boolean(inRange);
                return (
                  <TouchableOpacity
                    key={term.termId}
                    onPress={() => handleSelectTerm(term)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : palette.textSecondary },
                      ]}
                    >
                      {term.termName}
                      {term.isCurrent ? ' (Current)' : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Monthly Calendar Card */}
          <View
            style={[
              styles.calendarCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.monthHeader}>
              <TouchableOpacity
                onPress={() => shiftMonth(-1)}
                style={styles.navBtn}
                accessibilityLabel="Previous month"
              >
                <Ionicons name="chevron-back" size={20} color={palette.text} />
              </TouchableOpacity>

              <Text style={[styles.monthTitle, { color: palette.text }]}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>

              <View style={styles.monthRightGroup}>
                <TouchableOpacity
                  onPress={jumpToToday}
                  style={[
                    styles.todayBtn,
                    { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.todayBtnText, { color: palette.accent }]}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => shiftMonth(1)}
                  style={styles.navBtn}
                  accessibilityLabel="Next month"
                >
                  <Ionicons name="chevron-forward" size={20} color={palette.text} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Legend & Monthly Summary */}
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: holidayDot }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>
                  Holidays ({monthStats.holidays})
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: weeklyDot }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>
                  Weekly Off ({monthStats.weeklyOffs})
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: academicDot }]} />
                <Text style={[styles.legendText, { color: palette.textSecondary }]}>
                  Academic ({monthStats.academic})
                </Text>
              </View>
            </View>

            {/* Weekday Headers */}
            <View style={styles.gridRow}>
              {WEEKDAYS.map((w, idx) => (
                <Text key={idx} style={[styles.weekdayHdr, { color: palette.textTertiary }]}>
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
                const dateKey = toDateKey(viewYear, viewMonth, day);
                const isSelected = selectedDateKey === dateKey;
                const isToday = today.key === dateKey;
                const dayEvents = data?.byDate?.[dateKey] ?? [];
                const hasHoliday = dayEvents.some((e) => e.category === 'holiday');
                const hasAcademic = dayEvents.some((e) => e.category === 'academic');
                const hasWeeklyOff = dayEvents.some((e) => e.category === 'weekly_off');

                const cellBg = hasHoliday
                  ? holidayBg
                  : hasAcademic
                  ? academicBg
                  : hasWeeklyOff
                  ? weeklyBg
                  : 'transparent';

                const textColor = hasHoliday
                  ? holidayText
                  : hasAcademic
                  ? academicText
                  : hasWeeklyOff
                  ? weeklyText
                  : palette.textSecondary;

                const dotColor = hasHoliday
                  ? holidayDot
                  : hasAcademic
                  ? academicDot
                  : hasWeeklyOff
                  ? weeklyDot
                  : null;

                return (
                  <View key={dateKey} style={styles.dayCellOuter}>
                    <TouchableOpacity
                      onPress={() => setSelectedDateKey(dateKey)}
                      activeOpacity={0.75}
                      style={[
                        styles.dayCell,
                        { backgroundColor: cellBg },
                        isSelected && {
                          borderWidth: 1.5,
                          borderColor: palette.accent,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${MONTH_NAMES[viewMonth]} ${day}, ${viewYear}`}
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
                      {(dotColor || isToday) && (
                        <View
                          style={[
                            styles.dotIndicator,
                            { backgroundColor: isToday ? palette.accent : dotColor! },
                          ]}
                        />
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Selected Date Events */}
          <View
            style={[
              styles.dayListCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.dayListHeader}>
              <Text style={[styles.dayListTitle, { color: palette.text }]}>
                {selectedDateLabel} · {selectedEvents.length}{' '}
                {selectedEvents.length === 1 ? 'event' : 'events'}
              </Text>
            </View>

            {selectedEvents.length === 0 ? (
              <View style={styles.emptyDayWrap}>
                <Ionicons name="calendar-clear-outline" size={24} color={palette.textTertiary} />
                <Text style={[styles.emptyDayTitle, { color: palette.text }]}>
                  {selectedDateKey === today.key
                    ? 'No academic events scheduled for today.'
                    : 'No academic events scheduled'}
                </Text>
                <Text style={[styles.emptyDaySub, { color: palette.textSecondary }]}>
                  Tap any highlighted date or use the arrows to browse holidays, weekly offs, and
                  academic dates.
                </Text>
              </View>
            ) : (
              <View style={styles.eventsStack}>
                {selectedEvents.map((ev) => {
                  const badgeBg =
                    ev.category === 'holiday'
                      ? holidayBg
                      : ev.category === 'academic'
                      ? academicBg
                      : weeklyBg;
                  const badgeText =
                    ev.category === 'holiday'
                      ? holidayText
                      : ev.category === 'academic'
                      ? academicText
                      : weeklyText;
                  const badgeLabel =
                    ev.category === 'holiday'
                      ? 'Holiday'
                      : ev.category === 'academic'
                      ? 'Academic'
                      : 'Weekly Off';

                  return (
                    <View
                      key={`${ev.id}-${ev.startDate}`}
                      style={[
                        styles.eventCard,
                        {
                          backgroundColor: palette.surfaceSubtle,
                          borderColor: palette.borderSubtle,
                        },
                      ]}
                    >
                      <View style={styles.eventTopRow}>
                        <Text style={[styles.eventTitle, { color: palette.text }]}>{ev.title}</Text>
                        <View style={[styles.catBadge, { backgroundColor: badgeBg }]}>
                          <Text style={[styles.catBadgeText, { color: badgeText }]}>
                            {badgeLabel}
                          </Text>
                        </View>
                      </View>
                      {!!ev.startDate && (
                        <View style={styles.metaRow}>
                          <Ionicons name="calendar-outline" size={13} color={palette.textSecondary} />
                          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
                            {ev.endDate && ev.endDate !== ev.startDate
                              ? `${ev.startDate} to ${ev.endDate}`
                              : ev.startDate}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  skeletonWrap: { padding: 16, gap: 12 },
  scroll: { padding: 16, gap: 12 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  calendarCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthRightGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  navBtn: { padding: 6, borderRadius: 10 },
  monthTitle: { fontSize: 16, fontWeight: '700' },
  todayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  todayBtnText: { fontSize: 11, fontWeight: '700' },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 11.5, fontWeight: '500' },
  gridRow: { flexDirection: 'row', marginTop: 4 },
  weekdayHdr: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCellOuter: { width: '14.2857%', padding: 2, aspectRatio: 1 },
  dayCell: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 13 },
  dotIndicator: { width: 4, height: 4, borderRadius: 2, marginTop: 2 },
  dayListCard: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  dayListHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayListTitle: { fontSize: 15, fontWeight: '700' },
  emptyDayWrap: { alignItems: 'center', paddingVertical: 18, gap: 6, paddingHorizontal: 12 },
  emptyDayTitle: { fontSize: 14, fontWeight: '700' },
  emptyDaySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  eventsStack: { gap: 10 },
  eventCard: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  eventTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eventTitle: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  catBadgeText: { fontSize: 11, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12 },
});
