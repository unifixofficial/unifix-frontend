import { clearUserCache, loadUserCache } from "@/utils/cache";
import { clearAuthTokens, getAccessToken } from "@/utils/secureAuth";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { authAPI } from "../services/api";
import { useAppTheme } from "@/theme";
import { UniFiXLogo } from "@/components/ui/UniFiXLogo";

function UnifixSplash() {
  const { colors } = useAppTheme();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Animated.View
        style={[
          styles.logoWrap,
          colors.isDark && {
            backgroundColor: colors.white,
            borderRadius: 28,
            padding: 16,
            borderWidth: 1,
            borderColor: colors.border,
          },
          { opacity },
        ]}
      >
        <UniFiXLogo size={164} variant="splash" />
      </Animated.View>
      <View style={styles.footer}>
        <Animated.Text style={[styles.from, { color: colors.textMuted, opacity }]}>from</Animated.Text>
        <Animated.Text style={[styles.name, { color: colors.accent, opacity }]}>VCET</Animated.Text>
      </View>
    </View>
  );
}

export default function Index() {
  const [ready, setReady] = useState(false);
  const navigatedRef = useRef(false);

  useEffect(() => {
    const resolve = async () => {
      try {
        const cachedUser = loadUserCache();

        const accessToken = await getAccessToken();

        if (!accessToken) {
          clearUserCache();
          router.replace("/(auth)/login" as any);
          return;
        }

        if (cachedUser?.uid && cachedUser?.role && cachedUser?.profileCompleted !== false) {
          const { role, verificationStatus } = cachedUser;
          navigateByRole(role, verificationStatus);
          return;
        }

        let profile: any = null;
        try {
          const res = await authAPI.myProfile();
          profile = res?.data?.profile ?? res?.profile ?? null;
        } catch (err: any) {
          const authFailed =
            err?.message === "SESSION_EXPIRED" ||
            err?.message === "Not authenticated" ||
            err?.status === 401 ||
            err?.status === 403;
          if (cachedUser?.uid && cachedUser?.role && !authFailed) {
            // Temporary network failure with a cached session: restore the
            // role home (it fetches its own data) instead of forcing login.
            navigateByRole(cachedUser.role, cachedUser.verificationStatus);
            return;
          }
          if (authFailed) {
            // Only destroy the session when the backend actually rejected it.
            await clearAuthTokens();
          }
          clearUserCache();
          router.replace("/(auth)/login" as any);
          return;
        }

        if (!profile) {
          await clearAuthTokens();
          clearUserCache();
          router.replace("/(auth)/login" as any);
          return;
        }

   if (!profile.role) {
          clearUserCache();
          router.replace("/(auth)/select-role" as any);
          return;
        }

        if (!profile.profileCompleted) {
          clearUserCache();
          router.replace("/(auth)/complete-profile" as any);
          return;
        }
        const { role, verificationStatus } = profile;

        if (role === "staff" && verificationStatus !== "approved") {
          clearUserCache();
          router.replace("/(auth)/complete-profile" as any);
          return;
        }

        navigateByRole(role, verificationStatus);
      } catch {
        router.replace("/(auth)/login" as any);
      }
    };

    resolve();
  }, []);

  return <UnifixSplash />;
}

function navigateByRole(role: string, verificationStatus?: string) {
  if (role === "admin") {
    router.replace("/(admin)/admin-dashboard" as any);
  } else if (role === "staff" && verificationStatus === "approved") {
    router.replace("/(staff)/staff-dashboard" as any);
  } else if (role === "student" || role === "teacher") {
    router.replace("/(student)/Home" as any);
  } else {
    router.replace("/(auth)/login" as any);
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  logoWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    position: "absolute",
    bottom: 40,
    alignItems: "center",
    gap: 2,
  },
  from: {
    fontSize: 13,
    fontWeight: "400",
    letterSpacing: 0.5,
  },
  name: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 2,
  },
});