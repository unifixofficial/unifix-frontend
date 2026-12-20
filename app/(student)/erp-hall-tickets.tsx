import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import Toast from '@/components/Toast';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';
import { openOrShareErpPdf, promptPdfRetry } from '@/utils/erpPdf';

type ExamScheduleOption = {
  examScheduleId: string;
  examName: string;
  semesterId: string;
  semesterName: string;
  courseName: string;
  isActiveWindow: boolean;
  isHandicapExam: boolean;
  resultDeclarationDate: string;
};

type HallTicketsPayload = {
  schedules: ExamScheduleOption[];
  selectedSchedule: {
    examScheduleId: string;
    examName: string;
    semesterId: string;
    semesterName: string;
    isActiveWindow: boolean;
  } | null;
  status: {
    available: boolean;
    eligible: boolean;
    message: string;
    minRequiredAttendance: number | null;
    examScheduleId: string;
    examScheduleSyllabusId: string;
    semesterId: string;
    isHandicapExam: boolean;
    instituteId: string;
  };
  summary: {
    activeWindowCount: number;
    totalSchedulesCount: number;
  };
  lastSyncedAt?: string;
};

export default memo(function ErpHallTicketsScreen() {
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<HallTicketsPayload | null>(() =>
    uid ? loadErpResourceCache<HallTicketsPayload>(uid, 'hall_tickets:default')?.data ?? null : null
  );
  const dataRef = useRef<HallTicketsPayload | null>(data);
  dataRef.current = data;

  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'view' | 'download' | 'share' | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const loadData = useCallback(
    async (scheduleId?: string, isRefresh = false) => {
      if (!isRefresh && !dataRef.current) setLoading(true);
      setError(null);
      try {
        const res = await erpAPI.getHallTickets(scheduleId, isRefresh);
        const next: HallTicketsPayload | null = res?.hallTickets ?? null;
        if (next) {
          setData(next);
          if (uid) {
            saveErpResourceCache(uid, `hall_tickets:${scheduleId || 'default'}`, next);
          }
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        setError(err?.message || 'Unable to load hall ticket status from VCET ERP.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadData(selectedScheduleId, false);
  }, [selectedScheduleId, loadData]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(selectedScheduleId, true);
  }, [selectedScheduleId, loadData]);

  const handleOpenHallTicket = useCallback(
    async (mode: 'view' | 'download' | 'share') => {
      if (!data?.status.eligible || busyMode) return;
      setBusyMode(mode);
      setDownloadProgress(0);
      try {
        const { examScheduleId, examScheduleSyllabusId, semesterId, isHandicapExam } = data.status;
        const examLabel = (data.selectedSchedule?.examName || 'Exam').replace(/[^a-zA-Z0-9_-]/g, '_');
        const result = await openOrShareErpPdf({
          getAuthContext: () =>
            erpAPI.getHallTicketPdfAuthContext({
              examScheduleId,
              examScheduleSyllabusId,
              semesterId,
              isHandicapExam,
            }),
          fileName: `VCET_Hall_Ticket_${examLabel}.pdf`,
          mode,
          onProgress: setDownloadProgress,
          onSessionExpired: () => handleErpSessionExpired(),
        });
        if (!result.ok && result.message && !result.noViewer) {
          setToast({ visible: true, message: result.message, type: 'info' });
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        const msg = err?.message || 'Could not open hall ticket PDF.';
        setToast({ visible: true, message: msg, type: 'error' });
        promptPdfRetry('Hall Ticket PDF Error', msg, () => {
          handleOpenHallTicket(mode);
        });
      } finally {
        setBusyMode(null);
        setDownloadProgress(null);
      }
    },
    [busyMode, data, handleErpSessionExpired]
  );

  const colorMode = palette.isDark ? 'dark' : 'light';
  const activeId = selectedScheduleId || data?.selectedSchedule?.examScheduleId;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={palette.isDark ? 'light-content' : 'dark-content'} />
      <ErpHeader
        title="Hall Tickets"
        subtitle="Examination admit cards"
        onBack={handleBack}
      />

      {loading && !data ? (
        <View style={styles.skeletonWrap}>
          <Skeleton colorMode={colorMode} width="100%" height={44} radius={12} />
          <Skeleton colorMode={colorMode} width="100%" height={160} radius={16} />
        </View>
      ) : error && !data ? (
        <ErpStateView
          icon="cloud-offline-outline"
          title="Could not load hall tickets"
          message={error}
          actionLabel="Retry"
          onAction={() => loadData(selectedScheduleId, true)}
        />
      ) : (data?.schedules.length ?? 0) === 0 ? (
        <ErpStateView
          icon="ticket-outline"
          title="No examinations scheduled"
          message={
            data?.status.message ||
            'No examination schedules are currently available on your VCET ERP account.'
          }
          actionLabel="Refresh"
          onAction={handleRefresh}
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
          {/* Examination Selector */}
          <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
            SELECT EXAMINATION
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {data!.schedules.map((sc) => {
              const active = activeId === sc.examScheduleId;
              return (
                <TouchableOpacity
                  key={sc.examScheduleId}
                  onPress={() => setSelectedScheduleId(sc.examScheduleId)}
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
                    {sc.examName}
                    {sc.semesterName ? ` · Sem ${sc.semesterName}` : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Status & PDF Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <View style={[styles.iconCircle, { backgroundColor: palette.accentSoft }]}>
                <Ionicons
                  name={data!.status.eligible ? 'checkmark-circle-outline' : 'ticket-outline'}
                  size={24}
                  color={data!.status.eligible ? palette.success : palette.accent}
                />
              </View>
              <View style={styles.cardTitleWrap}>
                <Text style={[styles.examTitle, { color: palette.text }]}>
                  {data!.selectedSchedule?.examName || 'Examination'}
                </Text>
                {!!data!.selectedSchedule?.semesterName && (
                  <Text style={[styles.examMeta, { color: palette.textSecondary }]}>
                    Semester {data!.selectedSchedule.semesterName}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: data!.status.eligible
                      ? palette.success + '22'
                      : palette.surfaceSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    {
                      color: data!.status.eligible ? palette.success : palette.textSecondary,
                    },
                  ]}
                >
                  {data!.status.eligible ? 'Ready' : 'Unavailable'}
                </Text>
              </View>
            </View>

            <Text style={[styles.statusMessage, { color: palette.textSecondary }]}>
              {data!.status.message}
            </Text>

            {data!.status.eligible && (() => {
              const pctLabel =
                downloadProgress !== null && downloadProgress > 0 && downloadProgress < 100
                  ? ` (${downloadProgress}%)`
                  : '';
              return (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    onPress={() => handleOpenHallTicket('view')}
                    disabled={Boolean(busyMode)}
                    style={[
                      styles.actionBtn,
                      { backgroundColor: palette.accent, borderColor: palette.accent },
                    ]}
                  >
                    {busyMode === 'view' ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />
                    )}
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                      {busyMode === 'view' ? `Opening${pctLabel}...` : 'View PDF'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOpenHallTicket('download')}
                    disabled={Boolean(busyMode)}
                    style={[
                      styles.actionBtn,
                      { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                    ]}
                  >
                    {busyMode === 'download' ? (
                      <ActivityIndicator size="small" color={palette.text} />
                    ) : (
                      <Ionicons name="download-outline" size={16} color={palette.text} />
                    )}
                    <Text style={[styles.actionBtnText, { color: palette.text }]}>
                      {busyMode === 'download' ? `Saving${pctLabel}...` : 'Download'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleOpenHallTicket('share')}
                    disabled={Boolean(busyMode)}
                    style={[
                      styles.shareBtn,
                      { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                    ]}
                  >
                    {busyMode === 'share' ? (
                      <ActivityIndicator size="small" color={palette.text} />
                    ) : (
                      <Ionicons name="share-outline" size={16} color={palette.text} />
                    )}
                  </TouchableOpacity>
                </View>
              );
            })()}
          </View>
        </ScrollView>
      )}

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((t) => ({ ...t, visible: false }))}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  skeletonWrap: { padding: 16, gap: 12 },
  scroll: { padding: 16, gap: 12 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleWrap: { flex: 1, gap: 2 },
  examTitle: { fontSize: 16, fontWeight: '700' },
  examMeta: { fontSize: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  statusMessage: { fontSize: 13, lineHeight: 19 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontWeight: '600' },
  shareBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
});
