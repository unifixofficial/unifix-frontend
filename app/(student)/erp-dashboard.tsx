import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { AppIcon } from "@/components/AppIcon";
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConfirmModal from '@/components/ConfirmModal';
import Toast from '@/components/Toast';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { AttendanceSummary } from '@/components/erp/AttendanceSummary';
import { BulletinBoard } from '@/components/erp/BulletinBoard';
import { decodeSafeText, type NoticeItem } from '@/components/erp/NoticeCard';
import { type TermOption } from '@/components/erp/SemesterSelector';
import { StudentIdentityCard } from '@/components/erp/StudentIdentityCard';
import { SyncStatusIndicator, type SyncState } from '@/components/erp/SyncStatusIndicator';
import ErpDashboardSkeleton from '@/components/skeleton/ErpDashboardSkeleton';
import { ScreenContainer, SectionHeader, ThemedBottomSheet } from '@/components/ui';
import { isErpFeatureEnabled } from '@/constants/erpConfig';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { useNetworkStore } from '@/store/networkStore';
import { useAppTheme } from '@/theme';
import { loadUserCache } from '@/utils/cache';
import {
  clearErpLocalState,
  dedupeErpRequest,
  isErpCacheFresh,
  loadErpOverviewCache,
  loadErpResourceCache,
  saveErpOverviewCache,
  saveErpResourceCache,
} from '@/utils/erpCache';
import { getErpFabVisible, notifyErpScroll } from '@/utils/erpFabVisibility';
import { openOrShareErpPdf } from '@/utils/erpPdf';
import {
  clearAllErpAuth,
  getAccessTokenUid,
  getErpSessionId,
  hasSavedErpCredentials,
  setErpSessionId,
} from '@/utils/secureAuth';

type OverviewPayload = {
  student: {
    name: string | null;
    rollNumber: string | null;
    department: string | null;
    division: string | null;
    batch: string | null;
    semester: string | null;
    photoUrl?: string | null;
  };
  metrics: {
    overallAttendancePercentage: number | null;
    subjectCount: number | null;
    latestSgpa: number | null;
    latestCgpa: number | null;
    latestResultExam: string | null;
    latestResultDeclarationDate?: string | null;
    pendingAssignmentsCount: number;
  };
  lastSyncedAt: string | null;
};

type DashboardCalendarEvent = {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  category: 'holiday' | 'weekly_off' | 'academic';
};

type UpcomingEventItem = DashboardCalendarEvent & {
  displayDate: string;
  categoryLabel: string;
};

function isResultWithinSevenDaysIST(declarationDate?: string | null): boolean {
  if (!declarationDate) return false;
  const trimmed = declarationDate.trim();
  let declaredDayIndex: number | null = null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    declaredDayIndex = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  } else {
    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) {
      const istDeclared = new Date(parsedMs + 330 * 60 * 1000);
      declaredDayIndex = Math.floor(
        Date.UTC(
          istDeclared.getUTCFullYear(),
          istDeclared.getUTCMonth(),
          istDeclared.getUTCDate()
        ) / 86400000
      );
    }
  }

  if (declaredDayIndex === null) return false;

  // Asia/Kolkata is fixed at UTC+05:30 (no DST).
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const todayIstDayIndex = Math.floor(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) / 86400000
  );

  const diffDays = todayIstDayIndex - declaredDayIndex;
  return diffDays >= 0 && diffDays <= 7;
}

function getTodayIstParts() {
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const year = istNow.getUTCFullYear();
  const month = istNow.getUTCMonth() + 1;
  const day = istNow.getUTCDate();
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, key };
}

function getEventCategoryLabel(ev: DashboardCalendarEvent): string {
  if (ev.category === 'holiday') return 'Campus Holiday';
  const lower = (ev.title || '').toLowerCase();
  if (lower.includes('exam') || lower.includes('viva') || lower.includes('practical') || lower.includes('test')) {
    return 'Examination';
  }
  return 'Academic Event';
}

function extractUpcomingEventsIST(rawEvents: DashboardCalendarEvent[]): UpcomingEventItem[] {
  const { key: todayKey } = getTodayIstParts();
  return rawEvents
    .filter((ev) => {
      if (!ev || !ev.startDate) return false;
      if (ev.category === 'weekly_off' || /weekly\s*off|week\s*off/i.test(ev.title || '')) {
        return false;
      }
      const endDate = ev.endDate || ev.startDate;
      return endDate >= todayKey;
    })
    .map((ev) => ({
      ...ev,
      displayDate: ev.startDate! < todayKey ? todayKey : ev.startDate!,
      categoryLabel: getEventCategoryLabel(ev),
    }))
    .sort((a, b) => {
      if (a.displayDate !== b.displayDate) return a.displayDate.localeCompare(b.displayDate);
      return a.title.localeCompare(b.title);
    })
    .slice(0, 3);
}

type CachedAttendanceSummary = {
  overall: {
    attended: number;
    conducted: number;
    percentage: number;
  };
};

type SheetState =
  | null
  | { type: 'notice'; notice: NoticeItem }
  | { type: 'allNotices' }
  | { type: 'notifications' }
  | { type: 'info'; title: string; body: string };

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function parseBadgeDate(dateStr: string | null): { day: string; mon: string } {
  if (!dateStr) return { day: '—', mon: 'DUE' };
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return {
      day: String(parsed.getDate()).padStart(2, '0'),
      mon: months[parsed.getMonth()] || 'DUE',
    };
  }
  const m = dateStr.match(/(\d{1,2})[-/\s]([A-Za-z]{3})/);
  if (m) return { day: m[1].padStart(2, '0'), mon: m[2].toUpperCase() };
  return { day: '—', mon: 'DUE' };
}

export default memo(function ErpDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, theme } = useAppTheme();
  const { handleErpSessionExpired } = useErpScreenGuard();
  const erpEnabled = isErpFeatureEnabled();
  const networkStatus = useNetworkStore((s) => s.status);
  const networkStatusRef = useRef(networkStatus);
  networkStatusRef.current = networkStatus;

  const [cachedUser] = useState(() => loadUserCache());
  const uid = cachedUser?.uid ?? '';

  const [overview, setOverview] = useState<OverviewPayload | null>(() =>
    uid ? loadErpOverviewCache<OverviewPayload>(uid)?.data ?? null : null
  );
  const overviewRef = useRef<OverviewPayload | null>(overview);
  overviewRef.current = overview;

  const [attTotals, setAttTotals] = useState<{ attended: number; conducted: number; percentage: number } | null>(() => {
    const cachedAtt = uid ? loadErpResourceCache<CachedAttendanceSummary>(uid, 'attendance')?.data : null;
    return cachedAtt?.overall ?? null;
  });
  const [erpPhotoUrl, setErpPhotoUrl] = useState<string | null>(() => {
    const cachedPhoto = uid
      ? loadErpResourceCache<{ hasPhoto: boolean; photoDataUrl: string | null }>(uid, 'profile_photo_v2')?.data
      : null;
    return cachedPhoto?.hasPhoto && cachedPhoto?.photoDataUrl ? cachedPhoto.photoDataUrl : null;
  });
  const erpPhotoRef = useRef<string | null>(erpPhotoUrl);
  erpPhotoRef.current = erpPhotoUrl;

  const [terms, setTerms] = useState<TermOption[]>(() =>
    uid ? loadErpResourceCache<TermOption[]>(uid, 'terms')?.data ?? [] : []
  );
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(undefined);
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEventItem[]>(() => {
    if (!uid) return [];
    const { year, month } = getTodayIstParts();
    const cachedCal = loadErpResourceCache<{ events?: DashboardCalendarEvent[] }>(
      uid,
      `calendar_v3:${year}-${month}`
    )?.data;
    return Array.isArray(cachedCal?.events) ? extractUpcomingEventsIST(cachedCal.events) : [];
  });
  const [notices, setNotices] = useState<NoticeItem[]>(() => {
    const cachedBulletin = uid
      ? loadErpResourceCache<{ posts?: NoticeItem[] }>(uid, 'bulletin:30:0')?.data
      : null;
    return Array.isArray(cachedBulletin?.posts) ? cachedBulletin.posts : [];
  });
  const [bulletinLoading, setBulletinLoading] = useState(() => notices.length === 0);
  const [bulletinError, setBulletinError] = useState<string | null>(null);
  const [busyAttId, setBusyAttId] = useState<string | null>(null);

  const [loading, setLoading] = useState(() => !overview);
  const [refreshing, setRefreshing] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [error, setError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [bellSeen, setBellSeen] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  }>({ visible: false, message: '', type: 'info' });

  const goHome = useCallback(() => {
    router.replace('/(student)/Home' as any);
  }, [router]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
      setToast({ visible: true, message, type });
    },
    []
  );

  const loadDashboardData = useCallback(
    async (isRefresh = false) => {
      if (!erpEnabled) {
        setLoading(false);
        setRefreshing(false);
        setError('VCET ERP integration is currently disabled pending verification.');
        return;
      }

      if (!isRefresh && !overviewRef.current) {
        setLoading(true);
      } else {
        setSyncState('syncing');
      }
      setError(null);

      try {
        let sessionId = await getErpSessionId();
        if (!sessionId) {
          const activeUid = uid ?? (await getAccessTokenUid());
          if (activeUid && (await hasSavedErpCredentials(activeUid))) {
            sessionId = await erpAPI.renewSession();
          } else {
            const status = await erpAPI.status(false).catch(() => null);
            if (status?.connected && status?.erpSessionId) {
              await setErpSessionId(status.erpSessionId);
              sessionId = status.erpSessionId;
            }
          }
        }

        if (!sessionId) {
          clearErpLocalState();
          await handleErpSessionExpired();
          return;
        }

        const shouldFetchPhoto = isRefresh || !erpPhotoRef.current;
        const { year: istYear, month: istMonth } = getTodayIstParts();
        setBulletinError(null);

        // Fetch primary overview first so dashboard identity & overall metrics render promptly
        // without slamming the ERP scraper with 6 simultaneous requests on mount.
        const ovRes = await dedupeErpRequest(
          'erp:overview',
          () => erpAPI.getOverview(isRefresh),
          isRefresh
        );

        const ovData: OverviewPayload | null = ovRes?.overview ?? ovRes?.data?.overview ?? null;
        if (!ovData) {
          if (!overviewRef.current) {
            setError('Unable to load academic overview from VCET ERP.');
          }
          setSyncState('error');
          return;
        }

        setOverview(ovData);
        if (uid) saveErpOverviewCache(uid, ovData);

        // Determine which secondary dashboard widgets need a network fetch (skip fresh caches on non-refresh mount).
        const attCache = !isRefresh && uid ? loadErpResourceCache<CachedAttendanceSummary>(uid, 'attendance') : null;
        const termsCache = !isRefresh && uid ? loadErpResourceCache<TermOption[]>(uid, 'terms') : null;
        const calCache = !isRefresh && uid ? loadErpResourceCache<{ events?: DashboardCalendarEvent[] }>(uid, `calendar_v3:${istYear}-${istMonth}`) : null;
        const bulletinCache = !isRefresh && uid ? loadErpResourceCache<{ posts?: NoticeItem[] }>(uid, 'bulletin:30:0') : null;

        const needAtt = isRefresh || !isErpCacheFresh(attCache?.savedAt);
        const needTerms = isRefresh || !isErpCacheFresh(termsCache?.savedAt, 30 * 60 * 1000);
        const needCal = isRefresh || !isErpCacheFresh(calCache?.savedAt);
        const needBulletin = isRefresh || !isErpCacheFresh(bulletinCache?.savedAt);

        const [attRes, termsRes, calRes, bulletinRes, photoRes] = await Promise.all([
          needAtt
            ? dedupeErpRequest('erp:attendance', () => erpAPI.getAttendance(isRefresh), isRefresh).catch(() => null)
            : Promise.resolve(null),
          needTerms
            ? dedupeErpRequest('erp:terms', () => erpAPI.getTerms(false), false).catch(() => null)
            : Promise.resolve(null),
          needCal
            ? dedupeErpRequest(`erp:updates:${istYear}-${istMonth}`, () => erpAPI.getUpdates(istMonth, istYear, isRefresh), isRefresh).catch(() => null)
            : Promise.resolve(null),
          needBulletin
            ? dedupeErpRequest('erp:bulletin:30:0', () => erpAPI.getBulletinBoard(30, 0, isRefresh), isRefresh).catch((e) => ({ __err: e }))
            : Promise.resolve(null),
          shouldFetchPhoto
            ? dedupeErpRequest('erp:profile_photo', () => erpAPI.getProfilePhoto(isRefresh), isRefresh).catch(() => null)
            : Promise.resolve(null),
        ]);

        const attPayload = attRes?.attendance ?? attRes?.data?.attendance ?? null;
        if (attPayload?.overall) {
          setAttTotals(attPayload.overall);
          if (uid) saveErpResourceCache(uid, 'attendance', attPayload);
        }

        const termsList: TermOption[] = Array.isArray(termsRes?.terms) ? termsRes.terms : [];
        if (termsList.length > 0) {
          setTerms(termsList);
          const currentTerm = termsList.find((t) => t.isCurrent) || termsList[0];
          if (currentTerm) setSelectedTermId((prev) => prev || currentTerm.termId);
          if (uid) saveErpResourceCache(uid, 'terms', termsList);
        }

        const photoPayload = photoRes?.photo ?? null;
        if (photoPayload) {
          const nextPhoto = photoPayload.hasPhoto && photoPayload.photoDataUrl ? photoPayload.photoDataUrl : null;
          setErpPhotoUrl(nextPhoto);
          if (uid) saveErpResourceCache(uid, 'profile_photo_v2', photoPayload);
        }

        const calPayload = calRes?.updates ?? null;
        if (calPayload && Array.isArray(calPayload.events)) {
          setUpcomingEvents(extractUpcomingEventsIST(calPayload.events));
          if (uid) {
            saveErpResourceCache(uid, `calendar_v3:${istYear}-${istMonth}`, calPayload);
          }
        }

        if (bulletinRes && (bulletinRes as any).__err) {
          setBulletinError((bulletinRes as any).__err?.message || 'Unable to load Bulletin Board posts.');
        } else {
          const bulletinPayload = (bulletinRes as any)?.bulletin ?? null;
          if (bulletinPayload && Array.isArray(bulletinPayload.posts)) {
            setNotices(bulletinPayload.posts);
            if (uid) {
              saveErpResourceCache(uid, 'bulletin:30:0', bulletinPayload);
            }
          }
        }
        setBulletinLoading(false);

        setSyncState(networkStatusRef.current === 'offline' ? 'offline' : 'synced');
        if (isRefresh) showToast('ERP data synchronized', 'success');
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          const reason = err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined;
          clearErpLocalState();
          showToast(
            reason === 'credentials_changed'
              ? 'Your ERP password appears to have changed. Please sign in again.'
              : 'Your VCET ERP session expired. Please sign in again.',
            'warning'
          );
          setTimeout(() => {
            handleErpSessionExpired(reason);
          }, 500);
          return;
        }
        setSyncState(networkStatusRef.current === 'offline' ? 'offline' : 'error');
        if (!overviewRef.current) {
          setError(err?.message || 'Could not reach VCET ERP. Pull down to retry.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [erpEnabled, handleErpSessionExpired, showToast, uid]
  );

  useEffect(() => {
    loadDashboardData(false);
  }, [loadDashboardData]);

  useEffect(() => {
    if (networkStatus === 'offline') {
      setSyncState('offline');
    } else if (syncState === 'offline') {
      setSyncState('synced');
    }
  }, [networkStatus, syncState]);

  const handleSelectTerm = useCallback(
    async (term: TermOption) => {
      setSelectedTermId(term.termId);
      setSyncState('syncing');
      try {
        if (term.isCurrent) {
          const attRes = await erpAPI.getAttendance(false);
          const payload = attRes?.attendance ?? attRes?.data?.attendance;
          if (payload?.overall) setAttTotals(payload.overall);
        } else {
          const subRes = await erpAPI.getSubjects(term.termId, false);
          const list = Array.isArray(subRes?.subjects) ? subRes.subjects : [];
          const valid = list.filter((s: any) => (s.conducted || 0) > 0);
          const attended = valid.reduce((sum: number, s: any) => sum + (s.attended || 0), 0);
          const conducted = valid.reduce((sum: number, s: any) => sum + (s.conducted || 0), 0);
          setAttTotals({
            attended,
            conducted,
            percentage: conducted > 0 ? Number(((attended / conducted) * 100).toFixed(2)) : 0,
          });
        }
        setSyncState('synced');
        showToast(`Switched to ${term.name}`, 'info');
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        setSyncState('error');
        showToast('Could not load semester attendance', 'error');
      }
    },
    [handleErpSessionExpired, showToast]
  );

  const handleCopyEmail = useCallback(
    (email: string) => {
      try {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
          navigator.clipboard.writeText(email).catch(() => {});
        }
      } catch {}
      showToast('College email copied', 'success');
    },
    [showToast]
  );

  const handleDisconnect = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await erpAPI.logout();
    } catch {
      // Local ERP session & credentials are always cleared.
    } finally {
      await clearAllErpAuth();
      clearErpLocalState();
      setLoggingOut(false);
      setLogoutModal(false);
      router.replace('/(student)/Home' as any);
    }
  }, [loggingOut, router]);

  const fullName = overview?.student.name || cachedUser?.fullName || null;
  const firstName = useMemo(() => {
    if (!fullName) return 'Student';
    return fullName.trim().split(/\s+/)[0] || 'Student';
  }, [fullName]);

  const overallAttPct =
    attTotals?.percentage ?? overview?.metrics.overallAttendancePercentage ?? null;
  const hasUnreadDot = useMemo(
    () => !bellSeen && notices.some((n) => n.isNew),
    [bellSeen, notices]
  );
  const lastSyncedLabel = useMemo(
    () => formatSyncTime(overview?.lastSyncedAt ?? null),
    [overview?.lastSyncedAt]
  );

  const hasRevealedShared = useSharedValue(getErpFabVisible());
  const isScrolledShared = useSharedValue(false);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      if (!hasRevealedShared.value && y >= 6) {
        hasRevealedShared.value = true;
        runOnJS(notifyErpScroll)(y);
      }
      const nextScrolled = y > 8;
      if (nextScrolled !== isScrolledShared.value) {
        isScrolledShared.value = nextScrolled;
        runOnJS(setScrolled)(nextScrolled);
      }
    },
  });

  return (
    <ScreenContainer>
      <Toast
        visible={toast.visible && !sheet}
        message={toast.message}
        type={toast.type}
        onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
      />

      <ConfirmModal
        visible={logoutModal}
        title="Disconnect VCET ERP?"
        message="This signs out of VCET ERP and removes saved ERP credentials from this device. Your UniFiX login remains active."
        confirmText={loggingOut ? 'Disconnecting...' : 'Disconnect ERP'}
        cancelText="Cancel"
        destructive
        loading={loggingOut}
        onCancel={() => setLogoutModal(false)}
        onConfirm={handleDisconnect}
      />

      {/* Sticky Compact Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top + 8, 12),
            backgroundColor: colors.bg,
            borderBottomColor: scrolled ? colors.border : 'transparent',
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={goHome}
            activeOpacity={0.78}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Back to UniFiX Home"
          >
            <AppIcon name="chevron-back" size={19} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.greetingWrap}>
            <View style={styles.greetingRow}>
              <Text style={[styles.greetingSub, { color: colors.textSecondary }]}>
                {getTimeGreeting()}
              </Text>
              <View style={[styles.erpPill, { backgroundColor: colors.accentSoftBg }]}>
                <Text style={[styles.erpPillText, { color: colors.accent }]}>ERP</Text>
              </View>
            </View>
            <Text style={[styles.firstName, { color: colors.text }]} numberOfLines={1}>
              {firstName}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => {
              setRefreshing(true);
              loadDashboardData(true);
            }}
            activeOpacity={0.78}
            disabled={syncState === 'syncing'}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Sync ERP data"
          >
            {syncState === 'syncing' || refreshing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="refresh-outline" size={18} color={colors.text} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setBellSeen(true);
              setSheet({ type: 'notifications' });
            }}
            activeOpacity={0.78}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <AppIcon name="notifications-outline" size={18} color={colors.text} />
            {hasUnreadDot && (
              <View
                style={[
                  styles.notifDot,
                  { backgroundColor: colors.accent, borderColor: colors.surface },
                ]}
              />
            )}
          </TouchableOpacity>
        </View>
      </View>

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 96, 108) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDashboardData(true);
            }}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.column}>
          <SyncStatusIndicator
            state={syncState}
            lastSyncedLabel={lastSyncedLabel}
            onRetry={() => loadDashboardData(true)}
          />

          {loading ? (
            <ErpDashboardSkeleton />
          ) : error && !overview ? (
            <ErpStateView
              icon="cloud-offline-outline"
              title="Unable to Connect to VCET ERP"
              message={error}
              tone="error"
              actionLabel="Retry"
              onAction={() => loadDashboardData(true)}
              secondaryLabel="Go Back"
              onSecondaryAction={goHome}
            />
          ) : overview ? (
            <View style={{ gap: 16 }}>
              <StudentIdentityCard
                name={fullName}
                rollNumber={overview.student.rollNumber}
                department={overview.student.department}
                division={overview.student.division}
                semester={overview.student.semester}
                batch={overview.student.batch}
                email={cachedUser?.email ?? null}
                photoUrl={erpPhotoUrl ?? overview.student.photoUrl ?? null}
                onCopyEmail={handleCopyEmail}
              />

              <AttendanceSummary
                percentage={overallAttPct}
                attended={attTotals?.attended ?? 0}
                conducted={attTotals?.conducted ?? 0}
                terms={terms}
                selectedTermId={selectedTermId}
                semesterLabel={overview.student.semester}
                onSelectTerm={handleSelectTerm}
                onOpenDetail={() => router.push('/(student)/erp-attendance' as any)}
              />

              {/* Academic Performance Card (visible for 7 full calendar days IST after result declaration) */}
              {overview.metrics.latestSgpa !== null &&
                isResultWithinSevenDaysIST(overview.metrics.latestResultDeclarationDate) && (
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
                  <SectionHeader
                    title="Academic Performance"
                    actionLabel="View Results"
                    onActionPress={() => router.push('/(student)/erp-results' as any)}
                  />
                  <View style={styles.perfRow}>
                    <View
                      style={[
                        styles.perfItem,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.perfLabel, { color: colors.textSecondary }]}>
                        LATEST SGPA
                      </Text>
                      <Text style={[styles.perfVal, { color: colors.text }]}>
                        {overview.metrics.latestSgpa !== null
                          ? overview.metrics.latestSgpa.toFixed(2)
                          : '—'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.perfItem,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.perfLabel, { color: colors.textSecondary }]}>
                        OVERALL CGPA
                      </Text>
                      <Text style={[styles.perfVal, { color: colors.text }]}>
                        {overview.metrics.latestCgpa !== null
                          ? overview.metrics.latestCgpa.toFixed(2)
                          : '—'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.perfItem,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.perfLabel, { color: colors.textSecondary }]}>
                        RESULT STATUS
                      </Text>
                      {overview.metrics.latestSgpa !== null ? (
                        <View style={styles.passRow}>
                          <AppIcon name="checkmark-circle" size={13} color={colors.success} />
                          <Text
                            style={[styles.passText, { color: colors.success }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                          >
                            Published
                          </Text>
                        </View>
                      ) : (
                        <Text style={[styles.perfVal, { color: colors.textSecondary }]}>—</Text>
                      )}
                    </View>
                  </View>
                </View>
              )}

              {/* Upcoming Events */}
              <View>
                <SectionHeader
                  title="Upcoming Events"
                  actionLabel="Calendar"
                  onActionPress={() => router.push('/(student)/erp-updates' as any)}
                />
                {upcomingEvents.length === 0 ? (
                  <View
                    style={[
                      styles.emptyMini,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="calendar-outline" size={20} color={colors.accent} />
                    <Text style={[styles.emptyMiniText, { color: colors.textSecondary }]}>
                      No upcoming campus events
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.listCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderRadius: theme.radii.lg,
                      },
                    ]}
                  >
                    {upcomingEvents.map((ev, idx) => {
                      const badge = parseBadgeDate(ev.displayDate);
                      const isHoliday = ev.category === 'holiday';
                      return (
                        <TouchableOpacity
                          key={`${ev.id}-${ev.displayDate}-${idx}`}
                          onPress={() =>
                            setSheet({
                              type: 'info',
                              title: ev.title,
                              body: `${ev.categoryLabel} · ${
                                ev.endDate && ev.endDate !== ev.startDate
                                  ? `${ev.startDate} to ${ev.endDate}`
                                  : ev.displayDate
                              }`,
                            })
                          }
                          activeOpacity={0.78}
                          style={[
                            styles.activityRow,
                            idx < upcomingEvents.length - 1 && {
                              borderBottomWidth: 1,
                              borderBottomColor: colors.borderSubtle,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.dateBadge,
                              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                            ]}
                          >
                            <Text style={[styles.dateDay, { color: colors.text }]}>{badge.day}</Text>
                            <Text style={[styles.dateMon, { color: colors.textSecondary }]}>
                              {badge.mon}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[styles.activityTitle, { color: colors.text }]} numberOfLines={1}>
                              {ev.title}
                            </Text>
                            <Text style={[styles.activityMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                              {ev.categoryLabel}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isHoliday ? colors.warningSoft : colors.accentSoftBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.tagText,
                                { color: isHoliday ? colors.warning : colors.accent },
                              ]}
                            >
                              {isHoliday ? 'Holiday' : ev.categoryLabel === 'Examination' ? 'Exam' : 'Event'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              <BulletinBoard
                notices={notices}
                loading={bulletinLoading}
                error={bulletinError}
                onRetry={() => loadDashboardData(true)}
                onSelectNotice={(notice) => setSheet({ type: 'notice', notice })}
                onViewAll={() => setSheet({ type: 'allNotices' })}
              />

              {/* ERP Profile & Separate Disconnect */}
              <View
                style={[
                  styles.listCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: theme.radii.md,
                  },
                ]}
              >
                <TouchableOpacity
                  onPress={() => router.push('/(student)/erp-profile' as any)}
                  activeOpacity={0.78}
                  style={[
                    styles.accountRow,
                    { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={[styles.accountIcon, { backgroundColor: colors.accentSoftBg }]}>
                    <AppIcon name="person-outline" size={17} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.accountTitle, { color: colors.text }]}>
                      Student ERP Profile
                    </Text>
                    <Text style={[styles.accountSub, { color: colors.textSecondary }]}>
                      Enrollment, GR/PRN & academic details
                    </Text>
                  </View>
                  <AppIcon name="chevron-forward" size={16} color={colors.muted} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setLogoutModal(true)}
                  activeOpacity={0.78}
                  style={styles.accountRow}
                >
                  <View style={[styles.accountIcon, { backgroundColor: colors.dangerSoft }]}>
                    <AppIcon name="log-out-outline" size={17} color={colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.accountTitle, { color: colors.danger }]}>
                      Disconnect ERP Account
                    </Text>
                    <Text style={[styles.accountSub, { color: colors.textSecondary }]}>
                      Sign out of ERP without leaving UniFiX
                    </Text>
                  </View>
                  <AppIcon name="chevron-forward" size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>

      {/* Bottom Sheet Modals */}
      <ThemedBottomSheet
        visible={Boolean(sheet)}
        title={
          sheet?.type === 'notice'
            ? 'Notice Details'
            : sheet?.type === 'allNotices'
            ? 'All Notices'
            : sheet?.type === 'notifications'
            ? 'ERP Notifications'
            : sheet?.type === 'info'
            ? sheet.title
            : ''
        }
        onClose={() => setSheet(null)}
        overlay={
          <Toast
            visible={toast.visible && Boolean(sheet)}
            message={toast.message}
            type={toast.type}
            onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
          />
        }
      >
        {sheet?.type === 'notice' && (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {sheet.notice.authorPhotoUrl ? (
                <Image
                  source={{ uri: sheet.notice.authorPhotoUrl }}
                  style={{ width: 34, height: 34, borderRadius: 17 }}
                  resizeMode="cover"
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={[styles.serviceTitle, { color: colors.text }]}>
                  {sheet.notice.author}
                </Text>
                {!!sheet.notice.date && (
                  <Text style={[styles.sheetMeta, { color: colors.textSecondary }]}>
                    {sheet.notice.date}
                  </Text>
                )}
              </View>
            </View>
            <Text style={[styles.sheetHeading, { color: colors.text }]}>
              {decodeSafeText(sheet.notice.title)}
            </Text>
            <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>
              {sheet.notice.body || 'No additional post content was provided.'}
            </Text>

            {(sheet.notice.links?.length ?? 0) > 0 && (
              <View style={{ gap: 6 }}>
                {sheet.notice.links!.map((lnk, idx) => (
                  <TouchableOpacity
                    key={`${lnk.url}-${idx}`}
                    onPress={() => Linking.openURL(lnk.url).catch(() => {})}
                    style={[styles.sheetPrimaryLink, { backgroundColor: colors.accentSoftBg }]}
                  >
                    <Text style={[styles.sheetPrimaryLinkText, { color: colors.accent }]}>
                      {lnk.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {(sheet.notice.attachments?.length ?? 0) > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.groupTitle, { color: colors.textSecondary }]}>ATTACHMENTS</Text>
                {sheet.notice.attachments!.map((att) => {
                  const isBusy = busyAttId === att.id;
                  return (
                    <TouchableOpacity
                      key={att.id}
                      disabled={!att.downloadable || Boolean(busyAttId)}
                      onPress={async () => {
                        if (!att.downloadable || busyAttId) return;
                        setBusyAttId(att.id);
                        showToast('Downloading PDF...', 'info');
                        try {
                          const res = await openOrShareErpPdf({
                            getAuthContext: () =>
                              erpAPI.getBulletinAttachmentAuthContext(att.id, att.name),
                            fileName: att.name,
                            mode: 'view',
                            onSessionExpired: () => handleErpSessionExpired(),
                          });
                          if (!res.ok && res.message) {
                            showToast(res.message, res.noViewer ? 'warning' : 'info');
                          }
                        } catch (err: any) {
                          if (isErpSessionExpiredError(err)) {
                            await handleErpSessionExpired(
                              err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
                            );
                            return;
                          }
                          showToast(err?.message || 'Could not download attachment.', 'error');
                        } finally {
                          setBusyAttId(null);
                        }
                      }}
                      style={[
                        styles.serviceItem,
                        {
                          backgroundColor: colors.surfaceSubtle,
                          borderColor: colors.borderSubtle,
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          gap: 10,
                          alignItems: 'center',
                        },
                      ]}
                    >
                      <View style={[styles.serviceLeft, { flex: 1, minWidth: 0 }]}>
                        {isBusy ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.accent}
                            style={{ flexShrink: 0 }}
                          />
                        ) : (
                          <AppIcon
                            name={att.isPdf ? 'document-text-outline' : 'attach-outline'}
                            size={17}
                            color={colors.accent}
                            style={{ flexShrink: 0 }}
                          />
                        )}
                        <Text
                          style={[styles.serviceTitle, { color: colors.text, flex: 1, minWidth: 0 }]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {att.name}
                        </Text>
                      </View>
                      <AppIcon
                        name="download-outline"
                        size={18}
                        color={colors.accent}
                        style={{ flexShrink: 0 }}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {sheet?.type === 'allNotices' && (
          <View style={{ gap: 10 }}>
            {notices.length === 0 ? (
              <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>
                No announcements posted right now.
              </Text>
            ) : (
              <FlatList
                data={notices}
                keyExtractor={(n) => n.id}
                style={{ maxHeight: 380 }}
                contentContainerStyle={{ gap: 10 }}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
                initialNumToRender={8}
                windowSize={5}
                renderItem={({ item: n }) => (
                  <TouchableOpacity
                    onPress={() => setSheet({ type: 'notice', notice: n })}
                    style={[
                      styles.serviceItem,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.serviceTitle, { color: colors.text }]}>
                        {decodeSafeText(n.title)}
                      </Text>
                      <Text style={[styles.sheetMeta, { color: colors.textSecondary, marginTop: 2 }]}>
                        {[n.author, n.date].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <AppIcon name="chevron-forward" size={16} color={colors.muted} />
                  </TouchableOpacity>
                )}
              />
            )}
            <TouchableOpacity
              onPress={() => {
                setSheet(null);
                router.push('/(student)/erp-updates' as any);
              }}
              style={[styles.sheetPrimaryLink, { backgroundColor: colors.accentSoftBg }]}
            >
              <Text style={[styles.sheetPrimaryLinkText, { color: colors.accent }]}>
                Open Full Academic Calendar
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {sheet?.type === 'notifications' && (
          <View style={{ gap: 10 }}>
            {overallAttPct !== null && overallAttPct < 75 && (
              <View style={[styles.notifRow, { borderBottomColor: colors.dividerLight }]}>
                <Text style={[styles.serviceTitle, { color: colors.warning }]}>
                  Attendance Alert
                </Text>
                <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>
                  Overall attendance is {overallAttPct.toFixed(2)}% (below 75% requirement).
                </Text>
              </View>
            )}
            {(overview?.metrics.pendingAssignmentsCount ?? 0) > 0 && (
              <View style={[styles.notifRow, { borderBottomColor: colors.dividerLight }]}>
                <Text style={[styles.serviceTitle, { color: colors.text }]}>
                  Pending Evaluations
                </Text>
                <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>
                  You have {overview?.metrics.pendingAssignmentsCount} pending continuous evaluation items.
                </Text>
              </View>
            )}
            {notices.slice(0, 3).map((n) => (
              <TouchableOpacity
                key={n.id}
                onPress={() => setSheet({ type: 'notice', notice: n })}
                style={[styles.notifRow, { borderBottomColor: colors.dividerLight }]}
              >
                <Text style={[styles.serviceTitle, { color: colors.text }]}>
                  {decodeSafeText(n.title)}
                </Text>
                <Text style={[styles.sheetMeta, { color: colors.textSecondary, marginTop: 2 }]}>
                  {[n.author, n.date].filter(Boolean).join(' · ')}
                </Text>
              </TouchableOpacity>
            ))}
            {notices.length === 0 && (overview?.metrics.pendingAssignmentsCount ?? 0) === 0 && (
              <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>
                You are all caught up on ERP alerts.
              </Text>
            )}
          </View>
        )}

        {sheet?.type === 'info' && (
          <Text style={[styles.sheetBodyText, { color: colors.textSecondary }]}>{sheet.body}</Text>
        )}
      </ThemedBottomSheet>
    </ScreenContainer>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  greetingWrap: {
    flex: 1,
    minWidth: 0,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  greetingSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  erpPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  erpPillText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  firstName: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
    lineHeight: 22,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 12,
  },
  card: {
    borderWidth: 1,
    padding: 16,
  },
  perfRow: {
    flexDirection: 'row',
    gap: 10,
  },
  perfItem: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 10,
    justifyContent: 'space-between',
  },
  perfLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  perfVal: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  passRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 6,
    minWidth: 0,
  },
  passText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  listCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dateBadge: {
    width: 40,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateDay: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dateMon: {
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  activityMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  tagPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  emptyMini: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyMiniText: {
    fontSize: 12.5,
    flex: 1,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  accountIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  accountSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  sheetMeta: {
    fontSize: 11.5,
  },
  sheetHeading: {
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 21,
  },
  sheetBodyText: {
    fontSize: 13,
    lineHeight: 20,
  },
  groupTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  serviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  serviceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  serviceTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sheetPrimaryLink: {
    marginTop: 4,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  sheetPrimaryLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  notifRow: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 3,
  },
});
