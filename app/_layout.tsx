import { clearUserSession } from '@/utils/session';
import { loadUserCache } from '@/utils/cache';
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import {
  getMessaging,
  getToken,
  onTokenRefresh,
  onMessage,
  setBackgroundMessageHandler,
} from "@react-native-firebase/messaging";
import { Stack, useRouter } from "expo-router";
import * as Updates from "expo-updates";
import { useEffect, useRef, useState } from "react";

import NetInfo from "@react-native-community/netinfo";
import NetworkBanner from "@/components/NetworkBanner";
import { useNetworkStore } from "@/store/networkStore";
import ConfirmModal from "@/components/ConfirmModal";
import { AppThemeProvider, useAppTheme } from "@/theme";
import {
  Animated,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getDb } from "../db/database";

import Toast from "react-native-toast-message";

import { authAPI } from "../services/api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

if (Platform.OS === "android") {
  Notifications.setNotificationChannelAsync("default", {
    name: "default",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#16a34a",
    sound: "default",
  });
}

const EXIT_ROUTES = [
  "/(student)/Home",
  "/(staff)/staff-dashboard",
  "/(admin)/admin-dashboard",
];
async function savePushTokenToServer(token: string) {
  try {
    const { getAccessToken } = await import('@/utils/secureAuth');
    const accessToken = await getAccessToken();
    if (!accessToken) return;
    await authAPI.savePushToken(token);
  } catch {}
}
export default function RootLayout() {
  return (
    <AppThemeProvider>
      <RootLayoutInner />
    </AppThemeProvider>
  );
}

function RootLayoutInner() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const currentRouteRef = useRef<string | null>(null);
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);
const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateDownloaded, setUpdateDownloaded] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [exitModalVisible, setExitModalVisible] = useState(false);
  const { setOffline, setRestored, setOnline } = useNetworkStore();
  const wasOffline = useRef(false);
  const netInfoInitialized = useRef(false);

  useEffect(() => {
    const initNetwork = async () => {
      const state = await NetInfo.fetch();
      const online = !!(state.isConnected && state.isInternetReachable);
      if (!online) {
        wasOffline.current = true;
        setOffline();
      } else {
        setOnline();
      }
      netInfoInitialized.current = true;
    };

    initNetwork();

    const unsubscribe = NetInfo.addEventListener((state) => {
      if (!netInfoInitialized.current) return;
      const online = !!(state.isConnected && state.isInternetReachable);
      if (!online) {
        wasOffline.current = true;
        setOffline();
      } else {
        if (wasOffline.current) {
          wasOffline.current = false;
          setRestored();
        } else {
          setOnline();
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (__DEV__) return;
    const checkForUpdates = async () => {
      try {
        const update = await Updates.checkForUpdateAsync();
     if (update.isAvailable) {
          const result = await Updates.fetchUpdateAsync();
          if (result.isNew) {
            setUpdateDownloaded(true);
          }
        }
      } catch {}
    };
    checkForUpdates();
  }, []);

  const handleApplyUpdate = async () => {
    setUpdatingApp(true);
    try {
      await Updates.reloadAsync();
    } catch {
      setUpdatingApp(false);
    }
  };

  useEffect(() => {
    if (Platform.OS !== "android") return;

const onBackPress = () => {
      const route = currentRouteRef.current;
      if (route && EXIT_ROUTES.includes(route)) {
        setExitModalVisible(true);
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const m = getMessaging();

    getDb().catch(() => {});

    const foregroundUnsub = onMessage(m, async (remoteMessage) => {
      const title = remoteMessage.notification?.title ?? remoteMessage.data?.title as string;
      const body = remoteMessage.notification?.body ?? remoteMessage.data?.body as string;
      if (!title && !body) return;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: title ?? "",
          body: body ?? "",
          data: remoteMessage.data ?? {},
          sound: "default",
        },
        trigger: null,
      });
    });

    const tokenRefreshUnsub = onTokenRefresh(m, async (newToken: string) => {
      await savePushTokenToServer(newToken);
    });

    setBackgroundMessageHandler(m, async () => {});

    notificationListener.current =
      Notifications.addNotificationReceivedListener(() => {});

    responseListener.current =
      Notifications.addNotificationResponseReceivedListener(async (response) => {
        const data = response.notification.request.content.data as any;
        if (!data) return;

        try {
          const cached = loadUserCache();
          if (!cached) return;

          const { role, verificationStatus } = cached;

          if (role === "staff" && verificationStatus === "approved") {
            if (data.complaintId) {
              router.replace({
                pathname: "/staff-dashboard",
                params: { openComplaintId: data.complaintId },
              } as any);
            } else if (data.type === "new_lost_found") {
              router.replace({
                pathname: "/staff-dashboard",
                params: { openTab: "lostfound", openLFTab: "feed" },
              } as any);
            } else if (data.type === "item_handed_over") {
              router.replace({
                pathname: "/staff-dashboard",
                params: { openTab: "lostfound", openLFTab: "claims" },
              } as any);
            } else {
              router.replace("/staff-dashboard" as any);
            }
          } else if (role === "admin") {
            if (data.type === "new_staff_signup") {
              setTimeout(
                () => router.push("/(admin)/MaintenanceScreen" as any),
                100
              );
            } else if (data.type === "new_security_issue") {
              router.push("/(admin)/SecurityScreen" as any);
            } else if (data.type === "new_deletion_request") {
              router.push("/(admin)/DeletionsScreen" as any);
            } else if (data.type === "new_idcard_request") {
              router.push("/(admin)/IdCardsScreen" as any);
            } else if (
              data.type === "complaint_escalated" ||
              data.complaintId
            ) {
              router.push({
                pathname: "/admin-dashboard",
                params: { openTab: "complaints" },
              } as any);
            } else {
              router.push("/admin-dashboard" as any);
            }
          } else {
            if (
              data.type === "complaint_completed" ||
              data.type === "complaint_accepted" ||
              data.type === "complaint_in_progress" ||
              data.type === "complaint_rejected" ||
              data.type === "complaint_escalated" ||
              data.complaintId
            ) {
              router.push({
                pathname: "/(student)/Home",
                params: {
                  openTab: "complaints",
                  openComplaintId: data.complaintId || null,
                },
              } as any);
            } else if (
              data.type === "new_lost_found" ||
              data.type === "item_handed_over" ||
              data.type === "new_lost_report" ||
              data.type === "lost_report_found"
            ) {
              const lfTab =
                data.type === "new_lost_found"
                  ? "feed"
                  : data.type === "item_handed_over"
                  ? "claims"
                  : data.type === "new_lost_report"
                  ? "lostreports"
                  : "lost-history";
              router.push({
                pathname: "/(student)/Home",
                params: { openTab: "lostfound", openLFTab: lfTab },
              } as any);
            } else {
              router.push("/(student)/Home" as any);
            }
          }
        } catch {
          router.push("/(student)/Home" as any);
        }
      });

    return () => {
      foregroundUnsub();
      tokenRefreshUnsub();
      if (notificationListener.current)
        notificationListener.current.remove();
      if (responseListener.current) responseListener.current.remove();
    };
  }, []);

  useEffect(() => {
    const originalHandler = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
      if (error?.message === "SESSION_EXPIRED") {
        // Centralized session teardown: tokens, caches, sync cursors,
        // throttle maps and local DB are all cleared so the expired session
        // can never be restored and no stale user data leaks into the next
        // login.
        clearUserSession().then(() => {
        router.replace("/(auth)/login" as any);
        });
        return;
      }
      originalHandler(error, isFatal);
    });
    return () => {
      ErrorUtils.setGlobalHandler(originalHandler);
    };
  }, []);

  return (
    <>
      <NetworkBanner />
      <ConfirmModal
        visible={exitModalVisible}
        variant="confirm"
        title="Exit App"
        message="Are you sure you want to exit?"
        confirmText="Exit"
        cancelText="Cancel"
        destructive
        onCancel={() => setExitModalVisible(false)}
        onConfirm={() => { setExitModalVisible(false); BackHandler.exitApp(); }}
      />
      <Modal
        visible={updateDownloaded}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={[updateStyles.overlay, { backgroundColor: colors.backdrop }]}>
          <View style={[updateStyles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[updateStyles.iconWrap, { backgroundColor: colors.accentSoft }]}>
              <Text style={updateStyles.iconText}>🎉</Text>
            </View>
            <Text style={[updateStyles.title, { color: colors.text }]}>Update Available</Text>
            <Text style={[updateStyles.desc, { color: colors.textSecondary }]}>
              A new version of UniFiX is ready. Restart now to get the latest
              features and improvements.
            </Text>
            <Pressable
              style={[updateStyles.btn, { backgroundColor: colors.primary }, updatingApp && updateStyles.btnDisabled]}
              onPress={handleApplyUpdate}
              disabled={updatingApp}
            >
              <Text style={updateStyles.btnText}>
                {updatingApp ? "Restarting..." : "Restart Now"}
              </Text>
            </Pressable>
            <Pressable
              style={updateStyles.laterBtn}
              onPress={() => setUpdateDownloaded(false)}
              disabled={updatingApp}
            >
              <Text style={[updateStyles.laterText, { color: colors.textTertiary }]}>Later</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(student)" options={{ headerShown: false }} />
        <Stack.Screen name="(staff)" options={{ headerShown: false }} />
        <Stack.Screen name="(admin)" options={{ headerShown: false }} />
        <Stack.Screen name="settings/appearance" options={{ headerShown: false }} />
        <Stack.Screen
          name="legal/terms-and-conditions"
          options={{ headerShown: false }}
        />
      </Stack>
      <Toast />
    </>
  );
}

const updateStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    width: "100%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#f0fdf4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  iconText: { fontSize: 28 },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  desc: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  btn: {
    backgroundColor: "#16a34a",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    width: "100%",
    alignItems: "center",
    marginBottom: 10,
  },
  btnDisabled: { opacity: 0.55 },
  btnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  laterBtn: {
    paddingVertical: 10,
    alignItems: "center",
    width: "100%",
  },
  laterText: { color: "#94a3b8", fontSize: 14, fontWeight: "500" },
});
