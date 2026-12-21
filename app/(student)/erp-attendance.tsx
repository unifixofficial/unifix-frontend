import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from '@/components/Toast';
import { AttendanceProgress, computeAttendanceRecovery } from '@/components/erp/AttendanceProgress';
import { AttendanceRecoveryCalculator } from '@/components/erp/AttendanceRecoveryCalculator';
import { AttendanceTrendChart } from '@/components/erp/AttendanceTrendChart';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { SemesterSelector, type TermOption } from '@/components/erp/SemesterSelector';
import {
  type DailyAttendanceLogMap,
  SubjectAttendanceCalendar,
} from '@/components/erp/SubjectAttendanceCalendar';
import {
  inferSubjectType,
  type SubjectAttendanceItem,
  SubjectAttendanceRow,
} from '@/components/erp/SubjectAttendanceRow';
import ErpAttendanceSkeleton from '@/components/skeleton/ErpAttendanceSkeleton';
import { ScreenContainer, ThemedBottomSheet } from '@/components/ui';
import { isErpFeatureEnabled } from '@/constants/erpConfig';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { useAppTheme } from '@/theme';
import { loadUserCache } from '@/utils/cache';
import {
  clearErpLocalState,
  isErpCacheFresh,
  loadErpResourceCache,
  saveErpResourceCache,
} from '@/utils/erpCache';

type AttendanceData = {
  student: {
    name: string | null;
    rollNumber: string | null;
    department: string | null;
    semester: string | null;
  };
  overall: {
    attended: number;
    conducted: number;
    percentage: number;
  };
  subjects: SubjectAttendanceItem[];
  lastSyncedAt: string | null;
};

type SortKey = 'pct-asc' | 'pct-desc' | 'name';
type FilterKey = 'all' | 'theory' | 'practical' | 'below';

const SORT_LABELS: Record<SortKey, string> = {
  'pct-asc': 'Low–High',
  'pct-desc': 'High–Low',
  name: 'A–Z',
};

function formatSyncLabel(iso: string | null): string {
  if (!iso) return 'Synced recently';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Synced recently';
  return `Synced ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}

export default memo(function ErpAttendanceScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();
  const erpEnabled = isErpFeatureEnabled();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [attendance, setAttendance] = useState<AttendanceData | null>(() =>
    uid ? loadErpResourceCache<AttendanceData>(uid, 'attendance')?.data ?? null : null
  );
  const attendanceRef = useRef<AttendanceData | null>(attendance);
  attendanceRef.current = attendance;

  const [terms, setTerms] = useState<TermOption[]>(() =>
    uid ? loadErpResourceCache<TermOption[]>(uid, 'terms')?.data ?? [] : []
  );
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(() => !attendance);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('pct-asc');
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [filterBy, setFilterBy] = useState<FilterKey>('all');

  const [calendarSubject, setCalendarSubject] = useState<SubjectAttendanceItem | null>(null);
  const [calendarLogs, setCalendarLogs] = useState<DailyAttendanceLogMap | null>(null);
  const [calendarMeta, setCalendarMeta] = useState<{
    startDate?: string | null;
    endDate?: string | null;
  }>({});
  const [loadingCalendarLogs, setLoadingCalendarLogs] = useState(false);
  const [calendarLogsError, setCalendarLogsError] = useState<string | null>(null);
  const logsCacheRef = useRef<
    Map<string, { dailyLogs: DailyAttendanceLogMap; startDate?: string | null; endDate?: string | null }>
  >(new Map());
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [simAttend, setSimAttend] = useState(0);
  const [simMiss, setSimMiss] = useState(0);

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const fetchAttendance = useCallback(
    async (isRefresh = false, targetTerm?: TermOption) => {
      if (!erpEnabled) {
        setLoading(false);
        setRefreshing(false);
        setError('VCET ERP integration is currently disabled pending verification.');
        return;
      }

      if (!isRefresh && !attendanceRef.current) setLoading(true);
      setError(null);
      // Term-specific loads always fetch; only the default view is gated.
      const attendanceEntry = !targetTerm && uid ? loadErpResourceCache<AttendanceData>(uid, 'attendance') : null;
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && attendanceEntry?.data && isErpCacheFresh(attendanceEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      try {
        if (targetTerm && !targetTerm.isCurrent) {
          const subRes = await erpAPI.getSubjects(targetTerm.termId, isRefresh);
          const list: any[] = Array.isArray(subRes?.subjects) ? subRes.subjects : [];
          const normalizedSubs: SubjectAttendanceItem[] = list.map((s) => ({
            code: s.code || '',
            name: s.name || 'Subject',
            faculty: s.facultyName || null,
            type: s.category || '',
            attended: Number(s.attended || 0),
            conducted: Number(s.conducted || 0),
            percentage:
              Number(s.conducted || 0) > 0
                ? Number(((Number(s.attended || 0) / Number(s.conducted || 0)) * 100).toFixed(2))
                : 0,
          }));
          const activeList = normalizedSubs.filter((s) => s.conducted > 0);
          const attended = activeList.reduce((acc, s) => acc + s.attended, 0);
          const conducted = activeList.reduce((acc, s) => acc + s.conducted, 0);
          const pct = conducted > 0 ? Number(((attended / conducted) * 100).toFixed(2)) : 0;
          setAttendance({
            student: attendanceRef.current?.student ?? {
              name: null,
              rollNumber: null,
              department: null,
              semester: targetTerm.name,
            },
            overall: { attended, conducted, percentage: pct },
            subjects: activeList,
            lastSyncedAt: new Date().toISOString(),
          });
          return;
        }

        const [attRes, termsRes, subjRes] = await Promise.all([
          erpAPI.getAttendance(isRefresh),
          erpAPI.getTerms(false).catch(() => null),
          erpAPI.getSubjects(undefined, false).catch(() => null),
        ]);

        const payload: AttendanceData | null = attRes?.attendance ?? attRes?.data?.attendance ?? null;
        if (!payload) {
          if (!attendanceRef.current) setError('No attendance payload was returned by VCET ERP.');
          return;
        }

        // Enrich subjects with faculty & category when subjects metadata is present
        const subMetaMap = new Map<string, any>();
        if (Array.isArray(subjRes?.subjects)) {
          for (const sm of subjRes.subjects) {
            if (sm.code) subMetaMap.set(String(sm.code).toUpperCase(), sm);
          }
        }
        const enrichedSubjects: SubjectAttendanceItem[] = payload.subjects.map((s) => {
          const meta = subMetaMap.get(String(s.code || '').toUpperCase());
          return {
            ...s,
            faculty: s.faculty || meta?.facultyName || null,
            type: s.type || meta?.category || '',
          };
        });

        const nextData: AttendanceData = { ...payload, subjects: enrichedSubjects };
        setAttendance(nextData);
        if (uid) saveErpResourceCache(uid, 'attendance', nextData);

        if (Array.isArray(termsRes?.terms) && termsRes.terms.length > 0) {
          setTerms(termsRes.terms);
          const cur = termsRes.terms.find((t: TermOption) => t.isCurrent) || termsRes.terms[0];
          if (cur) setSelectedTermId((prev) => prev || cur.termId);
          if (uid) saveErpResourceCache(uid, 'terms', termsRes.terms);
        }

        if (isRefresh) {
          logsCacheRef.current.clear();
          setToast({ visible: true, message: 'Attendance updated', type: 'success' });
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          clearErpLocalState();
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (attendanceRef.current) {
          setToast({
            visible: true,
            message: err?.message || 'Unable to sync fresh attendance. Showing saved data.',
            type: 'warning',
          });
        } else {
          setError(err?.message || 'Unable to load attendance right now. Pull down to retry.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [erpEnabled, handleErpSessionExpired, uid]
  );

  useEffect(() => {
    fetchAttendance(false);
  }, [fetchAttendance]);

  const loadSubjectLogs = useCallback(
    async (subject: SubjectAttendanceItem, forceRefresh = false) => {
      if (!subject.code) {
        setCalendarLogs(null);
        setCalendarLogsError('Subject code unavailable for date-wise logs.');
        return;
      }
      const cacheKey = `${selectedTermId || 'current'}:${subject.code.toUpperCase()}`;
      if (!forceRefresh) {
        const cached = logsCacheRef.current.get(cacheKey);
        if (cached) {
          setCalendarLogs(cached.dailyLogs);
          setCalendarMeta({ startDate: cached.startDate, endDate: cached.endDate });
          setCalendarLogsError(null);
          setLoadingCalendarLogs(false);
          return;
        }
      }

      setLoadingCalendarLogs(true);
      setCalendarLogsError(null);
      setCalendarLogs(null);

      try {
        const res = await erpAPI.getSubjectAttendanceLogs(
          subject.code,
          selectedTermId,
          forceRefresh
        );
        const logsPayload = res?.logs ?? res?.data?.logs ?? null;
        if (!logsPayload || typeof logsPayload.dailyLogs !== 'object') {
          setCalendarLogsError('Attendance logs are unavailable from VCET ERP.');
          return;
        }
        const entry = {
          dailyLogs: logsPayload.dailyLogs as DailyAttendanceLogMap,
          startDate: logsPayload.semesterStartDate ?? null,
          endDate: logsPayload.semesterEndDate ?? null,
        };
        logsCacheRef.current.set(cacheKey, entry);
        setCalendarLogs(entry.dailyLogs);
        setCalendarMeta({ startDate: entry.startDate, endDate: entry.endDate });
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          clearErpLocalState();
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        setCalendarLogsError(err?.message || 'Unable to load lecture logs right now.');
      } finally {
        setLoadingCalendarLogs(false);
      }
    },
    [handleErpSessionExpired, selectedTermId]
  );

  const handleOpenSubjectCalendar = useCallback(
    (subject: SubjectAttendanceItem) => {
      setCalendarSubject(subject);
      void loadSubjectLogs(subject, false);
    },
    [loadSubjectLogs]
  );

  const handleSelectTerm = useCallback(
    (term: TermOption) => {
      setSelectedTermId(term.termId);
      setToast({ visible: true, message: `Switched to ${term.name}`, type: 'info' });
      fetchAttendance(false, term);
    },
    [fetchAttendance]
  );

  const filteredSubjects = useMemo(() => {
    const raw = attendance?.subjects ?? [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = raw.filter((s) => {
      const okSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.faculty || '').toLowerCase().includes(q);
      if (!okSearch) return false;
      if (filterBy === 'below') return s.percentage < 75;
      if (filterBy === 'theory') return inferSubjectType(s) === 'theory';
      if (filterBy === 'practical') return inferSubjectType(s) === 'practical';
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'pct-asc') return a.percentage - b.percentage;
      if (sortBy === 'pct-desc') return b.percentage - a.percentage;
      return a.name.localeCompare(b.name);
    });
  }, [attendance?.subjects, filterBy, searchQuery, sortBy]);

  const attendedTotal = attendance?.overall.attended ?? 0;
  const conductedTotal = attendance?.overall.conducted ?? 0;
  const absentTotal = Math.max(0, conductedTotal - attendedTotal);
  const overallPct = attendance?.overall.percentage ?? 0;
  const recovery = computeAttendanceRecovery(attendedTotal, conductedTotal);
  const heroColor =
    recovery.tier === 'ok'
      ? colors.success
      : recovery.tier === 'warn'
      ? colors.warning
      : colors.danger;
  const heroBg =
    recovery.tier === 'ok'
      ? colors.successSoft
      : recovery.tier === 'warn'
      ? colors.warningSoft
      : colors.dangerSoft;

  return (
    <ScreenContainer>
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
      />

      {/* Compact Sticky Native Header with Integrated Semester Selector */}
      <View
        style={[
          styles.topbar,
          {
            paddingTop: Math.max(insets.top + 8, 12),
            backgroundColor: colors.bg,
            borderBottomColor: scrolled ? colors.divider : 'transparent',
          },
        ]}
      >
        <View style={styles.topbarLeft}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.navBtn}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <AppIcon name="chevron-back" size={21} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topbarTitle, { color: colors.text }]}>Attendance</Text>
        </View>

        <View style={styles.topbarRight}>
          <SemesterSelector
            terms={terms}
            selectedTermId={selectedTermId}
            fallbackLabel={attendance?.student.semester}
            onSelectTerm={handleSelectTerm}
          />
          <TouchableOpacity
            onPress={() => {
              setRefreshing(true);
              const selectedTerm = terms.find((t) => t.termId === selectedTermId);
              fetchAttendance(true, selectedTerm);
            }}
            style={styles.navBtn}
            disabled={refreshing}
            accessibilityRole="button"
            accessibilityLabel="Sync attendance"
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh-outline" size={18} color={colors.text} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ScrollView contentContainerStyle={styles.loadingWrap}>
          <ErpAttendanceSkeleton />
        </ScrollView>
      ) : error && !attendance ? (
        <View style={styles.errorWrap}>
          <ErpStateView
            icon="alert-circle-outline"
            title="Unable to Load Attendance"
            message={error}
            tone="error"
            actionLabel="Retry"
            onAction={() => fetchAttendance(true)}
            secondaryLabel="Go Back"
            onSecondaryAction={handleBack}
          />
        </View>
      ) : (
        <FlatList
          data={filteredSubjects}
          keyExtractor={(item, idx) => `${item.code}-${item.name}-${idx}`}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            if (y > 6 && !scrolled) setScrolled(true);
            else if (y <= 6 && scrolled) setScrolled(false);
          }}
          scrollEventThrottle={32}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 28, 36) }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                const selectedTerm = terms.find((t) => t.termId === selectedTermId);
                fetchAttendance(true, selectedTerm);
              }}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
          ListHeaderComponent={
            <View>
              {/* Open Typography-Driven Hero Attendance Block */}
              <View style={[styles.hero, { borderBottomColor: colors.divider }]}>
                <View style={styles.heroTop}>
                  <View>
                    <Text style={[styles.heroLabel, { color: colors.textSecondary }]}>
                      OVERALL ATTENDANCE
                    </Text>
                    <Text style={[styles.heroPct, { color: heroColor }]}>
                      {overallPct.toFixed(2)}%
                    </Text>
                  </View>
                  <View style={[styles.statusTag, { backgroundColor: heroBg }]}>
                    <Text style={[styles.statusTagText, { color: heroColor }]}>
                      {recovery.statusLabel}
                    </Text>
                  </View>
                </View>

                <AttendanceProgress
                  percentage={overallPct}
                  attended={attendedTotal}
                  conducted={conductedTotal}
                />

                <View style={[styles.statsRow, { borderTopColor: colors.dividerLight }]}>
                  <View style={styles.statCol}>
                    <Text style={[styles.statVal, { color: colors.success }]}>
                      {attendedTotal}
                    </Text>
                    <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Present</Text>
                  </View>
                  <View
                    style={[
                      styles.statCol,
                      styles.statColDivided,
                      { borderLeftColor: colors.divider },
                    ]}
                  >
                    <Text style={[styles.statVal, { color: colors.danger }]}>
                      {absentTotal}
                    </Text>
                    <Text style={[styles.statLbl, { color: colors.textSecondary }]}>Absent</Text>
                  </View>
                  <View
                    style={[
                      styles.statCol,
                      styles.statColDivided,
                      { borderLeftColor: colors.divider },
                    ]}
                  >
                    <Text style={[styles.statVal, { color: colors.text }]}>
                      {conductedTotal}
                    </Text>
                    <Text style={[styles.statLbl, { color: colors.textSecondary }]}>
                      Total Classes
                    </Text>
                  </View>
                </View>
              </View>

              {/* Subject Trends & Recovery Insights */}
              <AttendanceTrendChart
                subjects={attendance?.subjects ?? []}
                onOpenInsights={() => {
                  setSimAttend(0);
                  setSimMiss(0);
                  setInsightsOpen(true);
                }}
              />

              {/* Subjects Toolbar & Filters */}
              <View style={styles.subjectsHeader}>
                <View style={styles.secHead}>
                  <Text style={[styles.secTitle, { color: colors.text }]}>Subjects</Text>
                  <Text style={[styles.countText, { color: colors.textSecondary }]}>
                    {filteredSubjects.length} total
                  </Text>
                </View>

                <View style={styles.toolbar}>
                  <View
                    style={[
                      styles.searchWrap,
                      { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                    ]}
                  >
                    <AppIcon name="search" size={15} color={colors.textTertiary} />
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Search name or code"
                      placeholderTextColor={colors.textTertiary}
                      style={[styles.searchInput, { color: colors.text }]}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>

                  <TouchableOpacity
                    onPress={() => setSortSheetOpen(true)}
                    style={[styles.sortBtn, { backgroundColor: colors.surfaceSubtle }]}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.sortText, { color: colors.text }]}>
                      {SORT_LABELS[sortBy]}
                    </Text>
                    <AppIcon name="chevron-down" size={13} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={[styles.filterBar, { borderBottomColor: colors.divider }]}
                  contentContainerStyle={styles.filterContent}
                >
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'theory', label: 'Theory' },
                      { key: 'practical', label: 'Practical' },
                      { key: 'below', label: 'Below 75%' },
                    ] as { key: FilterKey; label: string }[]
                  ).map((tab) => {
                    const active = filterBy === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        onPress={() => setFilterBy(tab.key)}
                        style={[
                          styles.filterTab,
                          active && { borderBottomColor: colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterTabText,
                            { color: active ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No matching subjects found.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={styles.rowWrap}>
              <SubjectAttendanceRow
                item={item}
                isLast={index === filteredSubjects.length - 1}
                onPress={handleOpenSubjectCalendar}
              />
            </View>
          )}
          ListFooterComponent={
            <View style={[styles.footerUtil, { borderTopColor: colors.divider }]}>
              <Text style={[styles.footerSyncText, { color: colors.textSecondary }]}>
                {formatSyncLabel(attendance?.lastSyncedAt ?? null)}
              </Text>
              <Text style={[styles.footerSyncText, { color: colors.textTertiary }]}>
                Tap any subject for details
              </Text>
            </View>
          }
        />
      )}

      {/* Sort Bottom Sheet */}
      <ThemedBottomSheet
        visible={sortSheetOpen}
        title="Sort Subjects"
        onClose={() => setSortSheetOpen(false)}
      >
        <View style={{ gap: 8 }}>
          {(['pct-asc', 'pct-desc', 'name'] as SortKey[]).map((key) => {
            const active = sortBy === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => {
                  setSortBy(key);
                  setSortSheetOpen(false);
                }}
                style={[
                  styles.sortOption,
                  {
                    backgroundColor: active ? colors.accentSoftBg : colors.surfaceSubtle,
                    borderColor: active ? colors.accentBorder : colors.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.sortOptionText, { color: colors.text }]}>
                  {key === 'pct-asc'
                    ? 'Attendance: Low to High'
                    : key === 'pct-desc'
                    ? 'Attendance: High to Low'
                    : 'Course Name: A–Z'}
                </Text>
                {active && <AppIcon name="checkmark-circle" size={18} color={colors.accent} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </ThemedBottomSheet>

      {/* Subject Calendar & Recovery Bottom Sheet */}
      <SubjectAttendanceCalendar
        subject={calendarSubject}
        semesterStartDate={
          calendarMeta.startDate ?? terms.find((t) => t.termId === selectedTermId)?.startDate
        }
        semesterEndDate={
          calendarMeta.endDate ?? terms.find((t) => t.termId === selectedTermId)?.endDate
        }
        dailyLogs={calendarLogs}
        loadingLogs={loadingCalendarLogs}
        logsError={calendarLogsError}
        onRetryLogs={
          calendarSubject ? () => void loadSubjectLogs(calendarSubject, true) : undefined
        }
        onClose={() => {
          setCalendarSubject(null);
          setCalendarLogs(null);
          setCalendarLogsError(null);
        }}
      />

      {/* Attendance Insights & Calculator Sheet */}
      <AttendanceRecoveryCalculator
        visible={insightsOpen}
        semesterLabel={
          terms.find((t) => t.termId === selectedTermId)?.name ||
          attendance?.student.semester ||
          'Current Semester'
        }
        attended={attendedTotal}
        conducted={conductedTotal}
        subjects={attendance?.subjects ?? []}
        simAttend={simAttend}
        simMiss={simMiss}
        onStepAttend={(d) => setSimAttend((prev) => Math.max(0, prev + d))}
        onStepMiss={(d) => setSimMiss((prev) => Math.max(0, prev + d))}
        onClose={() => setInsightsOpen(false)}
      />
    </ScreenContainer>
  );
});

const styles = StyleSheet.create({
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  topbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topbarTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  topbarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loadingWrap: {
    padding: 16,
  },
  errorWrap: {
    padding: 16,
  },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
    borderBottomWidth: 1,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  heroPct: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1.4,
    lineHeight: 48,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  statusTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    marginTop: 4,
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  statCol: {
    flex: 1,
    gap: 2,
  },
  statColDivided: {
    paddingLeft: 14,
    borderLeftWidth: 1,
  },
  statVal: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '500',
  },
  subjectsHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  secTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  countText: {
    fontSize: 11.5,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchWrap: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    paddingVertical: 7,
  },
  sortBtn: {
    borderRadius: 10,
    paddingHorizontal: 11,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sortText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  filterBar: {
    borderBottomWidth: 1,
    marginBottom: 4,
  },
  filterContent: {
    gap: 16,
  },
  filterTab: {
    paddingVertical: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rowWrap: {
    paddingHorizontal: 20,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
  },
  footerUtil: {
    marginHorizontal: 20,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerSyncText: {
    fontSize: 11.5,
  },
  sortOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  sortOptionText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
