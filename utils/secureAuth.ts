import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'unifix_access_token';
const REFRESH_TOKEN_KEY = 'unifix_refresh_token';
const ERP_SESSION_KEY = 'unifix_erp_session_id';
const ERP_CRED_OWNER_KEY = 'unifix_erp_cred_owner';
const ERP_CRED_ID_KEY = 'unifix_erp_cred_id';
const ERP_CRED_PW_KEY = 'unifix_erp_cred_pw';

let cachedAccessToken: string | null | undefined;
let cachedErpSessionId: string | null | undefined;

export interface SavedErpCredentials {
  ownerUid: string;
  loginId: string;
  password: string;
}

export async function getAccessToken(): Promise<string | null> {
  if (cachedAccessToken !== undefined) return cachedAccessToken;
  const val = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  cachedAccessToken = val;
  return val;
}

export async function getAccessTokenUid(): Promise<string | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload?.uid === 'string' ? payload.uid : null;
  } catch {
    return null;
  }
}

export async function setAccessToken(token: string): Promise<void> {
  cachedAccessToken = token;
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setRefreshToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function getErpSessionId(): Promise<string | null> {
  if (cachedErpSessionId !== undefined) return cachedErpSessionId;
  const val = await SecureStore.getItemAsync(ERP_SESSION_KEY);
  cachedErpSessionId = val;
  return val;
}

export async function setErpSessionId(sessionId: string): Promise<void> {
  cachedErpSessionId = sessionId;
  await SecureStore.setItemAsync(ERP_SESSION_KEY, sessionId);
}

export async function clearErpSessionId(): Promise<void> {
  cachedErpSessionId = null;
  await SecureStore.deleteItemAsync(ERP_SESSION_KEY);
}

/**
 * Stores opt-in VCET ERP credentials exclusively inside OS-protected encrypted
 * storage (Android Keystore / iOS Keychain), strictly scoped to the active
 * UniFiX user ID. Never persisted in SQLite, MMKV, AsyncStorage, or backend DB.
 */
export async function setSavedErpCredentials(
  ownerUid: string,
  loginId: string,
  password: string
): Promise<void> {
  if (!ownerUid || !loginId || !password) return;
  await Promise.all([
    SecureStore.setItemAsync(ERP_CRED_OWNER_KEY, ownerUid),
    SecureStore.setItemAsync(ERP_CRED_ID_KEY, loginId),
    SecureStore.setItemAsync(ERP_CRED_PW_KEY, password),
  ]);
}

export async function getSavedErpCredentials(
  expectedUid?: string | null
): Promise<SavedErpCredentials | null> {
  if (!expectedUid) return null;

  const [ownerUid, loginId, password] = await Promise.all([
    SecureStore.getItemAsync(ERP_CRED_OWNER_KEY),
    SecureStore.getItemAsync(ERP_CRED_ID_KEY),
    SecureStore.getItemAsync(ERP_CRED_PW_KEY),
  ]);

  if (!ownerUid || !loginId || !password) return null;

  // Enforce strict UniFiX account isolation on shared devices.
  if (ownerUid !== expectedUid) {
    await clearErpCredentials();
    return null;
  }

  return { ownerUid, loginId, password };
}

export async function hasSavedErpCredentials(expectedUid?: string | null): Promise<boolean> {
  const creds = await getSavedErpCredentials(expectedUid);
  return Boolean(creds);
}

export async function clearErpCredentials(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ERP_CRED_OWNER_KEY),
    SecureStore.deleteItemAsync(ERP_CRED_ID_KEY),
    SecureStore.deleteItemAsync(ERP_CRED_PW_KEY),
  ]);
}

export async function clearAllErpAuth(): Promise<void> {
  cachedErpSessionId = null;
  await Promise.all([clearErpSessionId(), clearErpCredentials()]);
}

export async function clearAuthTokens(): Promise<void> {
  cachedAccessToken = null;
  cachedErpSessionId = null;
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    clearAllErpAuth(),
  ]);
}

let refreshInFlight: Promise<string> | null = null;

export class RefreshAuthError extends Error {
  code: 'SESSION_EXPIRED' | 'REFRESH_FAILED';
  constructor(code: 'SESSION_EXPIRED' | 'REFRESH_FAILED') {
    super(code);
    this.name = 'RefreshAuthError';
    this.code = code;
  }
}

/**
 * Single-flight refresh shared by both `api.ts` and `getValidAccessToken()` so
 * concurrent callers never race on rotating refresh tokens and trigger reuse
 * revocation. Throws `RefreshAuthError('SESSION_EXPIRED')` only when the
 * backend explicitly rejects the refresh token (401/403) or no refresh token
 * exists; throws `RefreshAuthError('REFRESH_FAILED')` on transient outages.
 */
export async function refreshAccessTokenSingleFlight(): Promise<string> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async (): Promise<string> => {
    const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      throw new RefreshAuthError('SESSION_EXPIRED');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
    } catch {
      throw new RefreshAuthError('REFRESH_FAILED');
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new RefreshAuthError('SESSION_EXPIRED');
      }
      throw new RefreshAuthError('REFRESH_FAILED');
    }

    const data = await res.json().catch(() => null);
    const newToken = data?.data?.token ?? data?.token;
    const newRefresh = data?.data?.refreshToken ?? data?.refreshToken;
    if (!newToken) {
      throw new RefreshAuthError('SESSION_EXPIRED');
    }
    await setAccessToken(newToken);
    if (newRefresh) await setRefreshToken(newRefresh);
    return newToken;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function getValidAccessToken(): Promise<string | null> {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    const exp = payload.exp;
    const now = Math.floor(Date.now() / 1000);
    if (exp && exp - now > 60) return token;
  } catch {
    return token;
  }

  try {
    return await refreshAccessTokenSingleFlight();
  } catch (err: any) {
    if (err?.code === 'SESSION_EXPIRED') {
      return null;
    }
    // Preserve session on temporary network/server outages instead of forcing logout.
    return token;
  }
}
