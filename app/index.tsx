import { clearUserCache, loadUserCache } from "@/utils/cache";
import { clearAuthTokens, getAccessToken } from "@/utils/secureAuth";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { authAPI } from "../services/api";
import { useAppTheme } from "@/theme";
import { UniFiXLogo } from "@/components/ui/UniFiXLogo";

function UnifixSplash() {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.logoWrap,
          colors.isDark && {
            backgroundColor: colors.white,
            borderRadius: 28,
            padding: 16,
            borderWidth: 1,
            borderColor: colors.border,
          },
        ]}
      >
        <UniFiXLogo size={164} variant="splash" />
      </View>
      <View style={styles.footer}>
        <Text style={[styles.from, { color: colors.textMuted }]}>from</Text>
        <Text style={[styles.name, { color: colors.accent }]}>VCET</Text>
      </View>
    </View>
  );
}

export default function Index() {
  const navigatedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const replaceOnce = (path: string) => {
      if (!active || navigatedRef.current) return;
      navigatedRef.current = true;
      router.replace(path as any);
    };

    const resolve = async () => {
      try {
        const cachedUser = loadUserCache();

        const accessToken = await getAccessToken();

        if (!accessToken) {
          clearUserCache();
          replaceOnce("/(auth)/login");
          return;
        }

        if (cachedUser?.uid && cachedUser?.role && cachedUser?.profileCompleted !== false) {
          const { role, verificationStatus } = cachedUser;
          navigateByRole(role, verificationStatus, replaceOnce);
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
          if (!authFailed) {
            if (cachedUser?.uid && cachedUser?.role) {
              navigateByRole(cachedUser.role, cachedUser.verificationStatus, replaceOnce);
              return;
            }
            // Fallback when cachedUser expired (e.g. >7 days) during a temporary network outage:
            // decode role from stored JWT so the user isn't logged out offline.
            try {
              const parts = accessToken.split(".");
              if (parts.length === 3) {
                const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
                if (payload?.role && payload.role !== "staff") {
                  navigateByRole(payload.role, undefined, replaceOnce);
                  return;
                }
              }
            } catch {}
          }
          if (authFailed) {
            // Only destroy the session when the backend actually rejected it.
            await clearAuthTokens();
          }
          clearUserCache();
          replaceOnce("/(auth)/login");
          return;
        }

        if (!profile) {
          await clearAuthTokens();
          clearUserCache();
          replaceOnce("/(auth)/login");
          return;
        }

        if (!profile.role) {
          clearUserCache();
          replaceOnce("/(auth)/select-role");
          return;
        }

        if (!profile.profileCompleted) {
          clearUserCache();
          replaceOnce("/(auth)/complete-profile");
          return;
        }
        const { role, verificationStatus } = profile;

        if (role === "staff" && verificationStatus !== "approved") {
          clearUserCache();
          replaceOnce("/(auth)/complete-profile");
          return;
        }

        navigateByRole(role, verificationStatus, replaceOnce);
      } catch {
        replaceOnce("/(auth)/login");
      }
    };

    resolve();
    return () => {
      active = false;
    };
  }, []);

  return <UnifixSplash />;
}

function navigateByRole(
  role: string,
  verificationStatus?: string,
  replaceFn: (path: string) => void = (path) => router.replace(path as any)
) {
  if (role === "admin") {
    replaceFn("/(admin)/admin-dashboard");
  } else if (role === "staff" && verificationStatus === "approved") {
    replaceFn("/(staff)/staff-dashboard");
  } else if (role === "student" || role === "teacher") {
    replaceFn("/(student)/Home");
  } else {
    replaceFn("/(auth)/login");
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