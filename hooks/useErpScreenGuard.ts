import { useCallback, useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { loadUserCache } from '@/utils/cache';
import { clearErpSessionId, getAccessToken } from '@/utils/secureAuth';

/**
 * Resolve where an unauthorized user attempting to access an ERP route should
 * be sent. Returns `null` when the user is a verified UniFiX student.
 */
export function resolveUnauthorizedErpRoute(role?: string | null): string | null {
  if (role === 'student') return null;
  if (role === 'admin') return '/(admin)/admin-dashboard';
  if (role === 'staff') return '/(staff)/staff-dashboard';
  if (role === 'teacher') return '/(student)/Home';
  return '/(auth)/login';
}

/**
 * Shared guard for ERP portal screens:
 * - Enforces UniFiX student role on mount (blocks admin, staff, teacher, and unauthenticated users)
 * - Handles Android hardware back button cleanly
 * - Provides isolated ERP session-expiry handler (never touches UniFiX session)
 */
export function useErpScreenGuard() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const enforceRole = async () => {
      const cached = loadUserCache();
      if (cached?.role) {
        const redirectTarget = resolveUnauthorizedErpRoute(cached.role);
        if (redirectTarget) {
          router.replace(redirectTarget as any);
        }
        return;
      }

      // If cache was absent/expired, require an active UniFiX token before staying.
      const token = await getAccessToken();
      if (!active) return;
      if (!token) {
        router.replace('/(auth)/login' as any);
      } else {
        // Re-check cache once in case hydration populated it; otherwise deny ERP by default
        const postTokenCache = loadUserCache();
        const target = resolveUnauthorizedErpRoute(postTokenCache?.role);
        if (target) {
          router.replace(target as any);
        }
      }
    };

    void enforceRole();
    return () => {
      active = false;
    };
  }, [router]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(student)/erp-dashboard' as any);
    }
    return true;
  }, [router]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => sub.remove();
  }, [handleBack]);

  const handleErpSessionExpired = useCallback(
    async (reason?: string) => {
      await clearErpSessionId();
      router.replace({
        pathname: '/(student)/erp-login',
        ...(reason ? { params: { reason } } : {}),
      } as any);
    },
    [router]
  );

  return {
    handleBack,
    handleErpSessionExpired,
  };
}
