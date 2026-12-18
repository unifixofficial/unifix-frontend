import { useLoadingStore } from "@/store/loadingStore";
import { Ionicons } from "@expo/vector-icons";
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
import { authAPI } from "../../services/api";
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
  const [approvingUid, setApprovingUid] = useState<string | null>(null);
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
const [resolveComplaintId, setResolveComplaintId] = useState<string | null>(null);
  const { toast, toastProps } = useToast();

  const showDashAlert = (config: typeof dashAlertConfig) => {
    setDashAlertConfig(config);
    setDashAlertVisible(true);
  };
const [loading, setLoading] = useState(true);
  const [dataReady, setDataReady] = useState(false);
const hasFetchedRef = useRef(false);
const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cacheCheckedRef = useRef(useLoadingStore.getState().isLoaded('admin_cache_checked'));
  const appStateRef = useRef(AppState.currentState);
  const mountedRef = useRef(true);

async function getAdminToken(): Promise<string> {
    const token = await getValidAccessToken();
    if (!token) throw new Error("Not authenticated");
    return token;
  }
  const inFlightAdminSyncRef = useRef(false);
  const adminSyncPendingRef = useRef(false);

  const fetchAdminData = useCallback(async (silent = false) => {
    if (inFlightAdminSyncRef.current) {
      if (!silent) adminSyncPendingRef.current = true;
      return;
    }
    inFlightAdminSyncRef.current = true;
    try {
      if (!silent && !hasFetchedRef.current) setLoading(true);
      const token = await getAdminToken();
      const base = process.env.EXPO_PUBLIC_BASE_URL;

      if (!silent) {
        const [staffRes, userRes] = await Promise.all([
          fetch(`${base}/admin/all-staff?_=${Date.now()}`, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(`${base}/admin/me?_=${Date.now()}`, { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        const staffData = await staffRes.json();
        const userData = await userRes.json();
        const pending = (staffData.staff ?? []).filter((s: any) => s.verificationStatus === "pending");
        setPendingStaff(pending);
        if (userData.admin) setAdminData(userData.admin);
      }

      await syncAdminComplaints();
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
    } catch (e: any) {
      // A dead/expired session must return the user to the login screen
      // instead of silently rendering an empty dashboard.
      if (isAuthError(e) && mountedRef.current) {
        router.replace("/(auth)/login" as any);
      }
    } finally {
      inFlightAdminSyncRef.current = false;
      if (adminSyncPendingRef.current) {
        adminSyncPendingRef.current = false;
        fetchAdminData(false);
      }
      if (mountedRef.current && !silent) {
        setLoading(false);
        setDataReady(true);
        cacheCheckedRef.current = true;
      }
    }
  }, []);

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
      setDataReady(true);
    });
  }, []);
  
useEffect(() => {
     if (activeTab === "complaints") {
    pollIntervalRef.current = setInterval(() => {
      fetchAdminData(true);
    }, 30000); // refresh every 30 seconds
  } else {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }

  const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (appStateRef.current.match(/inactive|background/) && next === "active") {
        fetchAdminData(true); // always silent -no loading state
      }
      appStateRef.current = next;
    });
   return () => {
      sub.remove();
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [fetchAdminData, activeTab]);

useEffect(() => {
    mountedRef.current = true;
    getValidAccessToken().then(async (token) => {
    if (token) {
        await fetchAdminData();
        await registerAdminPushToken();
      } else {
        setLoading(false);
        setDataReady(true);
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
  }, []);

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
  }, [fetchAdminData]);

  const handleStaffAction = useCallback(async (uid: string, action: "approve" | "reject") => {
    try {
      setApprovingUid(uid);
      const base = process.env.EXPO_PUBLIC_BASE_URL;
      const token = await getAdminToken();
      const endpoint = action === "approve" ? "/admin/approve-staff" : "/admin/reject-staff";
      const body: any = { uid };
      if (action === "reject") body.rejectionMessage = "Rejected by admin via mobile dashboard.";
      const res = await fetch(`${base}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.message);
showDashAlert({ variant: "success", title: "Success", message: `Staff ${action === "approve" ? "approved" : "rejected"} successfully.`, confirmText: "OK", onConfirm: () => setDashAlertVisible(false) });
      await fetchAdminData();
    } catch (e: any) {
      showDashAlert({ variant: "error", title: "Error", message: e.message || "Action failed", confirmText: "OK", onConfirm: () => setDashAlertVisible(false) });
    } finally {
      setApprovingUid(null);
    }
  }, [fetchAdminData]);

const handleIWillHandle = useCallback(async (complaintId: string) => {
    try {
      setActionLoading("iwillhandle_" + complaintId);
      const token = await getAdminToken();
      const base = process.env.EXPO_PUBLIC_BASE_URL;
      const res = await fetch(`${base}/admin/iwillhandle`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ complaintId }),
      });
      const result = await res.json();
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
  }, [fetchAdminData]);

  const handleMarkResolved = useCallback((complaintId: string) => {
    setResolveComplaintId(complaintId);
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
          const token = await getAdminToken();
          const base = process.env.EXPO_PUBLIC_BASE_URL;
          const res = await fetch(`${base}/admin/mark-flag-resolved`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ complaintId }),
          });
          const result = await res.json();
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
  }, [fetchAdminData]);
const flaggedCount = useMemo(() => flaggedComplaints.length, [flaggedComplaints]);
  const pendingStaffCount = useMemo(() => pendingStaff.length, [pendingStaff]);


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
              onNavigateToComplaints={() => setActiveTab("complaints")}
              onNavigateToHistory={() => setActiveTab("history")}
              refreshing={refreshing}
              onRefresh={handleRefresh}
              getAdminToken={getAdminToken}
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
                  <Ionicons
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