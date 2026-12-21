import ScreenWrapper from "@/wrappers/ScreenWrapper";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import Toast from "@/components/Toast";
import { CategoryIcon } from "@/components/CategoryIcon";
import ConfirmModal from "@/components/ConfirmModal";
import CallConfirmationModal from "@/components/CallConfirmationModal";
import { Image as ExpoImage } from "expo-image";
import * as Notifications from "expo-notifications";
import { useLocalSearchParams, useRouter } from "expo-router";

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  AppState, AppStateStatus,
  Dimensions,
  Image,
  Linking,
  Modal,
  PanResponder,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLoadingStore } from "../../store/loadingStore";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  authAPI,
  erpAPI,
  lostReportsAPI
} from "../../services/api";
import {
  deleteLostReportById,
  getAllClaimsFromDb,
  getLostFoundFeedFromDb,
  getLostReportsFromDb,
  syncClaims,
  syncLostFoundFeed,
  syncLostReports,
  syncMyLostFoundPosts
} from "../../sync/lostFoundSyncManager";

import { getStudentComplaintsFromDb, syncStudentComplaints, forceRefreshStudentComplaints } from "../../sync/syncManager";
import { loadUserCache, saveUserCache } from "../../utils/cache";
import {
  getAccessTokenUid,
  getErpSessionId,
  hasSavedErpCredentials,
  setErpSessionId,
} from "../../utils/secureAuth";
import { isErpFeatureEnabled } from "../../constants/erpConfig";
import { ThemeColors, useAppTheme } from "@/theme";
import { isAuthError, logoutSession } from "../../utils/session";
import ComplaintsSection from "./sections/ComplaintsSection";
import LostFoundSection from "./sections/LostFoundSection";
import ProfileSection from "./sections/ProfileSection";
import ReportSection from "./sections/ReportSection";

const { width: SW, height: SH } = Dimensions.get("window");

type TabType = "home" | "lostfound" | "complaints" | "profile" | "report";
type FilterTab = "all" | "pending" | "resolved";

type UserData = {
  fullName: string;
  email: string;
  role: string;
  phone?: string;
  year?: string;
  branch?: string;
  department?: string;
  employeeId?: string;
  designation?: string;
  experience?: string;
  photoUrl?: string;
  gender?: string;
  studentIdCardUrl?: string;
  teacherIdCardUrl?: string;
  rollNumber?: string;
  teacherId?: string;
};

type Complaint = {
  id: string;
  ticketId: string;
  category: string;
  subIssue: string | null;
  customIssue: string | null;
  description: string;
  building: string;
  roomDetail: string;
  status: string;
  queueStatus?: string;
  createdAt: any;
  assignedToName: string | null;
  assignedToPhone: string | null;
  photoUrl?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: any;
};

type LostItem = {
  id: string;
  itemName: string;
  category: string;
  description: string;
  roomNumber: string;
  roomLabel: string;
  collectLocation: string;
  photoUrl: string | null;
  postedByName: string;
  createdAt: any;
  status: string;
  isMyPost: boolean;
  handedToName?: string;
  handedAt?: any;
};

type ClaimItem = {
  id: string;
  itemName: string;
  photoUrl: string | null;
  handedByName: string;
  handedByRole: string;
  handedToName: string;
  roomNumber: string;
  roomLabel: string;
  collectLocation: string;
  handedAt: any;
};

type LostReport = {
  id: string;
  itemName: string;
  category: string;
  description: string;
  locationLost: string;
  dateLost: string;
  howToReach: string;
  images: string[];
  postedBy?: {
    uid?: string;
    name?: string;
    role?: string;
    department?: string;
  };
  postedByName?: string;
  postedAt: any;
  status: string;
  isMyPost: boolean;
};

type LfActiveTab = "lostreports" | "feed" | "lost-history" | "claims";

function formatAgo(ts: any): string {
  if (!ts) return "";
  const seconds =
    ts._seconds ?? ts.seconds ?? (typeof ts === "number" ? ts : null);
  if (!seconds) return "";
  const diff = Math.floor(Date.now() / 1000 - seconds);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDate(ts: any): string {
  if (!ts) return "—";
  let ms: number | null = null;
  if (typeof ts === "number") ms = ts * 1000;
  else if (ts?.toDate) ms = ts.toDate().getTime();
  else if (ts?._seconds) ms = ts._seconds * 1000;
  else if (ts?.seconds) ms = ts.seconds * 1000;
  if (!ms || isNaN(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ImageViewer({
  uri,
  visible,
  onClose,
}: {
  uri: string;
  visible: boolean;
  onClose: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const lastScale = useRef(1);
  const lastX = useRef(0);
  const lastY = useRef(0);
  const initialDistance = useRef(0);
  const reset = useCallback(() => {
    lastScale.current = 1;
    lastX.current = 0;
    lastY.current = 0;
    scale.setValue(1);
    translateX.setValue(0);
    translateY.setValue(0);
  }, [scale, translateX, translateY]);
  useEffect(() => {
    if (visible) reset();
  }, [visible, reset]);
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (_, gs) => {
        if (gs.numberActiveTouches === 2) initialDistance.current = 0;
      },
      onPanResponderMove: (e, gs) => {
        const touches = e.nativeEvent.touches;
        if (touches.length === 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (initialDistance.current === 0) {
            initialDistance.current = dist;
            return;
          }
          scale.setValue(
            Math.max(
              1,
              Math.min(5, lastScale.current * (dist / initialDistance.current)),
            ),
          );
        } else if (touches.length === 1 && lastScale.current > 1) {
          translateX.setValue(lastX.current + gs.dx);
          translateY.setValue(lastY.current + gs.dy);
        }
      },
      onPanResponderRelease: () => {
        lastScale.current = (scale as any)._value;
        lastX.current = (translateX as any)._value;
        lastY.current = (translateY as any)._value;
        if (lastScale.current <= 1) reset();
      },
    }),
  ).current;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#000",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <TouchableOpacity
          style={{
            position: "absolute",
            top: 52,
            right: 20,
            zIndex: 10,
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: "rgba(255,255,255,0.2)",
            alignItems: "center",
            justifyContent: "center",
          }}
          onPress={onClose}
        >
          <AppIcon name="close" size={20} color="#fff" />
        </TouchableOpacity>
        <Animated.View
          style={{ transform: [{ scale }, { translateX }, { translateY }] }}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => {
              if (lastScale.current <= 1) onClose();
            }}
            onLongPress={reset}
          >
            <Image
              source={{ uri }}
              style={{ width: SW, height: SH }}
              resizeMode="contain"
            />
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default memo(function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const statusConfig = useMemo(
    () => ({
      pending: {
        color: colors.warningText,
        bg: colors.warningSoft,
        label: "Pending",
        dot: colors.warning,
        icon: "time-outline" as AppIconName,
      },
      assigned: {
        color: colors.infoText,
        bg: colors.infoSoft,
        label: "Assigned",
        dot: colors.info,
        icon: "person-outline" as AppIconName,
      },
      in_progress: {
        color: colors.purple,
        bg: colors.purpleSoft,
        label: "In Progress",
        dot: colors.purple,
        icon: "reload-outline" as AppIconName,
      },
      completed: {
        color: colors.accent,
        bg: colors.accentSoft,
        label: "Completed",
        dot: colors.accent,
        icon: "checkmark-circle" as AppIconName,
      },
      rejected: {
        color: colors.danger,
        bg: colors.dangerSoft,
        label: "Rejected",
        dot: colors.danger,
        icon: "close-circle-outline" as AppIconName,
      },
    }) as Record<string, { color: string; bg: string; label: string; dot: string; icon: AppIconName }>,
    [colors],
  );
  const erpEnabled = isErpFeatureEnabled();
const [userData, setUserData] = useState<UserData | null>(null);
const hasLoadedOnceRef = useRef(
  useLoadingStore.getState().isLoaded('dashboard_loaded') || !!loadUserCache()
);
const [loading, setLoading] = useState(!hasLoadedOnceRef.current);

const setLoadingOnce = useCallback((val: boolean) => {
  if (val === false) {
    hasLoadedOnceRef.current = true;
    useLoadingStore.getState().markLoaded('dashboard_loaded');
  }
  if (hasLoadedOnceRef.current && val === true) return;
  setLoading(val);
}, []);

useEffect(() => {
  if (hasLoadedOnceRef.current) return;
  const parsed = loadUserCache();
  if (parsed) {
    setUserData(parsed as UserData);
    setUserRole(parsed.role || "");
  }
  setLoadingOnce(false);
}, []);
const [activeTab, setActiveTab] = useState<TabType>(
  () => (useLoadingStore.getState().getActiveTab("student", "home") as TabType)
);
const activeTabRef = useRef<TabType>(activeTab);

// Tabs are lazily mounted the first time they are opened and then kept
// mounted (hidden) afterwards. This keeps list state, scroll position and
// mount effects intact across tab switches instead of rebuilding every
// section from scratch on each navigation.
const [mountedTabs, setMountedTabs] = useState<TabType[]>(() => [activeTab]);
const visibleTabs: TabType[] = mountedTabs.includes(activeTab)
  ? mountedTabs
  : [...mountedTabs, activeTab];
const isTabVisible = (tab: TabType) => activeTab === tab;

// Persist direct setActiveTab() calls (deep links / notification params) so
// the pane stays mounted after the user navigates away from it.
useEffect(() => {
  setMountedTabs(prev => (prev.includes(activeTab) ? prev : [...prev, activeTab]));
}, [activeTab]);


const [currentUserId, setCurrentUserId] = useState<string>("");
  const router = useRouter();
const params = useLocalSearchParams<{
    openTab?: string;
    openComplaintId?: string;
    openLFTab?: string;
    skeleton?: string;
    refreshComplaints?: string;
  }>();

useEffect(() => {
    if (params.openTab === "complaints") {
      setActiveTab("complaints");
      const doRefresh = async () => {
        let uid = currentUserId;
        if (!uid) {
      const cached = loadUserCache();
          uid = cached?.uid ?? "";
        }
        if (!uid) return;
        await forceRefreshStudentComplaints(uid);
        await fetchComplaints(uid);
      };
      doRefresh();
} else if (params.openTab === "lostfound") {
      setActiveTab("lostfound");
      if (params.openLFTab) {
        setLfActiveTab(params.openLFTab as LfActiveTab);
      }
      const doLFRefresh = async () => {
        let uid = currentUserId;
        if (!uid) {
          const cached = loadUserCache();
          uid = cached?.uid ?? "";
        }
        if (!uid) return;
        if (params.openLFTab === "feed") {
          await forceRefreshFeed();
        } else if (params.openLFTab === "lostreports") {
          await forceRefreshLostReports();
        } else {
          await fetchLostFound(uid, true);
        }
      };
      doLFRefresh();
    }

    // Returning from a complaint submission: refresh the list without
    // switching tabs so the newly created complaint is always visible.
    if (params.refreshComplaints) {
      const doRefresh = async () => {
        let uid = currentUserId;
        if (!uid) {
          const cached = loadUserCache();
          uid = cached?.uid ?? "";
        }
        if (!uid) return;
        await forceRefreshStudentComplaints(uid);
        await fetchComplaints(uid);
      };
      doRefresh();
    }
}, [params.openTab, params.openLFTab, params.refreshComplaints, currentUserId]);

const appStateRef = useRef(AppState.currentState);

  const { isLoaded, markLoaded, setDataCache, getDataCache } = useLoadingStore();
  const [complaints, setComplaints] = useState<Complaint[]>(() => getDataCache('complaints') ?? []);
const [complaintsLoading, setComplaintsLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");

  const [userRole, setUserRole] = useState<string>("");

  const [refreshing, setRefreshing] = useState(false);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);
  const [hasPendingIdCard, setHasPendingIdCard] = useState(false);

 const [feedItems, setFeedItems] = useState<LostItem[]>(() => getDataCache('feedItems') ?? []);
  const [lostReports, setLostReports] = useState<LostReport[]>(() => getDataCache('lostReports') ?? []);
  const [claimItems, setClaimItems] = useState<ClaimItem[]>(() => getDataCache('claimItems') ?? []);
  const [userLostReports, setUserLostReports] = useState<LostReport[]>(() => getDataCache('userLostReports') ?? []);
  const [lfLoading, setLfLoading] = useState(false);
  const [lfOffline, setLfOffline] = useState(false);
  const [lfActiveTab, setLfActiveTab] = useState<LfActiveTab>("lostreports");
const [deletingReportId, setDeletingReportId] = useState<string | null>(null);
const [deleteReportModal, setDeleteReportModal] = useState<string | null>(null);
  const [markFoundModal, setMarkFoundModal] = useState<string | null>(null);
  const [callModal, setCallModal] = useState<{ phone: string; name: string } | null>(null);
  const [toastState, setToastState] = useState<{ visible: boolean; message: string; type: "success" | "error" | "info" | "warning" }>({ visible: false, message: "", type: "info" });

const showToast = useCallback((message: string, type: "success" | "error" | "info" | "warning" = "info") => {
    setToastState({ visible: true, message, type });
  }, []);

  const fetchComplaints = useCallback(async (uid: string, silent = false) => {
    if (!silent) setComplaintsLoading(true);
    try {
      await syncStudentComplaints(uid);
    } catch {
    } finally {
      try {
        const data = await getStudentComplaintsFromDb(uid);
        setComplaints(data as any);
        setDataCache('complaints', data);
      } catch {}
      // Always clear the loading flag (also for silent fetches) so an empty
      // database can never leave the UI stuck on an endless skeleton.
      setComplaintsLoading(false);
    }
  }, [setDataCache]);

const forceRefreshLostReports = useCallback(async () => {
    const uid = currentUserId;
    if (!uid) return;
    await syncLostReports(true);
    const reportsUpdated = await getLostReportsFromDb();
    setLostReports(reportsUpdated as any);
    setUserLostReports(reportsUpdated.filter((r: any) => r.isMyPost === true || r.postedByUid === uid || (r as any).postedBy?.uid === uid) as any);
  }, [currentUserId]);

const forceRefreshFeed = useCallback(async () => {
    const uid = currentUserId;
    if (!uid) return;
    const { setMeta } = await import("../../db/metadataDb");
    await setMeta("lf_feed_hash", "");
    await setMeta("lf_claims_hash", "");
    await Promise.all([
      syncLostFoundFeed(),
      syncClaims(),
    ]);
    const [feedUpdated, claimsUpdated] = await Promise.all([
      getLostFoundFeedFromDb(),
      getAllClaimsFromDb(),
    ]);
    setFeedItems(feedUpdated.map((item: any) => ({ ...item, isMyPost: item.postedBy === uid || item.isMyPost === true })) as any);
    setClaimItems(claimsUpdated as any);
  }, [currentUserId]);
const fetchLostFound = useCallback(async (uid: string, silent = false) => {
    if (!silent) {
      setLfLoading(true);
      setLfOffline(false);
    }

    try {
      const [feedLocal, reportsLocal, claimsLocal] = await Promise.all([
        getLostFoundFeedFromDb(),
        getLostReportsFromDb(),
        getAllClaimsFromDb(),
      ]);

if (feedLocal.length > 0) setFeedItems(feedLocal.map((item: any) => ({ ...item, isMyPost: item.postedBy === uid || item.isMyPost === true })) as any);
   if (reportsLocal.length > 0) {
        setLostReports(reportsLocal as any);
        setUserLostReports(reportsLocal.filter((r: any) => r.postedByUid === uid || r.isMyPost === true) as any);
      }
      if (claimsLocal.length > 0) setClaimItems(claimsLocal as any);

await Promise.all([
        syncLostFoundFeed(),
        syncLostReports(!silent),
        syncClaims(),
        syncMyLostFoundPosts(uid),
      ]);

      const [feedUpdated, reportsUpdated, claimsUpdated] = await Promise.all([
        getLostFoundFeedFromDb(),
        getLostReportsFromDb(),
        getAllClaimsFromDb(),
      ]);

  setFeedItems(feedUpdated.map((item: any) => ({ ...item, isMyPost: item.postedBy === uid || item.isMyPost === true })) as any);
     setLostReports(reportsUpdated as any);
  setUserLostReports(reportsUpdated.filter((r: any) => r.isMyPost === true || r.postedByUid === uid || (r as any).postedBy?.uid === uid) as any);
      setClaimItems(claimsUpdated as any);
      setDataCache('feedItems', feedUpdated);
      setDataCache('lostReports', reportsUpdated);
      setDataCache('claimItems', claimsUpdated);

      if (!silent) setLfOffline(false);
    } catch {
      if (!silent) setLfOffline(true);
    } finally {
      // Always clear the loading flag so a failed or empty sync can never
      // leave the Lost & Found tab stuck loading forever.
      setLfLoading(false);
    }
  }, [setDataCache]);

const fetchProfile = useCallback(async () => {
    try {
      const data = await authAPI.myProfile();
      setHasPendingIdCard(data.hasPendingIdCardRequest || false);
      if (data?.profile) {
        setUserData(data.profile as any);
        saveUserCache(data.profile);
      }
    } catch {
    }
  }, []);

const registerPushToken = useCallback(async () => {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        Linking.openSettings();
        return;
      }
    }
    const { getMessaging, getToken } = await import("@react-native-firebase/messaging");
    const m = getMessaging();
    const fcmToken = await getToken(m);
    if (!fcmToken) return;
    await authAPI.savePushToken(fcmToken);
  } catch {}
}, []);

 

 useEffect(() => {
    const init = async () => {
      try {
     const cached = loadUserCache();
        if (cached) {
          setUserData(cached);
          setUserRole(cached.role || "");
          setLoadingOnce(false);
        }

        let uid = cached?.uid;
        if (!uid) {
          // The user cache can be missing (cleared/expired) while the session
          // token is still valid — recover the identity from the API instead
          // of leaving the home screen permanently blank.
          try {
            const res = await authAPI.myProfile();
            const profile = res?.profile ?? null;
            // my-profile returns `id`; normalize to the `uid` field the rest
            // of the app expects in the user cache.
            const profileUid = profile?.uid ?? profile?.id ?? null;
            if (profile && profileUid) {
              saveUserCache({ ...profile, uid: profileUid });
              setUserData(profile as UserData);
              setUserRole(profile.role || "");
              uid = profileUid;
            }
          } catch (profileErr: any) {
            if (isAuthError(profileErr)) {
              router.replace("/(auth)/login" as any);
              return;
            }
            // Temporary network failure: show the empty state (the user can
            // retry via pull-to-refresh) instead of an infinite skeleton.
          }
          if (!uid) {
            setLoadingOnce(false);
            return;
          }
        }

        setCurrentUserId(uid);

        const alreadyFetched = isLoaded("dashboard");

        // Always load SQLite data immediately, regardless of network status
        // or whether the Firestore profile fetch below succeeds.
        const [localComplaints, localFeed, localReports, localClaims] = await Promise.all([
          getStudentComplaintsFromDb(uid),
          getLostFoundFeedFromDb(),
          getLostReportsFromDb(),
          getAllClaimsFromDb(),
        ]);
  if (localComplaints.length > 0) {
          setComplaints(localComplaints as any);
          setComplaintsLoading(false);
        }
        if (localFeed.length > 0) setFeedItems(localFeed.map((item: any) => ({ ...item, isMyPost: item.postedBy === uid })) as any);
      if (localReports.length > 0) {
          setLostReports(localReports as any);
          setUserLostReports(localReports.filter((r: any) => r.isMyPost === true || r.postedByUid === uid || (r as any).postedBy?.uid === uid) as any);
        }
        if (localClaims.length > 0) setClaimItems(localClaims as any);
if (alreadyFetched) {
          fetchComplaints(uid, true);
          fetchLostFound(uid, true);
          await registerPushToken();
          return;
        }
        markLoaded("dashboard");
        try {
          const res = await authAPI.myProfile();
          setHasPendingIdCard(res?.hasPendingIdCardRequest || false);
          if (res?.profile) {
            setUserData(res.profile as any);
            setUserRole(res.profile.role || "");
            saveUserCache(res.profile);
          }
        } catch {
        }

        await Promise.all([
          fetchComplaints(uid),
          fetchLostFound(uid),
        ]);
        await registerPushToken();
      } catch {
        // Error handled silently
      } finally {
        setLoadingOnce(false);
      }
    };

    init();

   return () => {};
  }, []);


useEffect(() => {
const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (appStateRef.current.match(/inactive|background/) && next === "active") {
        if (currentUserId) {
          fetchComplaints(currentUserId, true);
          fetchLostFound(currentUserId, true);
        }
      }
      appStateRef.current = next;
    });
    return () => sub.remove();
    // currentUserId must be a dependency: the listener is registered before
    // init() resolves the uid, so without it the closure would capture an
    // empty string forever and foreground refreshes would never run.
  }, [fetchComplaints, fetchLostFound, currentUserId]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(  
      (response) => {
        const data = response.notification.request.content.data as any;
        const { type, complaintId } = data || {};
        if (
          complaintId &&
          (type === "complaint_accepted" ||
            type === "complaint_in_progress" ||
            type === "complaint_completed" ||
            type === "complaint_rejected" ||
            type === "new_complaint" ||
            type === "new_rating")
        ) {
          switchTab("complaints");
        }
        if (type === "new_lost_found" || type === "item_handover") {
          switchTab("lostfound");
          setLfActiveTab("feed");
        }
        if (type === "new_lost_report") {
          switchTab("lostfound");
          setLfActiveTab("lostreports");
        }
      },
    );
    return () => sub.remove();
  }, []);

const switchTab = useCallback((tab: TabType) => {
    activeTabRef.current = tab;
    setActiveTab(tab);
    setMountedTabs(prev => (prev.includes(tab) ? prev : [...prev, tab]));
    requestAnimationFrame(() => {
      useLoadingStore.getState().setActiveTab("student", tab);
    });
  }, []);

const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (currentUserId) {
        if (activeTab === 'lostfound') {
          await fetchLostFound(currentUserId);
        } else if (activeTab === 'complaints') {
          await fetchComplaints(currentUserId);
        } else {
          await fetchComplaints(currentUserId);
          await fetchLostFound(currentUserId);
        }
      }
    } catch (err) {
      console.error("Error refreshing:", err);
    } finally {
      setRefreshing(false);
    }
  }, [currentUserId, fetchComplaints, fetchLostFound, activeTab]);

const handleCall = useCallback((phone: string | null, name: string | null) => {
    if (!phone?.trim()) return;
    setCallModal({ phone, name: name || "Staff" });
  }, []);

const [isLoggingOut, setIsLoggingOut] = useState(false);

const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      // Centralized logout: revokes the session on the server (best effort),
      // clears tokens, caches, sync cursors, in-memory state and the local
      // SQLite mirror, and resets the sync throttle so the next login always
      // reloads fresh data.
      await logoutSession();
      router.replace("/login" as any);
    } catch {
      setIsLoggingOut(false);
    }
  }, [router, isLoggingOut]);

const handleDeleteLostReport = useCallback((reportId: string) => {
    setDeleteReportModal(reportId);
  }, []);

  const executeDeleteLostReport = useCallback(async () => {
    if (!deleteReportModal) return;
    const reportId = deleteReportModal;
    setDeleteReportModal(null);
    setDeletingReportId(reportId);
    try {
      await lostReportsAPI.deleteReport(reportId);
      await deleteLostReportById(reportId);
      setLostReports((prev) => prev.filter((r) => r.id !== reportId));
      setUserLostReports((prev) => prev.filter((r) => r.id !== reportId));
      forceRefreshLostReports();
    } catch {
      showToast("Failed to delete report. Please try again.", "error");
    } finally {
      setDeletingReportId(null);
    }
  }, [deleteReportModal, forceRefreshLostReports, showToast]);

  const handleMarkFound = useCallback((id: string) => {
    setMarkFoundModal(id);
  }, []);

  const executeMarkFound = useCallback(async () => {
    if (!markFoundModal) return;
    const id = markFoundModal;
    setMarkFoundModal(null);
    try {
      await lostReportsAPI.markFound(id);
      setLostReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: "found" } : r)));
      setUserLostReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: "found" } : r)));
      forceRefreshLostReports();
    } catch (err: any) {
      showToast(err.message || "Failed to mark as found.", "error");
    }
  }, [markFoundModal, forceRefreshLostReports, showToast]);

  const bottomNavHeight = useMemo(() => 60 + insets.bottom, [insets.bottom]);
const firstName = useMemo(() => {
  const name = userData?.fullName?.trim();
  if (!name) return "";
  return name.split(" ")[0];
}, [userData?.fullName]);

  const handleOpenErp = useCallback(async () => {
    try {
      const erpSessionId = await getErpSessionId();
      if (erpSessionId) {
        router.push("/(student)/erp-dashboard" as any);
        return;
      }

      const uid = loadUserCache()?.uid ?? (await getAccessTokenUid());
      if (uid && (await hasSavedErpCredentials(uid))) {
        // Let erp-dashboard show cached academic data immediately while silently renewing the ERP session.
        router.push("/(student)/erp-dashboard" as any);
        return;
      }

      // Check only backend Redis session status on explicit tap (no background heartbeats).
      const status = await erpAPI.status(false).catch(() => null);
      if (status?.connected && status?.erpSessionId) {
        await setErpSessionId(status.erpSessionId);
        router.push("/(student)/erp-dashboard" as any);
        return;
      }

      router.push("/(student)/erp-login" as any);
    } catch {
      router.push("/(student)/erp-login" as any);
    }
  }, [router]);
  const recentComplaints = useMemo(() => complaints.slice(0, 3), [complaints]);

  const handleComplaintsRefreshed = useCallback(
    (fresh: Complaint[]) => {
      setComplaints(fresh as any);
      setDataCache("complaints", fresh);
    },
    [setDataCache],
  );

  const handleReportIssue = useCallback(() => {
    switchTab("report");
  }, [switchTab]);

  const handleGoComplaints = useCallback(() => {
    switchTab("complaints");
  }, [switchTab]);

  const NAV_TABS = useMemo<{
    key: TabType;
    icon: any;
    activeIcon: any;
    label: string;
  }[]>(() => [
    { key: "home", icon: "home-outline", activeIcon: "home", label: "Home" },
    {
      key: "report",
      icon: "warning-outline",
      activeIcon: "warning",
      label: "Report",
    },
    {
      key: "lostfound",
      icon: "search-outline",
      activeIcon: "search",
      label: "Lost & Found",
    },
    {
      key: "complaints",
      icon: "clipboard-outline",
      activeIcon: "clipboard",
      label: "Complaints",
    },
    {
      key: "profile",
      icon: "person-outline",
      activeIcon: "person",
      label: "Profile",
    },
  ], []);


  



return (
<ScreenWrapper
      loading={loading}
      skeleton="dashboard"
    >
  <View style={s.root}>
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
        <Toast
          visible={toastState.visible}
          message={toastState.message}
          type={toastState.type}
          onHide={() => setToastState((prev) => ({ ...prev, visible: false }))}
        />
  <CallConfirmationModal
          visible={!!callModal}
          name={callModal?.name}
          phone={callModal?.phone ?? ""}
          onCancel={() => setCallModal(null)}
          onConfirm={() => {
            if (callModal) Linking.openURL(`tel:${callModal.phone}`)
            setCallModal(null)
          }}
        />
        <ConfirmModal
          visible={!!deleteReportModal}
          variant="confirm"
          destructive
          title="Delete Lost Report"
          message="Are you sure you want to delete this report?"
          confirmText="Delete"
          cancelText="Cancel"
          onCancel={() => setDeleteReportModal(null)}
          onConfirm={executeDeleteLostReport}
        />
        <ConfirmModal
          visible={!!markFoundModal}
          variant="confirm"
          title="Mark as Found"
          message="Did you find your item?"
          confirmText="Yes, Found it!"
          cancelText="Cancel"
          onCancel={() => setMarkFoundModal(null)}
          onConfirm={executeMarkFound}
        />
  

        {visibleTabs.includes("home") && (
        <View
          style={[s.tabPane, !isTabVisible("home") && s.tabPaneHidden]}
          accessibilityElementsHidden={!isTabVisible("home")}
          importantForAccessibility={isTabVisible("home") ? "auto" : "no-hide-descendants"}
        >
          <ScrollView
            style={s.scroll}
       contentContainerStyle={[
              s.container,
              { paddingTop: insets.top + 20, paddingBottom: bottomNavHeight + 20 },
            ]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.accent]}
                tintColor={colors.accent}
              />
            }
          >
            <View style={s.greetingRow}>
              <Text style={s.greeting}>Hello, {firstName}</Text>
              <Text style={s.greetingSub}>
                Welcome back to your campus dashboard
              </Text>
            </View>
            {userRole === "student" && erpEnabled && (
              <TouchableOpacity
                style={[
                  s.erpCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
                onPress={handleOpenErp}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Check Your ERP Details"
              >
                <View
                  style={[
                    s.erpIconWrap,
                    {
                      backgroundColor: "#FFFFFF",
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <ExpoImage
                    source={require("../../assets/images/vcet.jpeg")}
                    style={s.erpIconImage}
                    contentFit="contain"
                    accessibilityLabel="VCET Logo"
                  />
                </View>
                <View style={s.erpCardTextWrap}>
                  <Text style={[s.erpCardTitle, { color: colors.text }]}>
                    Check Your ERP Details
                  </Text>
                  <Text
                    style={[s.erpCardSub, { color: colors.textSecondary }]}
                    numberOfLines={2}
                  >
                    Access your attendance and academic information.
                  </Text>
                </View>
                <AppIcon
                  name="chevron-forward"
                  size={20}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            )}
    {complaintsLoading && recentComplaints.length === 0 ? (
              <View style={s.activityLoadingWrap}>
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>Recent Activity</Text>
                </View>
                <View style={s.activityLoadingCard}>
                  <View style={s.activityLoadingBar} />
                  <View style={[s.activityLoadingBar, { width: "60%", marginTop: 10 }]} />
                  <View style={[s.activityLoadingBar, { width: "80%", marginTop: 10 }]} />
                </View>
              </View>
            ) : recentComplaints.length > 0 ? (
              <>
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>Recent Activity</Text>
                  <TouchableOpacity onPress={handleGoComplaints}>
                    <Text style={s.seeAll}>View All</Text>
                  </TouchableOpacity>
                </View>
                {recentComplaints.map((c) => {
                  const sm = statusConfig[c.status] || statusConfig.pending;
                  const issue = c.subIssue || c.customIssue || "Issue reported";
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={s.activityCard}
                      onPress={handleGoComplaints}
                      activeOpacity={0.85}
                    >
                      <View style={s.activityLeft}>
                        <View style={s.activityIconWrap}>
                          <CategoryIcon category={c.category} size={35} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.activityTitle} numberOfLines={1}>
                            {issue}
                          </Text>
                          <Text style={s.activitySub} numberOfLines={1}>
                            {c.building} • {formatAgo(c.createdAt)}
                          </Text>
                        </View>
                      </View>
                      <View style={[s.statusPill, { backgroundColor: sm.bg }]}>
                        <Text style={[s.statusPillText, { color: sm.color }]}>
                          {sm.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </>
            ) : (
              <View style={s.emptyState}>
                <View style={s.emptyIconWrap}>
                  <AppIcon
                    name="clipboard-outline"
                    size={40}
                    color={colors.accent}
                  />
                </View>
                <Text style={s.emptyStateTitle}>No recent activity</Text>
                <Text style={s.emptyStateSub}>
                  Use the tabs below to report issues or check lost items
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
        )}

        {visibleTabs.includes("complaints") && (
        <View
          style={[s.tabPane, !isTabVisible("complaints") && s.tabPaneHidden]}
          accessibilityElementsHidden={!isTabVisible("complaints")}
          importantForAccessibility={isTabVisible("complaints") ? "auto" : "no-hide-descendants"}
        >
   <ComplaintsSection
            complaints={complaints}
            complaintsLoading={complaintsLoading}
            filterTab={filterTab}
            refreshing={refreshing}
            onRefresh={onRefresh}
            onSetFilterTab={setFilterTab}
            onCall={handleCall}
            bottomNavHeight={bottomNavHeight}
            topInset={insets.top}
      onComplaintsRefreshed={handleComplaintsRefreshed}
            onReportIssue={handleReportIssue}
          />
        </View>
        )}

        {visibleTabs.includes("lostfound") && (
        <View
          style={[s.tabPane, !isTabVisible("lostfound") && s.tabPaneHidden]}
          accessibilityElementsHidden={!isTabVisible("lostfound")}
          importantForAccessibility={isTabVisible("lostfound") ? "auto" : "no-hide-descendants"}
        >
          <LostFoundSection
            feedItems={feedItems}
            lostReports={lostReports}
            userLostReports={userLostReports}
            claimItems={claimItems}
            lfLoading={lfLoading}
            lfOffline={lfOffline}
            lfActiveTab={lfActiveTab}
            refreshing={refreshing}
            onRefresh={onRefresh}
            onSetLfActiveTab={setLfActiveTab}
            onMarkFound={handleMarkFound}
            onDeleteLostReport={handleDeleteLostReport}
       onForceRefreshLostReports={forceRefreshLostReports}
onForceRefreshFeed={forceRefreshFeed}
            onImageViewer={setImageViewerUri}
            deletingReportId={deletingReportId}
            formatDate={formatDate}
            formatAgo={formatAgo}
        />
        </View>
        )}

        {visibleTabs.includes("report") && (
        <View
          style={[s.tabPane, !isTabVisible("report") && s.tabPaneHidden]}
          accessibilityElementsHidden={!isTabVisible("report")}
          importantForAccessibility={isTabVisible("report") ? "auto" : "no-hide-descendants"}
        >
          <ReportSection
            bottomNavHeight={bottomNavHeight}
            onBackToHome={() => switchTab("home")}
       />
        </View>
        )}

        {visibleTabs.includes("profile") && (
        <View
          style={[s.tabPane, !isTabVisible("profile") && s.tabPaneHidden]}
          accessibilityElementsHidden={!isTabVisible("profile")}
          importantForAccessibility={isTabVisible("profile") ? "auto" : "no-hide-descendants"}
        >
          <ProfileSection
            userData={userData}
            onLogout={handleLogout}
            isLoggingOut={isLoggingOut}
            hasPendingIdCard={hasPendingIdCard}
            onIdCardUpdate={fetchProfile}
          />
        </View>
        )}
        <View
          style={[
            s.bottomNav,
            { paddingBottom: insets.bottom + 10, height: bottomNavHeight },
          ]}
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={s.navItem}
                onPress={() => {
                  if (tab.key === "report") switchTab("report");
                  else if (tab.key === "lostfound") switchTab("lostfound");
                  else switchTab(tab.key as TabType);
                }}
              >
                <AppIcon
                  name={isActive ? tab.activeIcon : tab.icon}
                  size={22}
                  color={isActive ? colors.accent : colors.textMuted}
                />
                <Text style={[s.navLabel, isActive && s.navLabelActive]}>
                  {tab.label}
                </Text>
                {isActive && <View style={s.navActiveDot} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {imageViewerUri && (
          <ImageViewer
            uri={imageViewerUri}
            visible={!!imageViewerUri}
            onClose={() => setImageViewerUri(null)}
          />
        )}
      </View>
    </ScreenWrapper>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  // Tab panes stay mounted so switching tabs never remounts a section (no
  // list rebuild, no lost scroll position, no re-run of mount effects).
  // Inactive panes are fully hidden from layout and accessibility.
  tabPane: { flex: 1 },
  tabPaneHidden: { display: "none" },

  topBarTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  scroll: { flex: 1 },
container: { paddingHorizontal: 20, paddingTop: 20 },
  greetingRow: { marginBottom: 24 },
  erpCard: {
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
    borderWidth: 1,
  },
  erpIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  erpIconImage: {
    width: "100%",
    height: "100%",
  },
  erpCardTextWrap: {
    flex: 1,
  },
  erpCardTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  erpCardSub: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 18,
  },
  greeting: {
    fontSize: 26,
    fontWeight: "800",
    color: c.text,
    letterSpacing: -0.5,
  },
  greetingSub: { fontSize: 14, color: c.textSecondary, marginTop: 4 },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  seeAll: { fontSize: 13, color: c.accent, fontWeight: "600" },
  activityCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: c.borderSubtle,
  },
  activityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  activityIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  activityTitle: { fontSize: 14, fontWeight: "600", color: c.text },
  activitySub: { fontSize: 12, color: c.textSecondary, marginTop: 2 },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 8,
  },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  emptyState: { alignItems: "center", paddingTop: 60, paddingBottom: 20 },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: c.text,
    marginBottom: 6,
  },
emptyStateSub: {
    fontSize: 13,
    color: c.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  activityLoadingWrap: { width: "100%" },
  activityLoadingCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1.5,
    borderColor: c.border,
    marginBottom: 8,
  },
  activityLoadingBar: {
    height: 12,
    width: "100%",
    backgroundColor: c.surfaceAlt,
    borderRadius: 6,
  },
  bottomNav: {
    flexDirection: "row",
    backgroundColor: c.tabBarBg,
    borderTopWidth: 1,
    borderTopColor: c.tabBarBorder,
    paddingTop: 10,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 8,
  },
  navItem: { flex: 1, alignItems: "center", gap: 3, position: "relative" },
  navLabel: { fontSize: 9, color: c.textMuted, fontWeight: "600" },
  navLabelActive: { color: c.accent, fontWeight: "700" },
  navActiveDot: {
    position: "absolute",
    bottom: -10,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.accent,
  },
});