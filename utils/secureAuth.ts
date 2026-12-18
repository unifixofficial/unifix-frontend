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

export async function getValidAccessToken(): Promise<string | null> {
  const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
  const token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]));
    const exp = payload.exp;
    const now = Math.floor(Date.now() / 1000);
    if (exp && exp - now > 60) return token;
  } catch {
    return token;
  }

  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const newToken = data?.token;
    const newRefresh = data?.refreshToken;
    if (!newToken) return null;
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, newToken);
    if (newRefresh) await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, newRefresh);
    return newToken;
  } catch {
    return null;
  }
}
