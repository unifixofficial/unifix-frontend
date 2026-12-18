import { router, useLocalSearchParams } from "expo-router";

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState, AppStateStatus,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PanResponder,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import StaffFoundScreen from "./staff-found";
import StaffHistoryScreen from "./staff-history";
import StaffProfileScreen from "./staff-profile";

import { Ionicons } from "@expo/vector-icons";

import * as Notifications from "expo-notifications";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { authAPI, complaintsAPI } from "../../services/api";

import { useLoadingStore } from "@/store/loadingStore";
import ScreenWrapper from "@/wrappers/ScreenWrapper";
import { getValidAccessToken } from '@/utils/secureAuth';
import { getStaffComplaintsFromDb, syncStaffComplaints } from "../../sync/syncManager";
import { loadUserCache, saveUserCache } from "../../utils/cache";
import { isAuthError } from "../../utils/session";
import { ThemeColors, useAppTheme } from "@/theme";
import { UniFiXLogo } from "@/components/ui/UniFiXLogo";

const { width: SW, height: SH } = Dimensions.get("window");


const formatTs = (ts: any): string => {
  if (!ts) return "N/A";
  const date = ts.toDate ? ts.toDate() : new Date((ts._seconds ?? ts) * 1000);
  return date.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: true,
  });
};

const CAT_ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {


  electrical: "flash-outline",
  plumbing: "water-outline",
  carpentry: "hammer-outline",
  cleaning: "sparkles-outline",
  technician: "desktop-outline",
  safety: "shield-outline",
  others: "clipboard-outline",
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
  submittedByName: string;
  submittedByEmail: string;
  submittedByRole: string;
  submittedByPhone?: string;
  photoUrl?: string | null;
  createdAt: any;
  assignedTo?: string;
  assignedToName?: string;
  rejectedBy?: {
    uid: string;
    name: string;
    reason: string;
    rejectedAt: string;
  }[];
  assignableTo?: string[];
};

type StaffData = {
  fullName: string;
  email: string;
  designation: string;
  employeeId: string;
  experience: string;
  phone?: string;
  photoUrl?: string;
  gender?: string;
  nationalIdCardUrl?: string;
};

type TabType = "tasks" | "lostfound" | "history" | "profile";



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
  const reset = () => {
    lastScale.current = 1;
    lastX.current = 0;
    lastY.current = 0;
    scale.setValue(1);
    translateX.setValue(0);
    translateY.setValue(0);
  };
  useEffect(() => {
    if (visible) reset();
  }, [visible]);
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
      <View style={iv.overlay}>
        <TouchableOpacity style={iv.closeBtn} onPress={onClose}>
          <Ionicons name="close" size={20} color="#fff" />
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
            <Image source={{ uri }} style={iv.image} resizeMode="contain" />
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const iv = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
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
  },
  image: { width: SW, height: SH },
});

export default memo(function StaffDashboardScreen() {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const STATUS_CONFIG = useMemo<Record<string, { label: string; color: string; bg: string }>>(() => ({
    pending: { label: "New", color: colors.warning, bg: colors.warningSoft },
    assigned: { label: "Assigned", color: colors.info, bg: colors.infoSoft },
    in_progress: { label: "In Progress", color: colors.purple, bg: colors.purpleSoft },
    completed: { label: "Completed", color: colors.accent, bg: colors.accentSoft },
    rejected: { label: "Rejected", color: colors.danger, bg: colors.dangerSoft },
  }), [colors]);
  const { openComplaintId, openTab, openLFTab } = useLocalSearchParams<{
    openComplaintId?: string;
    openTab?: string;
    openLFTab?: string;
  }>();

  const [allComplaints, setAllComplaints] = useState<Complaint[]>([]);

 const [staffData, setStaffData] = useState<StaffData | null>(null);
  const [staffUid, setStaffUid] = useState<string | null>(null);
 const [loading, setLoading] = useState(true);
  const [dataReady, setDataReady] = useState(false);
 const hasBootstrapped = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const [skeletonEnabled, setSkeletonEnabled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [ratingCount, setRatingCount] = useState(0);
const [activeTab, setActiveTab] = useState<TabType>(
  () => (useLoadingStore.getState().getActiveTab("staff", "tasks") as TabType)
);
const activeTabRef = useRef<TabType>(activeTab);
 
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(
    null,
  );
  const [detailVisible, setDetailVisible] = useState(false);
  const [rejectVisible, setRejectVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);



  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);


  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<any>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const pendingOpenComplaintId = useRef<string | null>(null);



  const showToast = useCallback((
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastAnim.setValue(0);
    Animated.spring(toastAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 80,
      friction: 10,
    }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => setToast(null));
    }, 3000);
  }, [toastAnim]);
const subscribeToComplaints = useCallback((uid: string) => {
    // Replaced by SQLite sync no live Firestore listeners needed
  }, []);

const refreshStaffProfile = useCallback((uid: string) => {
    authAPI.myProfile().then((res) => {
      if (res?.profile) {
        setStaffData(res.profile as any);
        const { mmkvSetJSON } = require('@/utils/mmkv');
        mmkvSetJSON(`user_${uid}`, res.profile);
      }
    }).catch(() => {});
  }, []);

const refetchAll = useCallback(async (uid: string, skipCache = false, silent = false) => {
    try {
      const local = await getStaffComplaintsFromDb(uid);
      if (local.length > 0) {
        setAllComplaints(local as any);
      }
    } catch {}

    // Always clear loading after the SQLite read, regardless of silent flag.
    // This mirrors the Admin pattern: SQLite read → dismiss skeleton immediately,
    // network sync result only updates data, never re-shows skeleton.
    setLoading(false);
    setDataReady(true);
    if (silent) setSkeletonEnabled(false);

    try {
      await syncStaffComplaints();
      const updated = await getStaffComplaintsFromDb(uid);
      setAllComplaints(updated as any);
      if (!silent) setIsOffline(false);
    } catch {
      if (!silent) setIsOffline(true);
    } finally {
      if (!silent) {
        setRefreshing(false);
      }
    }

    try {
      const profileRes = await authAPI.myProfile();
      if (profileRes?.profile) {
        setAvgRating(profileRes.profile.avgRating ?? null);
        setRatingCount(profileRes.profile.ratingCount ?? 0);
      }
    } catch {}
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
    const bootstrap = async () => {
      if (hasBootstrapped.current) return;

      let cachedUser: any = loadUserCache();

      if (!cachedUser?.uid) {
        // The user cache can be missing (cleared/expired) while the session
        // token is still valid — recover the identity from the API instead of
        // leaving the dashboard permanently blank.
        try {
          const res = await authAPI.myProfile();
          const profile = res?.profile ?? null;
          // my-profile returns `id`; normalize to the `uid` field the rest
          // of the app expects in the user cache.
          const profileUid = profile?.uid ?? profile?.id ?? null;
          if (profile && profileUid) {
            saveUserCache({ ...profile, uid: profileUid });
            cachedUser = { ...profile, uid: profileUid };
          }
        } catch (e: any) {
          setSkeletonEnabled(false);
          setLoading(false);
          setDataReady(true);
          if (isAuthError(e)) {
            router.replace("/(auth)/login" as any);
          }
          return;
        }
      }

      if (cachedUser?.uid) {
        hasBootstrapped.current = true;
        setStaffUid(cachedUser.uid);

    const { mmkvGetJSON } = require('@/utils/mmkv');
        const cachedStaff = mmkvGetJSON(`user_${cachedUser.uid}`);
        if (cachedStaff) {
          setStaffData(cachedStaff);
        }
        const localComplaints = await getStaffComplaintsFromDb(cachedUser.uid);
        if (localComplaints.length > 0) {
          setAllComplaints(localComplaints as any);
        }
        // Always dismiss skeleton after the SQLite read attempt, whether or not
        // SQLite had data. Matches Admin's unconditional setDataReady(true) pattern.
        setDataReady(true);
        setLoading(false);
        setSkeletonEnabled(false);

      refreshStaffProfile(cachedUser.uid);

        // background: subscribe + refetch
        subscribeToComplaints(cachedUser.uid);
        refetchAll(cachedUser.uid, true);
        registerPushToken();
        return;
      }

      setSkeletonEnabled(true);
    };

    bootstrap();

return () => {
      if (unsubRef.current) unsubRef.current();
    };
  }, [router, subscribeToComplaints, registerPushToken, refetchAll]);

  useEffect(() => {
    if (openComplaintId) {
      pendingOpenComplaintId.current = openComplaintId as string;
    }
  }, [openComplaintId]);

  useEffect(() => {
    if (pendingOpenComplaintId.current && allComplaints.length > 0) {
      const found = allComplaints.find(
        (c) => c.id === pendingOpenComplaintId.current,
      );
      if (found) {
        setActiveTab("tasks");
        setSelectedComplaint(found);
        setDetailVisible(true);
        pendingOpenComplaintId.current = null;
      }
    }
  }, [allComplaints]);

  useEffect(() => {
    if (openTab === "lostfound") {
      setActiveTab("lostfound");
    }
  }, [openTab]);

 
const lastBgTime = useRef<number | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inFlightSyncRef = useRef<boolean>(false);
  const syncPendingRef = useRef<boolean>(false);

  const triggerStaffSync = useCallback(async (uid: string) => {
    if (inFlightSyncRef.current) {
      syncPendingRef.current = true;
      return;
    }
    inFlightSyncRef.current = true;
    syncPendingRef.current = false;
    try {
      await syncStaffComplaints();
      const updated = await getStaffComplaintsFromDb(uid);
      setAllComplaints(updated as any);
    } catch {}
    finally {
      inFlightSyncRef.current = false;
      if (syncPendingRef.current) {
        syncPendingRef.current = false;
        triggerStaffSync(uid);
      }
    }
  }, []);

  const startPolling = useCallback((uid: string) => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    pollingRef.current = setInterval(() => {
      triggerStaffSync(uid);
    }, 30000); // every 30 seconds
  }, [triggerStaffSync]);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  // Listen for incoming FCM push notifications to trigger immediate sync
  useEffect(() => {
    const notifSub = Notifications.addNotificationReceivedListener(async (notification) => {
      const data: any = notification.request?.content?.data;
      const notifType = typeof data?.type === 'string' ? data.type : '';
      if (staffUid && (!notifType || ['escalation', 'complaint', 'complaint_assigned', 'complaint_status', 'complaint_escalated'].includes(notifType))) {
        triggerStaffSync(staffUid);
      }
    });
    return () => notifSub.remove();
  }, [staffUid, triggerStaffSync]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (appStateRef.current.match(/inactive|background/) && next === "active") {
        if (staffUid) {
          refetchAll(staffUid, true, true);
          startPolling(staffUid);
        }
      } else if (next.match(/inactive|background/)) {
        stopPolling();
      }
      appStateRef.current = next;
    });
    return () => sub.remove();  
  }, [staffUid, refetchAll, startPolling, stopPolling]);

  // Start polling when staffUid is ready
  useEffect(() => {
    if (staffUid) startPolling(staffUid);
    return () => stopPolling();
  }, [staffUid, startPolling, stopPolling]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (staffUid) {
       const { setMeta } = await import('../../db/metadataDb');
        await setMeta('staff_complaints_hash', '');
        await refetchAll(staffUid, true);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleCall = useCallback((phone?: string) => {
    if (!phone?.trim()) {
      showToast("No phone number available.", "info");
      return;
    }
    Linking.openURL(`tel:${phone.trim()}`);
  }, [showToast]);

const handleAccept = useCallback(async (complaintId: string) => {
    setActionLoading(complaintId);
    try {
      await complaintsAPI.accept(complaintId);
      showToast("Task accepted!", "success");
      setDetailVisible(false);
      if (staffUid) {
        const { setMeta } = await import('../../db/metadataDb');
        await setMeta('staff_complaints_hash', '');
        await refetchAll(staffUid, true, true);
      }
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [showToast, staffUid, refetchAll]);

  const openRejectModal = useCallback((complaintId: string) => {
    setRejectTarget(complaintId);
    setRejectReason("");
    setDetailVisible(false);
    setRejectVisible(true);
  }, []);

  const handleReject = useCallback(async () => {
    if (!rejectReason.trim()) {
      showToast("Please enter a rejection reason.", "error");
      return;
    }
    if (!rejectTarget) return;
    setActionLoading(rejectTarget);
    try {
     await complaintsAPI.reject(rejectTarget, rejectReason.trim());
      showToast("Rejected.", "info");
      setRejectVisible(false);
      setRejectTarget(null);
      if (staffUid) {
        const { setMeta } = await import('../../db/metadataDb');
        await setMeta('staff_complaints_hash', '');
        await refetchAll(staffUid, true, true);
      }
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [rejectReason, rejectTarget, showToast]);

const handleUpdateStatus = useCallback(async (complaintId: string, status: string) => {
    setActionLoading(complaintId);
    try {
      await complaintsAPI.updateStatus(complaintId, status);
      showToast("Status updated!", "success");
      setDetailVisible(false);
      if (staffUid) {
        const { setMeta } = await import('../../db/metadataDb');
        await setMeta('staff_complaints_hash', '');
        await refetchAll(staffUid, true, true);
      }
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [showToast, staffUid, refetchAll]);


  const uid = staffUid ?? "";
  const pending = useMemo(() => allComplaints.filter(
    (c) =>
      c.status === "pending" &&
      Array.isArray(c.assignableTo) &&
      c.assignableTo.includes(uid),
  ), [allComplaints, uid]);
  const active = useMemo(() => allComplaints.filter(
    (c) =>
      (c.status === "assigned" || c.status === "in_progress") &&
      c.assignedTo === uid,
  ), [allComplaints, uid]);

 

  const inProgress = useMemo(() => allComplaints.filter(
    (c) => c.status === "in_progress" && c.assignedTo === uid,
  ), [allComplaints, uid]);
  const assigned = useMemo(() => allComplaints.filter(
    (c) => c.status === "assigned" && c.assignedTo === uid,
  ), [allComplaints, uid]);
  const allTasks = useMemo(() => [...inProgress, ...assigned, ...pending], [inProgress, assigned, pending]);
  const today = useMemo(() => new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }), []);
  const firstName = useMemo(() => staffData?.fullName?.split(" ")[0] ?? "Team", [staffData?.fullName]);
  const bottomNavHeight = useMemo(() => 60 + insets.bottom, [insets.bottom]);

  const STAT_ITEMS = useMemo(() => [
    {
      iconName: "clipboard-outline" as keyof typeof Ionicons.glyphMap,
      iconBg: colors.accentSoft,
      iconColor: colors.accent,
      label: "PENDING",
      value: pending.length,
      sub: `+${Math.min(pending.length, 3)} since morning`,
      subColor: colors.purple,
    },
    {
      iconName: "flash-outline" as keyof typeof Ionicons.glyphMap,
      iconBg: colors.warningSoft,
      iconColor: colors.warning,
      label: "IN PROGRESS",
      value: active.filter((c) => c.status === "in_progress").length,
      sub: `${Math.min(active.length, 4)} Priority`,
      subColor: colors.warning,
    },
    {
      iconName: "checkmark-circle-outline" as keyof typeof Ionicons.glyphMap,
      iconBg: colors.accentSoft,
      iconColor: colors.accent,
      label: "COMPLETED",
      value: allComplaints.filter((c) => c.status === "completed" && c.assignedTo === uid).length,
sub: "Last 7 days",
subColor: colors.accent,
    },
    {
      iconName: "star-outline" as keyof typeof Ionicons.glyphMap,
      iconBg: colors.warningSoft,
      iconColor: colors.warning,
      label: "RATING",
      value: avgRating !== null ? `${avgRating}/5` : "—",
      sub:
        ratingCount > 0
          ? `${ratingCount} rating${ratingCount > 1 ? "s" : ""}`
          : "No ratings yet",
      subColor: colors.warning,
    },
  ], [pending.length, active, allComplaints, uid, avgRating, ratingCount, colors]);

  const renderTaskCard = (c: Complaint) => {
    const sc = STATUS_CONFIG[c.status] || STATUS_CONFIG.pending;
    const catIconName = CAT_ICON_MAP[c.category] || "clipboard-outline";
    const catLabel = c.category.charAt(0).toUpperCase() + c.category.slice(1);
    const title = c.subIssue || c.customIssue || "Issue";
    const location = c.building || "Campus";
    return (
      <View key={c.id} style={s.taskCard}>
        {c.photoUrl ? (
          <TouchableOpacity
            onPress={() => setImageViewerUri(c.photoUrl!)}
            activeOpacity={0.9}
            style={{ position: "relative" }}
          >
            <Image
              source={{ uri: c.photoUrl }}
              style={s.taskPhoto}
              resizeMode="cover"
            />
            <View style={[s.urgentBadge, { backgroundColor: sc.color }]}>
              <Text style={s.urgentBadgeText}>{sc.label.toUpperCase()}</Text>
            </View>
          </TouchableOpacity>
        ) : null}
        <View style={s.taskBody}>
          {!c.photoUrl && (
            <View style={[s.statusBadgeTop, { backgroundColor: sc.bg }]}>
              <Text style={[s.statusBadgeTopText, { color: sc.color }]}>
                {sc.label}
              </Text>
            </View>
          )}
          <Text style={s.taskTitle} numberOfLines={2}>
            {title}
          </Text>
          <View style={s.taskCatBadge}>
            <Ionicons name={catIconName} size={12} color={colors.accent} />
            <Text style={s.taskCatText}>{catLabel.toUpperCase()}</Text>
          </View>
          <View style={s.taskLocationRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={s.taskLocationText} numberOfLines={1}>
              {location}
            </Text>
          </View>
          <View style={s.taskReporterRow}>
            <View style={s.taskReporterAvatar}>
              <Text style={s.taskReporterAvatarText}>
                {c.submittedByName?.[0]?.toUpperCase()}
              </Text>
            </View>
            <Text style={s.taskReporterName}>
              Reporter: {c.submittedByName}
            </Text>
          </View>
          {c.status === "completed" && (c as any).rating != null && (
            <View style={s.taskRatingRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Ionicons
                  key={star}
                  name={star <= (c as any).rating ? "star" : "star-outline"}
                  size={14}
                  color={star <= (c as any).rating ? colors.warning : colors.border}
                />
              ))}
              <Text style={s.taskRatingText}>
                {(c as any).rating}/5, rated by reporter
              </Text>
            </View>
          )}
          <View style={s.taskBtnRow}>
            {c.status === "pending" && (
              <>
                <TouchableOpacity
                  style={s.acceptBtn}
                  onPress={() => handleAccept(c.id)}
                  disabled={actionLoading === c.id}
                >
                  {actionLoading === c.id ? (
                    <ActivityIndicator color={colors.textOnAccent} size="small" />
                  ) : (
                    <Text style={s.acceptBtnText}>Accept</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.detailBtn}
                  onPress={() => {
                    setSelectedComplaint(c);
                    setDetailVisible(true);
                  }}
                >
                  <Text style={s.detailBtnText}>View Details</Text>
                </TouchableOpacity>
              </>
            )}
            {c.status === "assigned" && (
              <>
                <TouchableOpacity
                  style={s.progressBtn}
                  onPress={() => handleUpdateStatus(c.id, "in_progress")}
                  disabled={actionLoading === c.id}
                >
                  {actionLoading === c.id ? (
                    <ActivityIndicator color={colors.textOnAccent} size="small" />
                  ) : (
                    <Text style={s.acceptBtnText}>Start Work</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.detailBtn}
                  onPress={() => {
                    setSelectedComplaint(c);
                    setDetailVisible(true);
                  }}
                >
                  <Text style={s.detailBtnText}>View Details</Text>
                </TouchableOpacity>
              </>
            )}
            {c.status === "in_progress" && (
              <>
                <TouchableOpacity
                  style={s.acceptBtn}
                  onPress={() => handleUpdateStatus(c.id, "completed")}
                  disabled={actionLoading === c.id}
                >
                  {actionLoading === c.id ? (
                    <ActivityIndicator color={colors.textOnAccent} size="small" />
                  ) : (
                    <Text style={s.acceptBtnText}>Mark Complete</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.detailBtn}
                  onPress={() => {
                    setSelectedComplaint(c);
                    setDetailVisible(true);
                  }}
                >
                  <Text style={s.detailBtnText}>View Details</Text>
                </TouchableOpacity>
              </>
            )}
            {(c.status === "completed" || c.status === "rejected") && (
              <TouchableOpacity
                style={[s.detailBtn, { flex: 1 }]}
                onPress={() => {
                  setSelectedComplaint(c);
                  setDetailVisible(true);
                }}
              >
                <Text style={s.detailBtnText}>View Details</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };


const BOTTOM_TABS = useMemo<{
  key: TabType;
  iconName: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
  label: string;
  badge?: number;
}[]>(() => [
  { key: "tasks", iconName: "clipboard-outline", iconActive: "clipboard", label: "Tasks", badge: pending.length },
  { key: "lostfound", iconName: "search-outline", iconActive: "search", label: "Lost & Found" },
  { key: "history", iconName: "time-outline", iconActive: "time", label: "History" },
  { key: "profile", iconName: "person-circle-outline", iconActive: "person-circle", label: "Profile" },
], [pending.length]);

  return (
<ScreenWrapper
      loading={skeletonEnabled && !dataReady}
      skeleton="staff"
      roleReady={true}
    >
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.card} />

      {activeTab === "tasks" ? (
  <ScrollView
            style={s.tabScroll}
            contentContainerStyle={[
              s.tabContainer,
              { paddingBottom: bottomNavHeight + 20 },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.accent]}
                tintColor={colors.accent}
              />
            }
          >
            <View style={s.topBar}>
              <View style={s.topBarLeft}>
                <View style={[s.topBarLogoCircle, colors.isDark && s.topBarLogoCircleDark]}>
                  <UniFiXLogo size={colors.isDark ? 34 : 32} />
                </View>
                <Text style={s.topBarTitle}>UniFiX</Text>
              </View>
              <View style={s.topBarRight}>
                <TouchableOpacity onPress={() => setActiveTab("profile")}>
                  {staffData?.photoUrl ? (
                    <Image
                      source={{ uri: staffData.photoUrl }}
                      style={s.topBarAvatar}
                    />
                  ) : (
                    <View style={s.topBarAvatarEmpty}>
                      <Text style={s.topBarAvatarText}>
                        {staffData?.fullName?.[0]?.toUpperCase() || "S"}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>
            {isOffline && (
              <View
                style={{
                  backgroundColor: colors.warning,
                  padding: 8,
                  alignItems: "center",
                  borderRadius: 8,
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{ color: colors.textOnAccent, fontSize: 12, fontWeight: "600" }}
                >
                  {"You're offline, showing cached data"}
                </Text>
              </View>
            )}
            <View style={s.welcomeBanner}>
              <Text style={s.welcomeLabel}>STAFF DASHBOARD</Text>
              <Text style={s.welcomeName}>Welcome, {firstName}</Text>
              <View style={s.welcomeDateRow}>
                <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
                <Text style={s.welcomeDate}>{today}</Text>
              </View>
            </View>
            <View style={s.statsGrid}>
              {STAT_ITEMS.map((stat) => (
                <View key={stat.label} style={s.statCard}>
                  <View
                    style={[s.statIconWrap, { backgroundColor: stat.iconBg }]}
                  >
                    <Ionicons
                      name={stat.iconName}
                      size={20}
                      color={stat.iconColor}
                    />
                  </View>
                  <Text style={s.statLabel}>{stat.label}</Text>
                  <Text style={s.statValue}>{stat.value}</Text>
                  <Text style={[s.statSub, { color: stat.subColor }]}>
                    {stat.sub}
                  </Text>
                </View>
              ))}
            </View>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Active Tasks</Text>
            </View>
       {refreshing ? (
              <>
                <View style={[s.taskCard, { opacity: 0.6 }]}>
                  <View style={{ padding: 16 }}>
                    <View style={{ height: 20, width: 80, backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                    <View style={{ height: 16, width: "70%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 10 }} />
                    <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 10 }} />
                    <View style={{ height: 13, width: "50%", backgroundColor: colors.surfaceMuted, borderRadius: 6 }} />
                  </View>
                </View>
                <View style={[s.taskCard, { opacity: 0.6 }]}>
                  <View style={{ padding: 16 }}>
                    <View style={{ height: 20, width: 80, backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                    <View style={{ height: 16, width: "70%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 10 }} />
                    <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 10 }} />
                    <View style={{ height: 13, width: "50%", backgroundColor: colors.surfaceMuted, borderRadius: 6 }} />
                  </View>
                </View>
              </>
            ) : allTasks.length === 0 ? (
              <View style={s.emptyState}>
                <View style={s.emptyIconWrap}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={36}
                    color={colors.accent}
                  />
                </View>
                <Text style={s.emptyText}>All clear! No tasks assigned.</Text>
              </View>
            ) : (
     allTasks.map((c) => renderTaskCard(c))
            )}
          </ScrollView>
        ) : null}

<View style={{ flex: 1, display: activeTab === "lostfound" ? "flex" : "none" }}>
  <StaffFoundScreen initialTab={openLFTab as any} />
</View>

<View style={{ flex: 1, display: activeTab === "history" ? "flex" : "none" }}>
  <StaffHistoryScreen
    allComplaints={allComplaints}
    staffUid={staffUid}
    refreshing={refreshing}
    onRefresh={onRefresh}
  />
</View>

<View style={{ flex: 1, display: activeTab === "profile" ? "flex" : "none" }}>
  <StaffProfileScreen onProfileUpdate={() => staffUid && refreshStaffProfile(staffUid)} />
</View>
        <View
          style={[
            s.bottomBar,
            { paddingBottom: insets.bottom + 10, height: bottomNavHeight },
          ]}
        >
          {BOTTOM_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={s.bottomTab}
onPress={() => {
  activeTabRef.current = tab.key;
  useLoadingStore.getState().setActiveTab("staff", tab.key);
  setActiveTab(tab.key);
}}
              >
                <View style={{ position: "relative" }}>
                  <Ionicons
                    name={isActive ? tab.iconActive : tab.iconName}
                    size={22}
                    color={isActive ? colors.accent : colors.textMuted}
                  />
                  {tab.badge != null && tab.badge > 0 && (
                    <View style={s.badgeDot}>
                      <Text style={s.badgeDotText}>{tab.badge}</Text>
                    </View>
                  )}
                </View>
                <Text style={[s.bottomLabel, isActive && s.bottomLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Modal
          visible={detailVisible}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setDetailVisible(false)}
        >
          <View style={s.modalRoot}>
            <View style={s.modalTopBar}>
              <TouchableOpacity
                onPress={() => setDetailVisible(false)}
                style={s.modalBackBtn}
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
              </TouchableOpacity>
              <Text style={s.modalTopTitle}>Task Details</Text>
              <View style={{ width: 36 }} />
            </View>
            {selectedComplaint && (
              <ScrollView contentContainerStyle={s.modalContent}>
                {selectedComplaint.photoUrl ? (
                  <TouchableOpacity
                    onPress={() =>
                      setImageViewerUri(selectedComplaint.photoUrl!)
                    }
                    activeOpacity={0.9}
                  >
                    <Image
                      source={{ uri: selectedComplaint.photoUrl }}
                      style={s.modalPhoto}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : null}
                <Text style={s.modalIssueTitle}>
                  {selectedComplaint.subIssue ||
                    selectedComplaint.customIssue ||
                    "Issue"}
                </Text>
                <View
                  style={[
                    s.statusPill,
                    {
                      backgroundColor: (
                        STATUS_CONFIG[selectedComplaint.status] ||
                        STATUS_CONFIG.pending
                      ).bg,
                      alignSelf: "flex-start",
                      marginBottom: 16,
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.statusPillText,
                      {
                        color: (
                          STATUS_CONFIG[selectedComplaint.status] ||
                          STATUS_CONFIG.pending
                        ).color,
                      },
                    ]}
                  >
                    {
                      (
                        STATUS_CONFIG[selectedComplaint.status] ||
                        STATUS_CONFIG.pending
                      ).label
                    }
                  </Text>
                </View>
                <Text style={s.modalSectionLabel}>REPORTER</Text>
                <View style={s.reporterCard}>
                  <View style={s.reporterAvatar}>
                    <Text style={s.reporterAvatarText}>
                      {selectedComplaint.submittedByName?.[0]?.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.reporterName}>
                      {selectedComplaint.submittedByName}
                    </Text>
                    {selectedComplaint.submittedByPhone ? (
                      <Text style={s.reporterPhone}>
                        {selectedComplaint.submittedByPhone}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={s.callBtn}
                    onPress={() =>
                      handleCall(selectedComplaint.submittedByPhone)
                    }
                  >
                    <Ionicons name="call-outline" size={20} color={colors.accent} />
                  </TouchableOpacity>
                </View>
                <Text style={s.modalSectionLabel}>LOCATION</Text>
                <View style={s.locationCard}>
                  <View style={s.locationCardIcon}>
                    <Ionicons
                      name="location-outline"
                      size={20}
                      color={colors.accent}
                    />
                  </View>
                  <View>
                    <Text style={s.locationCardMain}>
                      {selectedComplaint.building || "Campus"}
                    </Text>
                    <Text style={s.locationCardSub}>
                      {selectedComplaint.roomDetail || "—"}
                    </Text>
                  </View>
                </View>
                <Text style={s.modalSectionLabel}>SUBMITTED</Text>
                <View style={s.descCard}>
                  <Text style={s.descText}>{formatTs(selectedComplaint.createdAt)}</Text>
                </View>

                {selectedComplaint.description ? (
                  <>
                    <Text style={s.modalSectionLabel}>DESCRIPTION</Text>
                    <View style={s.descCard}>
                      <Text style={s.descText}>
                        {selectedComplaint.description}
                      </Text>
                    </View>
                  </>
                ) : null}
                <View style={s.modalActions}>
                  {selectedComplaint.status === "pending" && (
                    <>
                      <TouchableOpacity
                        style={s.acceptActionBtn}
                        onPress={() => handleAccept(selectedComplaint.id)}
                        disabled={!!actionLoading}
                      >
                        {actionLoading === selectedComplaint.id ? (
                          <ActivityIndicator color={colors.textOnAccent} />
                        ) : (
                          <Text style={s.acceptActionBtnText}>
                            Accept Request
                          </Text>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={s.rejectActionBtn}
                        onPress={() => openRejectModal(selectedComplaint.id)}
                        disabled={!!actionLoading}
                      >
                        <Text style={s.rejectActionText}>Reject</Text>
                      </TouchableOpacity>
                    </>
                  )}
                  {selectedComplaint.status === "assigned" && (
                    <TouchableOpacity
                      style={s.inProgressActionBtn}
                      onPress={() =>
                        handleUpdateStatus(selectedComplaint.id, "in_progress")
                      }
                      disabled={!!actionLoading}
                    >
                      {actionLoading === selectedComplaint.id ? (
                        <ActivityIndicator color={colors.purple} />
                      ) : (
                        <Text style={s.inProgressText}>
                          Mark as In Progress
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                  {selectedComplaint.status === "in_progress" && (
                    <TouchableOpacity
                      style={s.acceptActionBtn}
                      onPress={() =>
                        handleUpdateStatus(selectedComplaint.id, "completed")
                      }
                      disabled={!!actionLoading}
                    >
                      {actionLoading === selectedComplaint.id ? (
                        <ActivityIndicator color={colors.textOnAccent} />
                      ) : (
                        <Text style={s.acceptActionBtnText}>
                          Mark as Completed
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                  {(selectedComplaint.status === "completed" ||
                    selectedComplaint.status === "rejected") && (
                    <View style={s.resolvedBanner}>
                      <Text style={s.resolvedBannerText}>
                        {selectedComplaint.status === "completed"
                          ? (selectedComplaint as any).flagResolvedBy ===
                            "admin"
                            ? "Resolved by Admin"
                            : "Task completed"
                          : "Task rejected"}
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </Modal>

        <Modal
          visible={rejectVisible}
          animationType="fade"
          transparent
          onRequestClose={() => setRejectVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={s.sheetOverlay}
          >
            <View style={[s.sheet, { paddingBottom: insets.bottom + 24 }]}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Reject Complaint</Text>
              <Text style={s.sheetSub}>
                Please provide a reason for rejection
              </Text>
              <TextInput
                style={s.sheetInput}
                placeholder="Enter reason here..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                value={rejectReason}
                onChangeText={setRejectReason}
                textAlignVertical="top"
              />
              <View style={s.sheetBtnRow}>
                <TouchableOpacity
                  style={s.sheetCancelBtn}
                  onPress={() => {
                    setRejectVisible(false);
                    setDetailVisible(true);
                  }}
                >
                  <Text style={s.sheetCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    s.sheetRejectBtn,
                    !!actionLoading && { opacity: 0.55 },
                  ]}
                  onPress={handleReject}
                  disabled={!!actionLoading}
                >
                  {actionLoading ? (
                    <ActivityIndicator color={colors.textOnAccent} />
                  ) : (
                    <Text style={s.sheetRejectText}>Confirm Reject</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

       

     
        {imageViewerUri && (
          <ImageViewer
            uri={imageViewerUri}
            visible={!!imageViewerUri}
            onClose={() => setImageViewerUri(null)}
          />
        )}

        {toast && (
          <Animated.View
            style={[
              s.toast,
              toast.type === "success" && s.toastSuccess,
              toast.type === "error" && s.toastError,
              toast.type === "info" && s.toastInfo,
              {
                transform: [
                  {
                    translateY: toastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-80, 0],
                    }),
                  },
                ],
                opacity: toastAnim,
              },
            ]}
            pointerEvents="none"
          >
            <Ionicons
              name={
                toast.type === "success"
                  ? "checkmark-circle"
                  : toast.type === "error"
                    ? "close-circle"
                    : "information-circle"
              }
              size={18}
              color={colors.textOnAccent}
            />
            <Text style={s.toastText}>{toast.message}</Text>
          </Animated.View>
        )}
      </View>
    </ScreenWrapper>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({

  tabScroll: { flex: 1 },
  tabContainer: { paddingHorizontal: 16 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 56,
    paddingBottom: 16,
  },
  topBarLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  topBarLogoCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.accentSoft,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  topBarLogoCircleDark: {
    backgroundColor: "transparent",
    borderWidth: 0,
  },
  topBarTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 10 },

  topBarAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: c.accent,
  },
  topBarAvatarEmpty: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarAvatarText: { color: c.textOnAccent, fontSize: 14, fontWeight: "800" },
  welcomeBanner: {
    backgroundColor: c.accentSoft,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  welcomeLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 1,
    marginBottom: 6,
  },
  welcomeName: {
    fontSize: 22,
    fontWeight: "800",
    color: c.text,
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  welcomeDateRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  welcomeDate: { fontSize: 13, color: c.textSecondary, fontWeight: "500" },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    width: "47%",
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 26,
    fontWeight: "800",
    color: c.text,
    marginBottom: 2,
  },
  statSub: { fontSize: 11, fontWeight: "600" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: c.accentSoft,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyText: { fontSize: 15, color: c.textMuted, fontWeight: "600" },
  taskCard: {
    backgroundColor: c.card,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  taskPhoto: { width: "100%", height: 180 },
  urgentBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  urgentBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: c.textOnAccent,
    letterSpacing: 0.5,
  },
  statusBadgeTop: {
    alignSelf: "flex-start",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  statusBadgeTopText: { fontSize: 11, fontWeight: "700" },
  taskBody: { padding: 14 },
  taskTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: c.text,
    marginBottom: 8,
    lineHeight: 22,
  },
  taskCatBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: c.accentSoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: "flex-start",
    marginBottom: 10,
  },
  taskCatText: {
    fontSize: 10,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 0.3,
  },
  taskLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 10,
  },
  taskLocationText: { fontSize: 13, color: c.textSecondary, flex: 1 },
  taskReporterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  taskReporterAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  taskReporterAvatarText: { fontSize: 11, fontWeight: "700", color: c.accent },
  taskReporterName: { fontSize: 12, color: c.textSecondary },
  taskRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 12,
    backgroundColor: c.warningSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  taskRatingText: {
    fontSize: 11,
    color: c.warning,
    fontWeight: "600",
    marginLeft: 4,
  },
  taskBtnRow: { flexDirection: "row", gap: 10 },
  acceptBtn: {
    flex: 1,
    backgroundColor: c.accent,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  acceptBtnText: { color: c.textOnAccent, fontSize: 13, fontWeight: "700" },
  progressBtn: {
    flex: 1,
    backgroundColor: c.purple,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  detailBtn: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
  },
  detailBtnText: { color: c.accent, fontSize: 13, fontWeight: "600" },
  statusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: "700" },


  bottomBar: {
    flexDirection: "row",
    backgroundColor: c.card,
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingTop: 10,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 8,
  },
  bottomTab: { flex: 1, alignItems: "center", gap: 3 },
  bottomLabel: { fontSize: 10, color: c.textMuted, fontWeight: "600" },
  bottomLabelActive: { color: c.accent, fontWeight: "700" },
  badgeDot: {
    position: "absolute",
    top: -3,
    right: -6,
    backgroundColor: c.danger,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeDotText: { color: c.textOnAccent, fontSize: 9, fontWeight: "800" },
  modalRoot: { flex: 1, backgroundColor: c.bg },
  modalTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 56,
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: c.card,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  modalBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: c.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTopTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  modalContent: { padding: 16, gap: 12, paddingBottom: 60 },
  modalPhoto: { width: "100%", height: 220, borderRadius: 14 },
  modalIssueTitle: { fontSize: 20, fontWeight: "800", color: c.text },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.8,
    marginTop: 4,
  },
  reporterCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  reporterAvatar: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  reporterAvatarText: { fontSize: 18, fontWeight: "800", color: c.accent },
  reporterName: { fontSize: 15, fontWeight: "700", color: c.text },
  reporterPhone: { fontSize: 13, color: c.textSecondary, marginTop: 2 },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: c.accentBorder,
  },
  locationCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  locationCardIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  locationCardMain: { fontSize: 14, fontWeight: "700", color: c.text },
  locationCardSub: { fontSize: 13, color: c.textMuted, marginTop: 2 },
  descCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  descText: { fontSize: 14, color: c.textSecondary, lineHeight: 22 },
  modalActions: { gap: 10, paddingTop: 4 },
  acceptActionBtn: {
    backgroundColor: c.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  acceptActionBtnText: { color: c.textOnAccent, fontSize: 14, fontWeight: "700" },
  inProgressActionBtn: {
    flex: 1,
    backgroundColor: c.purpleSoft,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  inProgressText: { color: c.purple, fontSize: 14, fontWeight: "700" },


  rejectActionBtn: {
    backgroundColor: c.dangerSoft,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.dangerBorder,
  },
  rejectActionText: { color: c.danger, fontSize: 14, fontWeight: "700" },
  resolvedBanner: {
    backgroundColor: c.accentSoft,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  resolvedBannerText: { color: c.accent, fontSize: 14, fontWeight: "700" },
  sheetOverlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.border,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: c.text,
    marginBottom: 4,
  },
  sheetSub: { fontSize: 13, color: c.textSecondary, marginBottom: 16 },
  sheetInput: {
    backgroundColor: c.inputBg,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: c.text,
    borderWidth: 1.5,
    borderColor: c.border,
    textAlignVertical: "top",
    minHeight: 100,
    marginBottom: 16,
  },
  sheetBtnRow: { flexDirection: "row", gap: 10 },
  sheetCancelBtn: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
  },
  sheetCancelText: { fontSize: 14, fontWeight: "600", color: c.textSecondary },
  sheetRejectBtn: {
    flex: 1,
    backgroundColor: c.danger,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  sheetRejectText: { fontSize: 14, fontWeight: "700", color: c.textOnAccent },
  toast: {
    position: "absolute",
    top: 60,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    zIndex: 9999,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 10,
  },
  toastSuccess: { backgroundColor: c.primary },
  toastError: { backgroundColor: c.danger },
  toastInfo: { backgroundColor: c.info },
  toastText: {
    fontSize: 14,
    fontWeight: "600",
    color: c.textOnAccent,
    flex: 1,
    lineHeight: 20,
  },
});
