import { useLoadingStore } from "@/store/loadingStore";
import { AppIcon } from "@/components/AppIcon";
import { ThemeColors, useAppTheme } from "@/theme";
import { getValidAccessToken, getAccessToken } from '@/utils/secureAuth';
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmModal from "@/components/ConfirmModal";
import {
  AppState, AppStateStatus,
  Linking,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import Toast from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import { apiGet, apiPost, authAPI } from "../../services/api";
import { getAdminComplaintsFromDb, syncAdminComplaints } from "../../sync/syncManager";
import { isAuthError } from "../../utils/session";
import AdminComplaintsScreen from "./AdminComplaintsScreen";
import AdminHistoryScreen from "./AdminHistoryScreen";
import AdminHomeScreen from "./AdminHomeScreen";
import AdminProfileScreen from "./AdminProfileScreen";

type TabName = "home" | "complaints" | "history" | "profile";

const TABS: { key: TabName; label: string; icon: string; activeIcon: string }[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home" },
  { key: "complaints", label: "Complaints", icon: "chatbubble-outline", activeIcon: "chatbubble" },
  { key: "history", label: "History", icon: "time-outline", activeIcon: "time" },
  { key: "profile", label: "Profile", icon: "person-outline", activeIcon: "person" },
];

export default memo(function AdminDashboard() {
  const { colors, resolvedScheme } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
const [activeTab, setActiveTab] = useState<TabName>(
  () => (useLoadingStore.getState().getActiveTab("admin", "home") as TabName)
);

  const [flaggedComplaints, setFlaggedComplaints] = useState<any[]>([]);
  const [allComplaints, setAllComplaints] = useState<any[]>([]);
  const [pendingStaff, setPendingStaff] = useState<any[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
const [refreshing, setRefreshing] = useState(false);
  const [adminData, setAdminData] = useState<any>(null);
  const [dashAlertVisible, setDashAlertVisible] = useState(false);
  const [dashAlertConfig, setDashAlertConfig] = useState<{
    variant: "success" | "error" | "confirm";
    title: string;
    message: string;
    destructive?: boolean;
    confirmText?: string;
    onConfirm?: () => void;
  }>({ variant: "info" as any, title: "", message: "" });
  const { toast, toastProps } = useToast();

  const showDashAlert = useCallback((config: typeof dashAlertConfig) => {
    setDashAlertConfig(config);
    setDashAlertVisible(true);
  }, []);
const hasFetchedRef = useRef(false);
const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cacheCheckedRef = useRef(useLoadingStore.getState().isLoaded('admin_cache_checked'));
  const appStateRef = useRef(AppState.currentState);
  const mountedRef = useRef(true);
  const inFlightAdminSyncRef = useRef(false);
  const adminSyncPendingRef = useRef(false);

  const fetchAdminData = useCallback(async (silent = false) => {
    if (inFlightAdminSyncRef.current) {
      if (!silent) adminSyncPendingRef.current = true;
      return;
    }
    inFlightAdminSyncRef.current = true;
    try {
      let authErr: any = null;
      let loadError: string | null = null;

      if (!silent) {
        const [staffResult, profileResult] = await Promise.allSettled([
          apiGet(`/admin/all-staff?_=${Date.now()}`),
          authAPI.myProfile(),
        ]);

        if (staffResult.status === "fulfilled") {
          const staffData = staffResult.value;
          const pending = (staffData?.staff ?? []).filter(
            (s: any) => s.verificationStatus === "pending"
          );
          setPendingStaff(pending);
        } else {
          if (isAuthError(staffResult.reason)) authErr = staffResult.reason;
          else loadError = staffResult.reason?.message || "Failed to load staff data.";
        }

        if (profileResult.status === "fulfilled") {
          const userData = profileResult.value;
          const adminProfile = userData?.profile ?? userData?.admin ?? null;
          if (adminProfile) setAdminData(adminProfile);
        } else if (isAuthError(profileResult.reason)) {
          authErr = profileResult.reason;
        }
      }

      if (authErr) throw authErr;

      try {
        await syncAdminComplaints();
      } catch (syncErr: any) {
        if (isAuthError(syncErr)) throw syncErr;
        if (!silent && !loadError) {
          loadError = syncErr?.message || "Failed to sync complaints.";
        }
      }

      const all = await getAdminComplaintsFromDb();
      setAllComplaints(all as any);
      setFlaggedComplaints(
        all.filter((c: any) =>
          (c.flagged === true || c.flagged === 1) &&
          !c.flagResolved &&
          ["pending", "assigned", "in_progress"].includes(c.status)
        )
      );
      hasFetchedRef.current = true;

      if (loadError && mountedRef.current && !silent) {
        toast(loadError, "error");
      }
    } catch (e: any) {
      // A dead/expired session must return the user to the login screen
      // instead of silently rendering an empty dashboard.
      if (isAuthError(e) && mountedRef.current) {
        router.replace("/(auth)/login" as any);
      } else if (mountedRef.current && !silent) {
        toast(e?.message || "Failed to load admin dashboard data.", "error");
      }
    } finally {
      inFlightAdminSyncRef.current = false;
      if (adminSyncPendingRef.current) {
        adminSyncPendingRef.current = false;
        fetchAdminData(false);
      }
      if (mountedRef.current && !silent) {
        cacheCheckedRef.current = true;
      }
    }
  }, [router, toast]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { setMeta } = await import('../../db/metadataDb');
      await setMeta('admin_complaints_hash', '');
      await fetchAdminData(false);
    } finally {
      setRefreshing(false);
    }
  }, [fetchAdminData]);

useEffect(() => {
    getAdminComplaintsFromDb().then((local) => {
      if (local.length > 0) {
        setAllComplaints(local as any);
        setFlaggedComplaints(
        local.filter((c: any) =>
            (c.flagged === true || c.flagged === 1) &&
            !c.flagResolved &&
            ["pending", "assigned", "in_progress"].includes(c.status)
          )
        );
      }
      cacheCheckedRef.current = true;
      useLoadingStore.getState().markLoaded('admin_cache_checked');
    });
  }, []);
  
useEffect(() => {
  const startPolling = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (activeTab === "complaints") {
      pollIntervalRef.current = setInterval(() => {
        fetchAdminData(true);
      }, 30000); // refresh every 30 seconds
    }
  };

  const stopPolling = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  startPolling();

  const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
    if (appStateRef.current.match(/inactive|background/) && next === "active") {
      fetchAdminData(true); // always silent -no loading state
      startPolling();
    } else if (next.match(/inactive|background/)) {
      stopPolling();
    }
    appStateRef.current = next;
  });
  return () => {
    sub.remove();
    stopPolling();
  };
}, [fetchAdminData, activeTab]);

useEffect(() => {
    mountedRef.current = true;
    getValidAccessToken().then(async (token) => {
    if (token) {
        await fetchAdminData();
        await registerAdminPushToken();
      } else {
        // No usable session: the admin dashboard is a protected route.
        // Only redirect when the access token is truly absent — a temporary
        // refresh failure (e.g. network) keeps the user signed in; a dead
        // refresh token is handled by the API layer's session-expiry flow.
        const rawToken = await getAccessToken();
        if (!rawToken) {
          router.replace("/(auth)/login" as any);
        }
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchAdminData, router]);

async function registerAdminPushToken() {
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
  }
useEffect(() => {
    const handleNotificationData = (data: any) => {
      const { type } = data || {};
      if (type === "new_staff_signup") {
        setActiveTab("complaints");
      } else if (type === "new_idcard_request") {
        router.push("/(admin)/IdCardsScreen" as any);
      } else if (type === "new_deletion_request") {
        router.push("/(admin)/DeletionsScreen" as any);
      } else if (type === "new_security_issue") {
        router.push("/(admin)/SecurityScreen" as any);
      }
    };

    // Handle tap when app was killed (cold start)
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response?.notification?.request?.content?.data) {
        handleNotificationData(response.notification.request.content.data);
      }
    });

    // Handle tap when app is in background/foreground
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationData(response.notification.request.content.data as any);
    });

    // Handle incoming foreground notifications
    const recvSub = Notifications.addNotificationReceivedListener((notification) => {
      const data: any = notification.request?.content?.data;
      const type = data?.type;
      if (type === 'new_staff_signup' || type === 'staff_signup' || type === 'escalation' || type === 'complaint') {
        fetchAdminData(false);
      }
    });

    return () => {
      sub.remove();
      recvSub.remove();
    };
  }, [fetchAdminData, router]);

const handleIWillHandle = useCallback(async (complaintId: string) => {
    try {
      setActionLoading("iwillhandle_" + complaintId);
      const result = await apiPost("/admin/iwillhandle", { complaintId });
      if (!result.success) throw new Error(result.message);
   toast("You are now handling this complaint.", "success");
      const { setMeta } = await import('../../db/metadataDb');
      await setMeta('admin_complaints_hash', '');
      await fetchAdminData();
    } catch (e: any) {
showDashAlert({ variant: "error", title: "Error", message: e.message || "Action failed", confirmText: "OK", onConfirm: () => setDashAlertVisible(false) });
    } finally {
      setActionLoading(null);
    }
  }, [fetchAdminData, showDashAlert, toast]);

  const handleMarkResolved = useCallback((complaintId: string) => {
    showDashAlert({
      variant: "confirm",
      title: "Mark as Resolved",
      message: "This will mark the complaint as completed and notify the student. Continue?",
      confirmText: "Resolve",
      destructive: true,
      onConfirm: async () => {
        setDashAlertVisible(false);
        try {
          setActionLoading("resolve_" + complaintId);
          const result = await apiPost("/admin/mark-flag-resolved", { complaintId });
          if (!result.success) throw new Error(result.message);
        toast("Complaint marked as resolved. Student notified.", "success");
          const { setMeta } = await import('../../db/metadataDb');
          await setMeta('admin_complaints_hash', '');
          await fetchAdminData();
        } catch (e: any) {
       toast(e.message || "Action failed", "error");
        } finally {
          setActionLoading(null);
        }
      },
    });
  }, [fetchAdminData, showDashAlert, toast]);
const flaggedCount = useMemo(() => flaggedComplaints.length, [flaggedComplaints]);
  const pendingStaffCount = useMemo(() => pendingStaff.length, [pendingStaff]);
  const navigateToComplaints = useCallback(() => setActiveTab("complaints"), []);
  const navigateToHistory = useCallback(() => setActiveTab("history"), []);


return (
  <View style={styles.root}>
        <Toast {...toastProps} />
        <ConfirmModal
          visible={dashAlertVisible}
          variant={dashAlertConfig.variant}
          title={dashAlertConfig.title}
          message={dashAlertConfig.message}
          confirmText={dashAlertConfig.confirmText ?? "OK"}
          cancelText="Cancel"
          destructive={dashAlertConfig.destructive}
          onConfirm={dashAlertConfig.onConfirm ?? (() => setDashAlertVisible(false))}
          onCancel={dashAlertConfig.variant === "confirm" ? () => setDashAlertVisible(false) : undefined}
        />
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />

        <View style={styles.screenContainer}>
          <View style={{ flex: 1, display: activeTab === "home" ? "flex" : "none" }}>
        <AdminHomeScreen
              flaggedComplaints={flaggedComplaints}
              allComplaints={allComplaints}
              pendingStaff={pendingStaff}
              adminData={adminData}
              onNavigateToComplaints={navigateToComplaints}
              onNavigateToHistory={navigateToHistory}
              refreshing={refreshing}
              onRefresh={handleRefresh}
            />
          </View>
          <View style={{ flex: 1, display: activeTab === "complaints" ? "flex" : "none" }}>
        <AdminComplaintsScreen
              allComplaints={allComplaints}
              onIWillHandle={handleIWillHandle}
              onMarkResolved={handleMarkResolved}
              actionLoading={actionLoading}
              refreshing={refreshing}
              onRefresh={handleRefresh}
            />
          </View>
          <View style={{ flex: 1, display: activeTab === "history" ? "flex" : "none" }}>
            <AdminHistoryScreen
              allComplaints={allComplaints}
              flaggedComplaints={flaggedComplaints}
              onIWillHandle={handleIWillHandle}
              onMarkResolved={handleMarkResolved}
              actionLoading={actionLoading}
              refreshing={refreshing}
              onRefresh={handleRefresh}
            />
          </View>
          <View style={{ flex: 1, display: activeTab === "profile" ? "flex" : "none" }}>
            <AdminProfileScreen
              adminData={adminData}
              allComplaints={allComplaints}
            />
          </View>
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const showBadge = (tab.key === "complaints" && pendingStaffCount > 0) || (tab.key === "history" && flaggedCount > 0);
            const badgeCount = tab.key === "complaints" ? pendingStaffCount : flaggedCount;
            return (
<TouchableOpacity
                key={tab.key}
                style={styles.tabItem}
  onPress={() => {
  setActiveTab(tab.key);
  requestAnimationFrame(() => {
    useLoadingStore.getState().setActiveTab("admin", tab.key);
  });
}}
                activeOpacity={0.7}
              >
                <View style={[styles.tabIconWrap, isActive && styles.tabIconWrapActive]}>
                  <AppIcon
                    name={(isActive ? tab.activeIcon : tab.icon) as any}
                    size={20}
                    color={isActive ? colors.accent : colors.textMuted}
                  />
                  {showBadge && (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>{badgeCount > 9 ? "9+" : badgeCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
</View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  screenContainer: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: c.card,
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingBottom: 20,
    paddingTop: 8,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 10,
  },
  tabItem: { flex: 1, alignItems: "center", gap: 4 },
  tabIconWrap: { width: 44, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", position: "relative" },
  tabIconWrapActive: { backgroundColor: c.accentSoft },
  tabBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    backgroundColor: c.danger,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: c.card,
  },
  tabBadgeText: { fontSize: 9, fontWeight: "800", color: c.textOnAccent },
  tabLabel: { fontSize: 11, fontWeight: "600", color: c.textMuted },
  tabLabelActive: { color: c.accent, fontWeight: "700" },
});