import { clearAuthTokens } from './secureAuth';
import { clearUserCache } from './cache';
import { mmkvClearByPrefix, mmkvDelete } from './mmkv';
import { useLoadingStore } from '@/store/loadingStore';
import { resetScreenSkeletons } from '@/wrappers/ScreenWrapper';

/**
 * Centralized authentication session lifecycle.
 *
 * Every user/session-specific persisted key lives here so that login, logout
 * and session-expiry all clear exactly the same state. Shared application
 * configuration (e.g. master data cache) is intentionally NOT cleared.
 */
const SESSION_MMKV_KEYS = [
  'unifix_cached_user',
  // Legacy singular tab keys (still present on old installs)
  'unifix_active_tab',
  'unifix_staff_active_tab',
  'unifix_admin_active_tab',
  // Actual key written by loadingStore
  'unifix_active_tabs',
  'unifix_push_token',
  // Lost & Found sync cursors / hashes
  'lf_feed_hash',
  'lf_claims_hash',
  'lr_feed_hash',
  'lf_feed_synced_at',
  'lf_claims_synced_at',
  'lr_feed_synced_at',
  'lf_myposts_synced_at',
  // Legacy keys previously written by staff screens
  'lostfound_feed_hash',
  'lostfound_claims_hash',
  // Complaints sync cursors / hashes
  'student_complaints_hash',
  'student_complaints_synced_at',
  'staff_complaints_hash',
  'staff_complaints_synced_at',
  'admin_complaints_hash',
  'admin_complaints_synced_at',
];

let clearInFlight: Promise<void> | null = null;

/**
 * Tear down every trace of the current (or expired) session so that the next
 * authenticated user always starts from a clean slate:
 *
 * 1. Prevents further authenticated requests from using the old credentials.
 * 2. Clears the tokens, user cache and all sync metadata.
 * 3. Resets in-memory state (zustand store, sync throttle maps, skeletons).
 * 4. Optionally wipes the local SQLite mirror so stale rows cannot leak.
 */
export function clearUserSession(options: { resetDatabase?: boolean } = {}): Promise<void> {
  if (clearInFlight) return clearInFlight;

  const { resetDatabase = true } = options;

  clearInFlight = (async () => {
    try {
      await clearAuthTokens();
    } catch {}
    try {
      clearUserCache();
    } catch {}

    for (const key of SESSION_MMKV_KEYS) {
      try {
        mmkvDelete(key);
      } catch {}
    }

    // Per-uid profile caches (e.g. `user_<uid>` written by the staff dashboard)
    try {
      mmkvClearByPrefix('user_');
      mmkvClearByPrefix('erp_');
    } catch {}

    // Persisted + in-memory loading/data/tab state
    try {
      useLoadingStore.getState().clearPersistedState();
    } catch {}

    // Module-level skeleton bookkeeping (ScreenWrapper)
    try {
      resetScreenSkeletons();
    } catch {}

    // Module-level sync throttle maps (syncManager) — dynamic import to avoid
    // a module cycle (syncManager -> services/api -> this module).
    try {
      const { resetSyncState } = await import('../sync/syncManager');
      resetSyncState();
    } catch {}

    if (resetDatabase) {
      try {
        const { resetDb } = await import('../db/database');
        await resetDb();
      } catch {}
    }
  })().finally(() => {
    clearInFlight = null;
  });

  return clearInFlight;
}

/**
 * Full logout: best-effort server-side revocation first (while the credentials
 * are still valid), then a guaranteed local session cleanup. Never throws.
 */
export async function logoutSession(): Promise<void> {
  try {
    let fcmToken: string | null = null;
    try {
      const { getMessaging, getToken } = await import('@react-native-firebase/messaging');
      fcmToken = await Promise.race([
        getToken(getMessaging()),
        new Promise<null>((res) => setTimeout(() => res(null), 3000)),
      ]).catch(() => null);
    } catch {}

    const { authAPI } = await import('../services/api');
    await Promise.race([
      authAPI.logoutAllDevices(fcmToken),
      new Promise<void>((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
    ]);
  } catch {}

  await clearUserSession();
}

/** True when an error means the session is gone (as opposed to a network failure). */
export function isAuthError(error: any): boolean {
  return (
    error?.message === 'SESSION_EXPIRED' ||
    error?.message === 'Not authenticated' ||
    error?.status === 401 ||
    error?.status === 403
  );
}
