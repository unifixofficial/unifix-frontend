import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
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
  parseFlexibleDate,
  toDateKey,
  WEEKDAYS,
} from '@/utils/calendarGrid';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';

type TimetableTerm = {
  termId: string;
  termName: string;
  isCurrent: boolean;
  teachingStartDate: string;
  teachingEndDate: string;
};

type TimetableDoc = {
  id: string;
  name: string;
  ext: string;
  kind: string;
  downloadable: boolean;
};

type TimetableLecture = {
  id: string;
  date: string;
  dateLabel: string;
  day: string;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  sessionNo: string;
  subjectName: string;
  topic: string;
  classRoom: string;
  facultyName: string;
  description: string;
  sharedLink: string;
  meetingLink: string;
  sharedDocuments: TimetableDoc[];
};

type TimetablePayload = {
  termId: string;
  termName: string;
  startDate: string;
  endDate: string;
  terms: TimetableTerm[];
  lectures: TimetableLecture[];
  byDate: Record<string, TimetableLecture[]>;
  summary: {
    totalLectures: number;
    activeDaysCount: number;
  };
  lastSyncedAt?: string;
};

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

function parseTermDateInIST(
  raw?: string | null
): { year: number; month: number; day: number } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ||
    /^[A-Za-z]{3}[a-z]*\s+\d{1,2},\s*\d{4}$/.test(trimmed)
  ) {
    return parseFlexibleDate(trimmed);
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedMs)) {
    const ist = new Date(parsedMs + 330 * 60 * 1000);
    return {
      year: ist.getUTCFullYear(),
      month: ist.getUTCMonth(),
      day: ist.getUTCDate(),
    };
  }
  return parseFlexibleDate(trimmed);
}

export default memo(function ErpTimetableScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<TimetablePayload | null>(() =>
    uid ? loadErpResourceCache<TimetablePayload>(uid, 'timetable_v2:active')?.data ?? null : null
  );
  const dataRef = useRef<TimetablePayload | null>(data);
  dataRef.current = data;

  const [today, setToday] = useState(() => getTodayInIST());
  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(today.key);
  const activeRequestRef = useRef(0);

  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (termId?: string, isRefresh = false) => {
      const requestId = ++activeRequestRef.current;
      const cacheKey = `timetable_v2:${termId || 'active'}`;
      const timetableEntry = uid
        ? loadErpResourceCache<TimetablePayload>(uid, cacheKey)
        : null;
      const cached = !isRefresh ? timetableEntry?.data ?? null : null;

      if (cached) {
        setData(cached);
        dataRef.current = cached;
      } else if (!isRefresh && !dataRef.current) {
        setLoading(true);
      }
      setError(null);

      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && timetableEntry?.data && isErpCacheFresh(timetableEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await erpAPI.getTimetable({ termId, refresh: isRefresh });
        const next: TimetablePayload | null = res?.timetable ?? null;
        if (next && uid) {
          saveErpResourceCache(uid, cacheKey, next);
        }
        if (requestId !== activeRequestRef.current) return;
        if (next) {
          setData(next);
          dataRef.current = next;
        }
      } catch (err: any) {
        if (requestId !== activeRequestRef.current) return;
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!cached) {
          setError(err?.message || 'Unable to load timetable from VCET ERP.');
        }
      } finally {
        if (requestId === activeRequestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadData(selectedTermId, false);
  }, [selectedTermId, loadData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(selectedTermId, true);
  }, [selectedTermId, loadData]);

  const activeTerm = useMemo(() => {
    const id = selectedTermId || data?.termId;
    return data?.terms.find((t) => t.termId === id) ?? null;
  }, [data?.termId, data?.terms, selectedTermId]);

  const activeTermRef = useRef<TimetableTerm | null>(null);
  activeTermRef.current = activeTerm;

  useFocusEffect(
    useCallback(() => {
      const nextToday = getTodayInIST();
      setToday(nextToday);
      if (!activeTermRef.current || activeTermRef.current.isCurrent) {
        setViewYear(nextToday.year);
        setViewMonth(nextToday.month);
        setSelectedDateKey(nextToday.key);
      }
    }, [])
  );

  const minMonth = useMemo(
    () => parseBoundaryMonth(activeTerm?.teachingStartDate || data?.startDate),
    [activeTerm?.teachingStartDate, data?.startDate]
  );
  const maxMonth = useMemo(
    () => parseBoundaryMonth(activeTerm?.teachingEndDate || data?.endDate),
    [activeTerm?.teachingEndDate, data?.endDate]
  );

  const canGoPrev = !minMonth || compareMonth({ year: viewYear, month: viewMonth }, minMonth) > 0;
  const canGoNext = !maxMonth || compareMonth({ year: viewYear, month: viewMonth }, maxMonth) < 0;

  const shiftMonth = (delta: number) => {
    if (delta < 0 && !canGoPrev) return;
    if (delta > 0 && !canGoNext) return;
    const totalMonths = viewYear * 12 + viewMonth + delta;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = totalMonths % 12;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    setSelectedDateKey(toDateKey(nextYear, nextMonth, 1));
  };

  const jumpToToday = useCallback(() => {
    const nextToday = getTodayInIST();
    setToday(nextToday);
    setViewYear(nextToday.year);
    setViewMonth(nextToday.month);
    setSelectedDateKey(nextToday.key);
  }, []);

  const handleSelectTerm = useCallback(
    (term: TimetableTerm) => {
      setSelectedTermId(term.termId);
      if (term.isCurrent) {
        jumpToToday();
        return;
      }
      const endFull =
        parseTermDateInIST(term.teachingEndDate) || parseTermDateInIST(term.teachingStartDate);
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
    },
    [jumpToToday]
  );

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthStats = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    let lectureCount = 0;
    let activeDays = 0;
    if (data?.byDate) {
      for (const [k, list] of Object.entries(data.byDate)) {
        if (k.startsWith(prefix) && list.length > 0) {
          activeDays += 1;
          lectureCount += list.length;
        }
      }
    }
    return { lectureCount, activeDays };
  }, [data?.byDate, viewMonth, viewYear]);

  const selectedLectures = useMemo(
    () => (data?.byDate?.[selectedDateKey] ?? []),
    [data?.byDate, selectedDateKey]
  );

  const selectedDateLabel = useMemo(() => {
    const parsed = parseDateKey(selectedDateKey);
    if (!parsed) return selectedDateKey;
    return `${MONTH_NAMES[parsed.month].slice(0, 3)} ${parsed.day}, ${parsed.year}`;
  }, [selectedDateKey]);

  const scheduledBg = palette.isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5';
  const scheduledText = palette.isDark ? '#34D399' : '#047857';
  const scheduledDot = palette.isDark ? '#34D399' : '#10B981';

  const colorMode = palette.isDark ? 'dark' : 'light';
  const activeTermId = selectedTermId || data?.termId;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar barStyle={palette.isDark ? 'light-content' : 'dark-content'} />
      <ErpHeader
        title="Timetable"
        subtitle={activeTerm?.termName ? `${activeTerm.termName} Schedule` : 'Class schedule & lectures'}
        onBack={handleBack}
      />

      {loading && !data ? (
        <View style={styles.skeletonWrap}>
          <Skeleton colorMode={colorMode} width="100%" height={42} radius={12} />
          <Skeleton colorMode={colorMode} width="100%" height={290} radius={16} />
          <Skeleton colorMode={colorMode} width="100%" height={110} radius={16} />
        </View>
      ) : error && !data ? (
        <ErpStateView
          icon="cloud-offline-outline"
          title="Could not load timetable"
          message={error}
          actionLabel="Retry"
          onAction={() => loadData(selectedTermId, true)}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 28 }]}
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
                const active = activeTermId === term.termId;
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
            {/* Month Nav + Today */}
            <View style={styles.monthHeader}>
              <TouchableOpacity
                onPress={() => shiftMonth(-1)}
                disabled={!canGoPrev}
                style={[styles.navBtn, !canGoPrev && styles.navBtnDisabled]}
                accessibilityLabel="Previous month"
              >
                <AppIcon
                  name="chevron-back"
                  size={20}
                  color={canGoPrev ? palette.text : palette.textTertiary}
                />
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
                  disabled={!canGoNext}
                  style={[styles.navBtn, !canGoNext && styles.navBtnDisabled]}
                  accessibilityLabel="Next month"
                >
                  <AppIcon
                    name="chevron-forward"
                    size={20}
                    color={canGoNext ? palette.text : palette.textTertiary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Monthly Summary */}
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={{ color: scheduledText, fontWeight: '700' }}>
                  {monthStats.lectureCount}
                </Text>{' '}
                Scheduled {monthStats.lectureCount === 1 ? 'Lecture' : 'Lectures'}
              </Text>
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>
                  {monthStats.activeDays}
                </Text>{' '}
                Active {monthStats.activeDays === 1 ? 'Day' : 'Days'}
              </Text>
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
                const hasLectures = (data?.byDate?.[dateKey]?.length ?? 0) > 0;

                return (
                  <View key={dateKey} style={styles.dayCellOuter}>
                    <TouchableOpacity
                      onPress={() => setSelectedDateKey(dateKey)}
                      activeOpacity={0.75}
                      style={[
                        styles.dayCell,
                        {
                          backgroundColor: hasLectures ? scheduledBg : 'transparent',
                        },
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
                          {
                            color: hasLectures ? scheduledText : palette.textSecondary,
                          },
                          (isToday || isSelected) && { fontWeight: '700' },
                        ]}
                      >
                        {day}
                      </Text>
                      {hasLectures && !isToday && (
                        <View style={[styles.dotIndicator, { backgroundColor: scheduledDot }]} />
                      )}
                      {isToday && (
                        <View
                          style={[
                            styles.dotIndicator,
                            { backgroundColor: palette.accent },
                          ]}
                        />
                      )}
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Selected Date Lecture List */}
          <View
            style={[
              styles.dayListCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.dayListHeader}>
              <Text style={[styles.dayListTitle, { color: palette.text }]}>
                {selectedDateLabel} · {selectedLectures.length}{' '}
                {selectedLectures.length === 1 ? 'lecture' : 'lectures'}
              </Text>
            </View>

            {selectedLectures.length === 0 ? (
              <View style={styles.emptyDayWrap}>
                <AppIcon name="calendar-clear-outline" size={24} color={palette.textTertiary} />
                <Text style={[styles.emptyDayTitle, { color: palette.text }]}>
                  {selectedDateKey === today.key
                    ? 'No lectures scheduled for today.'
                    : 'No lectures scheduled'}
                </Text>
                <Text style={[styles.emptyDaySub, { color: palette.textSecondary }]}>
                  {data?.summary.totalLectures
                    ? 'Tap any highlighted date or use the arrows to browse other days and months.'
                    : 'No scheduled timetable entries were returned by VCET ERP for this semester.'}
                </Text>
              </View>
            ) : (
              <View style={styles.lecturesStack}>
                {selectedLectures.map((lec) => (
                  <View
                    key={lec.id}
                    style={[
                      styles.lectureCard,
                      {
                        backgroundColor: palette.surfaceSubtle,
                        borderColor: palette.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.lectureTopRow}>
                      <Text style={[styles.lectureSubject, { color: palette.text }]}>
                        {lec.subjectName}
                      </Text>
                      {!!lec.sessionNo && (
                        <View style={[styles.sessionBadge, { backgroundColor: scheduledBg }]}>
                          <Text style={[styles.sessionBadgeText, { color: scheduledText }]}>
                            Session {lec.sessionNo}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.metaRow}>
                      <AppIcon name="time-outline" size={14} color={palette.accent} />
                      <Text style={[styles.metaText, { color: palette.text }]}>
                        {[lec.startTime, lec.endTime].filter(Boolean).join(' – ') || 'Time TBA'}
                      </Text>
                    </View>

                    {!!lec.facultyName && (
                      <View style={styles.metaRow}>
                        <AppIcon name="person-outline" size={14} color={palette.textSecondary} />
                        <Text style={[styles.metaText, { color: palette.textSecondary }]}>
                          {lec.facultyName}
                        </Text>
                      </View>
                    )}

                    {!!lec.classRoom && (
                      <View style={styles.metaRow}>
                        <AppIcon name="location-outline" size={14} color={palette.textSecondary} />
                        <Text style={[styles.metaText, { color: palette.textSecondary }]}>
                          {lec.classRoom}
                        </Text>
                      </View>
                    )}

                    {!!lec.topic && (
                      <Text style={[styles.topicText, { color: palette.textSecondary }]}>
                        Topic: {lec.topic}
                      </Text>
                    )}

                    {!!lec.description && (
                      <Text style={[styles.topicText, { color: palette.textSecondary }]}>
                        {lec.description}
                      </Text>
                    )}

                    {!!lec.meetingLink && (
                      <TouchableOpacity
                        onPress={() => Linking.openURL(lec.meetingLink).catch(() => {})}
                        style={[styles.linkPill, { backgroundColor: palette.accentSoft }]}
                      >
                        <AppIcon name="videocam-outline" size={14} color={palette.accent} />
                        <Text style={[styles.linkPillText, { color: palette.accent }]}>
                          Online Lecture Link
                        </Text>
                      </TouchableOpacity>
                    )}

                    {lec.sharedDocuments.length > 0 && (
                      <Text style={[styles.docsHint, { color: palette.textSecondary }]}>
                        Shared materials: {lec.sharedDocuments.map((d) => d.name).join(', ')}
                      </Text>
                    )}
                  </View>
                ))}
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
  navBtnDisabled: { opacity: 0.4 },
  monthTitle: { fontSize: 16, fontWeight: '700' },
  todayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  todayBtnText: { fontSize: 11, fontWeight: '700' },
  summaryRow: { flexDirection: 'row', gap: 14, paddingHorizontal: 4 },
  summaryText: { fontSize: 12 },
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
  lecturesStack: { gap: 10 },
  lectureCard: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  lectureTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lectureSubject: { flex: 1, fontSize: 15, fontWeight: '700' },
  sessionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  sessionBadgeText: { fontSize: 11, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 13 },
  topicText: { fontSize: 12, marginTop: 2 },
  linkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginTop: 4,
  },
  linkPillText: { fontSize: 12, fontWeight: '600' },
  docsHint: { fontSize: 12, marginTop: 2 },
});
