import React, { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConfirmModal from '@/components/ConfirmModal';
import Toast from '@/components/Toast';
import ErpAttendanceSkeleton from '@/components/skeleton/ErpAttendanceSkeleton';
import { isErpFeatureEnabled } from '@/constants/erpConfig';
import { getAttendanceTone, useErpTheme } from '@/constants/erpTheme';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { clearErpSessionId, getErpSessionId } from '@/utils/secureAuth';

type SubjectAttendance = {
  code: string;
  name: string;
  attended: number;
  conducted: number;
  percentage: number;
};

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
  subjects: SubjectAttendance[];
  lastSyncedAt: string | null;
};

function formatSyncTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ErpAttendanceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<AttendanceData | null>(null);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const erpEnabled = isErpFeatureEnabled();

  useEffect(() => {
    const cached = loadUserCache();
    if (cached?.role && cached.role !== 'student') {
      router.replace('/(student)/Home' as any);
    }
  }, [router]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(student)/Home' as any);
    }
    return true;
  }, [router]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => sub.remove();
  }, [handleBack]);

  const handleErpExpiry = useCallback(async () => {
    // Only clear the ERP session — never log the user out of UniFiX.
    await clearErpSessionId();
    setToast({
      visible: true,
      message: 'Your VCET ERP session expired. Please log in to ERP again.',
      type: 'warning',
    });
    setTimeout(() => {
      router.replace('/(student)/erp-login' as any);
    }, 600);
  }, [router]);

  const fetchAttendance = useCallback(
    async (isRefresh = false) => {
      if (!erpEnabled) {
        setLoading(false);
        setRefreshing(false);
        setError('VCET ERP integration is currently disabled pending verification.');
        return;
      }

      if (!isRefresh) setLoading(true);
      setError(null);

      try {
        const sessionId = await getErpSessionId();
        if (!sessionId) {
          await handleErpExpiry();
          return;
        }

        const res = await erpAPI.getAttendance(isRefresh);
        const payload: AttendanceData | null = res?.attendance ?? res?.data?.attendance ?? null;
        if (!payload) {
          setError('No attendance payload was returned by VCET ERP.');
          return;
        }
        setAttendance(payload);
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpExpiry();
          return;
        }
        if (err?.code === 'ERP_INTEGRATION_DISABLED' || err?.code === 'ERP_CLIENT_NOT_CONFIGURED') {
          setError('VCET ERP integration is not active yet. Official portal verification is pending.');
        } else {
          setError(err?.message || 'Unable to load attendance right now. Pull down or tap Retry.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [erpEnabled, handleErpExpiry]
  );

  useEffect(() => {
    fetchAttendance(false);
  }, [fetchAttendance]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAttendance(true);
  }, [fetchAttendance]);

  const handleErpLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await erpAPI.logout();
    } catch {
      // Best-effort server revocation; local ERP session is always cleared.
    } finally {
      await clearErpSessionId();
      setLoggingOut(false);
      setLogoutModalVisible(false);
      router.replace('/(student)/Home' as any);
    }
  }, [loggingOut, router]);

  const overallTone = attendance
    ? getAttendanceTone(attendance.overall.percentage, palette)
    : null;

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
        onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
      />

      <ConfirmModal
        visible={logoutModalVisible}
        variant="confirm"
        destructive
        title="Logout from VCET ERP"
        message="This will end your VCET ERP session only. You will stay logged in to UniFiX."
        confirmText="ERP Logout"
        cancelText="Cancel"
        loading={loggingOut}
        onCancel={() => setLogoutModalVisible(false)}
        onConfirm={handleErpLogout}
      />

      {/* Top Navigation Bar */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 10,
            backgroundColor: palette.card,
            borderBottomColor: palette.border,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.headerBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={palette.text} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: palette.text }]}>ERP Attendance</Text>
          <Text style={[styles.headerSub, { color: palette.subtext }]}>VCET Academic Portal</Text>
        </View>

        <TouchableOpacity
          style={[
            styles.erpLogoutBtn,
            { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
          ]}
          onPress={() => setLogoutModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Logout from ERP"
        >
          <Ionicons name="log-out-outline" size={16} color={palette.danger} />
          <Text style={[styles.erpLogoutText, { color: palette.danger }]}>ERP Logout</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentColumn}>
            <ErpAttendanceSkeleton />
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 28, 32) },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[palette.accent]}
              tintColor={palette.accent}
            />
          }
        >
          <View style={styles.contentColumn}>
            {error ? (
              <View
                style={[
                  styles.stateCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={[styles.stateIconWrap, { backgroundColor: palette.dangerSoft }]}>
                  <Ionicons name="cloud-offline-outline" size={34} color={palette.danger} />
                </View>
                <Text style={[styles.stateTitle, { color: palette.text }]}>
                  Unable to Load Attendance
                </Text>
                <Text style={[styles.stateSub, { color: palette.subtext }]}>{error}</Text>
                <View style={styles.stateActions}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                    onPress={() => fetchAttendance(false)}
                  >
                    <Text style={styles.primaryBtnText}>Retry</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryBtn,
                      { borderColor: palette.border, backgroundColor: palette.inputBg },
                    ]}
                    onPress={() => router.replace('/(student)/erp-login' as any)}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                      ERP Login
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : !attendance ? (
              <View
                style={[
                  styles.stateCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={[styles.stateIconWrap, { backgroundColor: palette.accentSoft }]}>
                  <Ionicons name="calendar-outline" size={34} color={palette.accent} />
                </View>
                <Text style={[styles.stateTitle, { color: palette.text }]}>
                  No Attendance Records
                </Text>
                <Text style={[styles.stateSub, { color: palette.subtext }]}>
                  Pull down to sync your latest attendance from VCET ERP.
                </Text>
              </View>
            ) : (
              <>
                {/* Student Profile Summary Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.studentTopRow}>
                    <View style={[styles.avatarBadge, { backgroundColor: palette.accentSoft }]}>
                      <Ionicons name="person-outline" size={22} color={palette.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.studentName, { color: palette.text }]}>
                        {attendance.student.name || 'VCET Student'}
                      </Text>
                      <Text style={[styles.studentMeta, { color: palette.subtext }]}>
                        Roll No: {attendance.student.rollNumber || '—'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaPillsRow}>
                    {attendance.student.department && (
                      <View
                        style={[
                          styles.metaPill,
                          { backgroundColor: palette.inputBg, borderColor: palette.border },
                        ]}
                      >
                        <Ionicons name="business-outline" size={13} color={palette.subtext} />
                        <Text style={[styles.metaPillText, { color: palette.text }]}>
                          {attendance.student.department}
                        </Text>
                      </View>
                    )}
                    {attendance.student.semester && (
                      <View
                        style={[
                          styles.metaPill,
                          { backgroundColor: palette.inputBg, borderColor: palette.border },
                        ]}
                      >
                        <Ionicons name="layers-outline" size={13} color={palette.subtext} />
                        <Text style={[styles.metaPillText, { color: palette.text }]}>
                          {attendance.student.semester}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.syncRow, { borderTopColor: palette.border }]}>
                    <Ionicons name="sync-outline" size={13} color={palette.muted} />
                    <Text style={[styles.syncText, { color: palette.muted }]}>
                      Last synchronized: {formatSyncTime(attendance.lastSyncedAt)}
                    </Text>
                  </View>
                </View>

                {/* Overall Attendance Card */}
                {overallTone && (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.overallHeader}>
                      <View>
                        <Text style={[styles.overallLabel, { color: palette.subtext }]}>
                          Overall Attendance
                        </Text>
                        <Text style={[styles.overallPct, { color: overallTone.color }]}>
                          {attendance.overall.percentage.toFixed(1)}%
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: overallTone.bg }]}>
                        <Text style={[styles.statusBadgeText, { color: overallTone.color }]}>
                          {overallTone.label}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[styles.progressTrack, { backgroundColor: palette.progressTrack }]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.max(0, attendance.overall.percentage))}%`,
                            backgroundColor: overallTone.color,
                          },
                        ]}
                      />
                    </View>

                    <Text style={[styles.overallCountText, { color: palette.subtext }]}>
                      {attendance.overall.attended} of {attendance.overall.conducted} lectures attended
                    </Text>
                  </View>
                )}

                {/* Subject-wise Attendance */}
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>
                    Subject-wise Attendance
                  </Text>
                  <Text style={[styles.sectionCount, { color: palette.subtext }]}>
                    {attendance.subjects.length} subjects
                  </Text>
                </View>

                {attendance.subjects.length === 0 ? (
                  <View
                    style={[
                      styles.stateCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <View style={[styles.stateIconWrap, { backgroundColor: palette.accentSoft }]}>
                      <Ionicons name="book-outline" size={30} color={palette.accent} />
                    </View>
                    <Text style={[styles.stateTitle, { color: palette.text }]}>
                      No Subject Records Yet
                    </Text>
                    <Text style={[styles.stateSub, { color: palette.subtext }]}>
                      Subject-wise lecture counts are not published yet for this semester.
                    </Text>
                  </View>
                ) : (
                  attendance.subjects.map((subj, idx) => {
                    const tone = getAttendanceTone(subj.percentage, palette);
                    return (
                      <View
                        key={`${subj.code || subj.name}-${idx}`}
                        style={[
                          styles.subjectCard,
                          { backgroundColor: palette.card, borderColor: palette.border },
                        ]}
                      >
                        <View style={styles.subjectTop}>
                          <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={[styles.subjectName, { color: palette.text }]}>
                              {subj.name}
                            </Text>
                            {!!subj.code && (
                              <Text style={[styles.subjectCode, { color: palette.subtext }]}>
                                {subj.code}
                              </Text>
                            )}
                          </View>
                          <View style={[styles.pctPill, { backgroundColor: tone.bg }]}>
                            <Text style={[styles.pctPillText, { color: tone.color }]}>
                              {subj.percentage.toFixed(1)}%
                            </Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.subjectProgressTrack,
                            { backgroundColor: palette.progressTrack },
                          ]}
                        >
                          <View
                            style={[
                              styles.subjectProgressFill,
                              {
                                width: `${Math.min(100, Math.max(0, subj.percentage))}%`,
                                backgroundColor: tone.color,
                              },
                            ]}
                          />
                        </View>

                        <View style={styles.subjectStatsRow}>
                          <Text style={[styles.subjectStat, { color: palette.subtext }]}>
                            Attended: <Text style={{ color: palette.text, fontWeight: '700' }}>{subj.attended}</Text>
                          </Text>
                          <Text style={[styles.subjectStat, { color: palette.subtext }]}>
                            Conducted: <Text style={{ color: palette.text, fontWeight: '700' }}>{subj.conducted}</Text>
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 11,
    marginTop: 1,
  },
  erpLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  erpLogoutText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  contentColumn: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  studentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentName: {
    fontSize: 17,
    fontWeight: '800',
  },
  studentMeta: {
    fontSize: 13,
    marginTop: 2,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  syncText: {
    fontSize: 11.5,
  },
  overallHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  overallLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  overallPct: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 10,
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 6,
  },
  overallCountText: {
    fontSize: 12.5,
    marginTop: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionCount: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  subjectCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  subjectTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  subjectName: {
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  subjectCode: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  pctPill: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pctPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  subjectProgressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  subjectProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  subjectStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  subjectStat: {
    fontSize: 12,
  },
  stateCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginTop: 16,
  },
  stateIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  stateActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
