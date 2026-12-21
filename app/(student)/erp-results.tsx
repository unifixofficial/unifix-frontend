import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import Toast from '@/components/Toast';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';
import { openOrShareErpPdf } from '@/utils/erpPdf';

type ScheduleItem = {
  examScheduleId: string;
  examName: string;
  semesterName: string;
  resultDeclarationDate: string | null;
};

type ResultSubject = {
  subjectCode: string;
  subjectName: string;
  internalMarks: number | null;
  internalMax: number | null;
  externalMarks: number | null;
  externalMax: number | null;
  totalMarks: number | null;
  grade: string | null;
  pointer: number | null;
  creditPoint: number | null;
  earnedCredit: number | null;
  status: string | null;
};

type ResultHistoryItem = {
  examScheduleId: string;
  examName: string;
  semesterName: string;
  sgpa: number | null;
  cgpa: number | null;
  percentage: number | null;
  status: string | null;
};

type ResultsPayload = {
  schedules: ScheduleItem[];
  selectedSchedule: ScheduleItem | null;
  isHeld: boolean;
  heldMessage: string | null;
  summary: {
    seatNo: string | null;
    sgpa: number | null;
    cgpa: number | null;
    percentage: number | null;
    obtainedMarks: number | null;
    outOfMarks: number | null;
    creditsTotal: number | null;
    creditsEarned: number | null;
    status: string | null;
  } | null;
  subjects: ResultSubject[];
  history: ResultHistoryItem[];
};

const ResultSubjectRow = memo(function ResultSubjectRow({
  sub,
  palette,
}: {
  sub: ResultSubject;
  palette: ReturnType<typeof useErpTheme>;
}) {
  const isPass = (sub.status || '').toUpperCase() === 'PASS';
  return (
    <View
      style={[
        styles.subjectCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={styles.subjectTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.subjectName, { color: palette.text }]}>{sub.subjectName}</Text>
          <Text style={[styles.subjectCode, { color: palette.subtext }]}>
            {sub.subjectCode}
            {sub.creditPoint !== null ? ` • ${sub.creditPoint} credits` : ''}
          </Text>
        </View>
        <View
          style={[
            styles.gradePill,
            { backgroundColor: isPass ? palette.goodSoft : palette.dangerSoft },
          ]}
        >
          <Text
            style={[
              styles.gradeText,
              { color: isPass ? palette.good : palette.danger },
            ]}
          >
            {sub.grade || '—'}
          </Text>
        </View>
      </View>

      <View style={[styles.marksRow, { borderTopColor: palette.border }]}>
        <Text style={[styles.markItem, { color: palette.subtext }]}>
          Int:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {sub.internalMarks ?? '—'}
            {sub.internalMax !== null ? `/${sub.internalMax}` : ''}
          </Text>
        </Text>
        <Text style={[styles.markItem, { color: palette.subtext }]}>
          Ext:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {sub.externalMarks ?? '—'}
            {sub.externalMax !== null ? `/${sub.externalMax}` : ''}
          </Text>
        </Text>
        <Text style={[styles.markItem, { color: palette.subtext }]}>
          Total:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {sub.totalMarks ?? '—'}
          </Text>
        </Text>
        <Text style={[styles.markItem, { color: palette.subtext }]}>
          GP:{' '}
          <Text style={{ color: palette.text, fontWeight: '700' }}>
            {sub.pointer ?? '—'}
          </Text>
        </Text>
      </View>
    </View>
  );
});

export default memo(function ErpResultsScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [data, setData] = useState<ResultsPayload | null>(() =>
    uid ? loadErpResourceCache<ResultsPayload>(uid, 'results:v2:latest')?.data ?? null : null
  );
  const dataRef = useRef<ResultsPayload | null>(data);
  dataRef.current = data;
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | undefined>(
    () => data?.selectedSchedule?.examScheduleId
  );
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const loadResults = useCallback(
    async (scheduleId?: string, isRefresh = false) => {
      const cacheKey = `results:v2:${scheduleId || 'latest'}`;
      const cachedEntry = uid ? loadErpResourceCache<ResultsPayload>(uid, cacheKey) : null;
      const cached = cachedEntry?.data ?? null;
      if (cached && !isRefresh) {
        setData(cached);
        dataRef.current = cached;
        if (cached.selectedSchedule?.examScheduleId) {
          setSelectedScheduleId(cached.selectedSchedule.examScheduleId);
        }
        setLoading(false);
      } else if (!isRefresh && !dataRef.current) {
        setLoading(true);
      }
      setError(null);
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && cachedEntry && isErpCacheFresh(cachedEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await erpAPI.getResults(scheduleId, isRefresh);
        const payload: ResultsPayload | null = res?.results ?? null;
        if (payload) {
          setData(payload);
          if (payload.selectedSchedule?.examScheduleId) {
            setSelectedScheduleId(payload.selectedSchedule.examScheduleId);
          }
          if (uid) {
            saveErpResourceCache(uid, cacheKey, payload);
            if (payload.selectedSchedule?.examScheduleId) {
              saveErpResourceCache(uid, `results:v2:${payload.selectedSchedule.examScheduleId}`, payload);
            }
          }
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!dataRef.current && !cached) {
          setError(err?.message || 'Unable to load examination results.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadResults(undefined, false);
  }, [loadResults]);

  const onSelectSchedule = useCallback(
    (id: string) => {
      if (id === selectedScheduleId) return;
      setSelectedScheduleId(id);
      loadResults(id, false);
    },
    [loadResults, selectedScheduleId]
  );

  const handleDownloadResultPdf = useCallback(async () => {
    if (downloadingPdf || !data?.selectedSchedule) return;
    setDownloadingPdf(true);
    setDownloadProgress(0);
    try {
      const schedId = selectedScheduleId || data.selectedSchedule.examScheduleId;
      const examLabel = (data.selectedSchedule.examName || 'Result').replace(/[^a-zA-Z0-9_-]/g, '_');
      const semLabel = (data.selectedSchedule.semesterName || '').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `VCET_Result_${examLabel}${semLabel ? `_Sem_${semLabel}` : ''}.pdf`;

      const result = await openOrShareErpPdf({
        getAuthContext: () => erpAPI.getResultPdfAuthContext(schedId),
        fileName,
        mode: 'download',
        onProgress: setDownloadProgress,
        onSessionExpired: () => handleErpSessionExpired(),
      });
      if (!result.ok && result.message) {
        setToast({
          visible: true,
          message: result.message,
          type: result.noViewer ? 'warning' : 'info',
        });
      } else if (result.ok) {
        setToast({
          visible: true,
          message: 'Result PDF saved to Downloads.',
          type: 'success',
        });
      }
    } catch (err: any) {
      if (isErpSessionExpiredError(err)) {
        await handleErpSessionExpired(
          err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
        );
        return;
      }
      setToast({
        visible: true,
        message: err?.message || 'Could not download result PDF.',
        type: 'error',
      });
    } finally {
      setDownloadingPdf(false);
      setDownloadProgress(null);
    }
  }, [data?.selectedSchedule, downloadingPdf, handleErpSessionExpired, selectedScheduleId]);

  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((t) => ({ ...t, visible: false }))}
      />

      <ErpHeader
        title="Exam Results & Grades"
        subtitle="SGPA, CGPA & subject marks"
        onBack={handleBack}
      />

      {data && data.schedules.length > 0 && (
        <View
          style={[
            styles.scheduleBar,
            { backgroundColor: palette.card, borderBottomColor: palette.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scheduleScroll}
          >
            {data.schedules.map((sc) => {
              const active = sc.examScheduleId === selectedScheduleId;
              return (
                <TouchableOpacity
                  key={sc.examScheduleId}
                  style={[
                    styles.scheduleChip,
                    {
                      backgroundColor: active ? palette.accentSoft : palette.inputBg,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                  onPress={() => onSelectSchedule(sc.examScheduleId)}
                >
                  <Text
                    style={[
                      styles.scheduleChipText,
                      { color: active ? palette.accent : palette.subtext },
                    ]}
                  >
                    {sc.examName} (Sem {sc.semesterName})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={
          loading || error || !data || data.schedules.length === 0 || data.isHeld || !data.summary
            ? []
            : data.subjects
        }
        keyExtractor={(sub, idx) => `${sub.subjectCode}-${idx}`}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: 9 }} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadResults(selectedScheduleId, true);
            }}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
        ListHeaderComponent={
          <View style={styles.column}>
            {loading ? (
              <View style={{ gap: 12 }}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border, gap: 10 },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="50%" height={20} radius={6} />
                  <Skeleton colorMode={colorMode} width="80%" height={14} radius={5} />
                </View>
                {[0, 1, 2, 3].map((i) => (
                  <View
                    key={i}
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border, gap: 8 },
                    ]}
                  >
                    <Skeleton colorMode={colorMode} width="70%" height={15} radius={6} />
                    <Skeleton colorMode={colorMode} width="55%" height={12} radius={5} />
                  </View>
                ))}
              </View>
            ) : error ? (
              <ErpStateView
                icon="alert-circle-outline"
                title="Unable to Load Results"
                message={error}
                tone="error"
                actionLabel="Retry"
                onAction={() => loadResults(selectedScheduleId, false)}
              />
            ) : !data || data.schedules.length === 0 ? (
              <ErpStateView
                icon="ribbon-outline"
                title="No Results Published"
                message="No semester examination results are published for your ERP account yet."
              />
            ) : data.isHeld ? (
              <ErpStateView
                icon="lock-closed-outline"
                title="Result Held"
                message={
                  data.heldMessage ||
                  'Your result is currently held. Please contact the Examination Section.'
                }
              />
            ) : !data.summary || data.subjects.length === 0 ? (
              <ErpStateView
                icon="document-outline"
                title="No Marks Available"
                message="Marks for this examination schedule have not been published yet."
              />
            ) : (
              <View style={{ gap: 14, marginBottom: 10 }}>
                {/* Summary Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.summaryTop}>
                    <View>
                      <Text style={[styles.summaryLabel, { color: palette.subtext }]}>
                        {data.selectedSchedule?.examName} • Sem {data.selectedSchedule?.semesterName}
                      </Text>
                      <Text style={[styles.summarySgpa, { color: palette.text }]}>
                        SGPA {data.summary.sgpa !== null ? data.summary.sgpa.toFixed(2) : '—'}
                      </Text>
                    </View>
                    {!!data.summary.status && (
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor:
                              data.summary.status.toUpperCase() === 'PASS'
                                ? palette.goodSoft
                                : palette.dangerSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            {
                              color:
                                data.summary.status.toUpperCase() === 'PASS'
                                  ? palette.good
                                  : palette.danger,
                            },
                          ]}
                        >
                          {data.summary.status}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.statsGrid, { borderTopColor: palette.border }]}>
                    <View style={styles.statCell}>
                      <Text style={[styles.statLabel, { color: palette.subtext }]}>CGPA</Text>
                      <Text style={[styles.statVal, { color: palette.text }]}>
                        {data.summary.cgpa !== null ? data.summary.cgpa.toFixed(2) : '—'}
                      </Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={[styles.statLabel, { color: palette.subtext }]}>Percentage</Text>
                      <Text style={[styles.statVal, { color: palette.text }]}>
                        {data.summary.percentage !== null ? `${data.summary.percentage}%` : '—'}
                      </Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={[styles.statLabel, { color: palette.subtext }]}>Marks</Text>
                      <Text style={[styles.statVal, { color: palette.text }]}>
                        {data.summary.obtainedMarks !== null && data.summary.outOfMarks !== null
                          ? `${data.summary.obtainedMarks}/${data.summary.outOfMarks}`
                          : '—'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleDownloadResultPdf}
                    disabled={downloadingPdf}
                    activeOpacity={0.8}
                    style={[
                      styles.pdfBtn,
                      {
                        backgroundColor: palette.accentSoft,
                        borderColor: palette.accentBorder,
                      },
                    ]}
                  >
                    {downloadingPdf ? (
                      <ActivityIndicator
                        size="small"
                        color={palette.accent}
                        style={styles.btnSpinner}
                      />
                    ) : (
                      <AppIcon
                        name="download-outline"
                        size={16}
                        color={palette.accent}
                        style={{ flexShrink: 0 }}
                      />
                    )}
                    <Text
                      style={[
                        styles.pdfBtnText,
                        { color: palette.accent },
                        downloadingPdf && styles.pdfBtnTextCompact,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {downloadingPdf
                        ? `Saving${
                            downloadProgress !== null &&
                            downloadProgress > 0 &&
                            downloadProgress < 100
                              ? ` ${downloadProgress}%`
                              : ''
                          }`
                        : 'Download Result PDF'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                  SUBJECT PERFORMANCE
                </Text>
              </View>
            )}
          </View>
        }
        renderItem={({ item: sub }) => (
          <View style={styles.column}>
            <ResultSubjectRow sub={sub} palette={palette} />
          </View>
        )}
        ListFooterComponent={
          !loading && !error && data && data.history.length > 1 && data.summary && data.subjects.length > 0 ? (
            <View style={[styles.column, { marginTop: 14, gap: 10 }]}>
              <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                SEMESTER HISTORY
              </Text>
              <View
                style={[
                  styles.historyCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                {data.history.map((h, idx) => (
                  <TouchableOpacity
                    key={h.examScheduleId}
                    style={[
                      styles.historyRow,
                      idx < data.history.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: palette.border,
                      },
                    ]}
                    onPress={() => onSelectSchedule(h.examScheduleId)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.historyTitle, { color: palette.text }]}>
                        Sem {h.semesterName} • {h.examName}
                      </Text>
                      <Text style={[styles.historySub, { color: palette.subtext }]}>
                        {h.percentage !== null ? `${h.percentage}%` : ''}
                        {h.status ? ` • ${h.status}` : ''}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.historySgpa, { color: palette.accent }]}>
                        SGPA {h.sgpa !== null ? h.sgpa.toFixed(2) : '—'}
                      </Text>
                      <Text style={[styles.historyCgpa, { color: palette.muted }]}>
                        CGPA {h.cgpa !== null ? h.cgpa.toFixed(2) : '—'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  scheduleBar: {
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  scheduleScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  scheduleChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    justifyContent: 'center',
  },
  scheduleChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  summarySgpa: {
    fontSize: 26,
    fontWeight: '800',
    marginTop: 2,
    letterSpacing: -0.4,
  },
  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statsGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  statCell: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  statVal: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginLeft: 2,
  },
  subjectCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  subjectTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  subjectName: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  subjectCode: {
    fontSize: 12,
    marginTop: 2,
  },
  gradePill: {
    minWidth: 40,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
  },
  gradeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  marksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 9,
  },
  markItem: {
    fontSize: 12,
  },
  historyCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 54,
  },
  historyTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  historySub: {
    fontSize: 12,
    marginTop: 2,
  },
  historySgpa: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  historyCgpa: {
    fontSize: 11.5,
    marginTop: 2,
  },
  pdfBtn: {
    width: '100%',
    height: 44,
    minWidth: 0,
    marginTop: 16,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  btnSpinner: {
    transform: [{ scale: 0.8 }],
    flexShrink: 0,
  },
  pdfBtnText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  pdfBtnTextCompact: {
    fontSize: 12.5,
  },
});
