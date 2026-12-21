import { loadUserCache } from '@/utils/cache';
import { clearErpLocalState } from '@/utils/erpCache';
import {
  clearAllErpAuth,
  getAccessToken,
  getAccessTokenUid,
  getErpSessionId,
  getSavedErpCredentials,
  refreshAccessTokenSingleFlight,
  setErpSessionId,
} from '@/utils/secureAuth';
import { clearUserSession } from '@/utils/session';

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const REQUEST_TIMEOUT_MS = 15000;
const DEFAULT_GET_RETRIES = 2;

export interface RequestOptions {
  skipErpAutoReauth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
  retries?: number;
}

const createAbortError = () => {
  const err: any = new Error('Request cancelled');
  err.name = 'AbortError';
  return err;
};

const isRetryableError = (err: any, signal?: AbortSignal): boolean => {
  if (signal?.aborted || err?.name === 'AbortError') return false;
  const msg = err?.message;
  if (
    msg === 'SESSION_EXPIRED' ||
    msg === 'Not authenticated' ||
    msg === 'REFRESH_FAILED'
  ) {
    return false;
  }
  const status = err?.status;
  if (typeof status === 'number') {
    return status === 502 || status === 503 || status === 504;
  }
  // Network or timeout failure without HTTP status
  return true;
};

const sleepWithSignal = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const fetchWithTimeout = async (
  url: string,
  options: any,
  timeoutMs = REQUEST_TIMEOUT_MS,
  callerSignal?: AbortSignal
): Promise<any> => {
  if (callerSignal?.aborted) {
    throw createAbortError();
  }
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort();
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } catch (err: any) {
    if (callerSignal?.aborted) throw createAbortError();
    if (err?.name === 'AbortError') throw new Error('Request timed out. Please check your connection.');
    throw err;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
};

const getToken = async (): Promise<string> => {
  if (refreshPromise) {
    try {
      await refreshPromise;
    } catch {
      // Fall through to check stored access token
    }
  }
  const token = await getAccessToken();
  if (!token) throw new Error('Not authenticated');
  return token;
};

/**
 * Called when the backend (or token refresh) rejects the session. Clears
 * every trace of the dead session and returns the user to the login screen
 * so protected screens from the expired session can no longer be reached.
 */
let endingSession = false;
const endExpiredSession = async (): Promise<void> => {
  if (endingSession) return;
  endingSession = true;
  try {
    await clearUserSession();
    try {
      const { router } = await import('expo-router');
      router.replace('/(auth)/login' as any);
    } catch { }
  } finally {
    endingSession = false;
  }
};

let refreshPromise: Promise<string> | null = null;
let erpReauthPromise: Promise<string> | null = null;

function isTransientErpError(err: any): boolean {
  const code = err?.code;
  const status = err?.status;
  if (
    code === 'ERP_UPSTREAM_TIMEOUT' ||
    code === 'ERP_UPSTREAM_UNAVAILABLE' ||
    code === 'ERP_RATE_LIMITED' ||
    code === 'ERP_INTEGRATION_DISABLED'
  ) {
    return true;
  }
  if (status === 429 || (typeof status === 'number' && status >= 500)) {
    return true;
  }
  // Network/timeout errors thrown by fetchWithTimeout have no HTTP status.
  if (!status) return true;
  return false;
}

const silentReauthErp = async (staleSessionId?: string | null): Promise<string> => {
  if (erpReauthPromise) return erpReauthPromise;

  const currentSessionId = await getErpSessionId();
  // Another concurrent request already replaced the stale/missing session ID just moments ago.
  if (currentSessionId && (!staleSessionId || currentSessionId !== staleSessionId)) {
    return currentSessionId;
  }

  erpReauthPromise = (async (): Promise<string> => {
    try {
      const latestSessionId = await getErpSessionId();
      if (latestSessionId && (!staleSessionId || latestSessionId !== staleSessionId)) {
        return latestSessionId;
      }

      const uid = loadUserCache()?.uid ?? (await getAccessTokenUid());
      const creds = await getSavedErpCredentials(uid);
      if (!creds) {
        const noCredsErr: any = new Error(
          'Your VCET ERP session expired. Please sign in to ERP again.'
        );
        noCredsErr.code = 'ERP_SESSION_EXPIRED';
        noCredsErr.status = 401;
        noCredsErr.authScope = 'erp';
        throw noCredsErr;
      }

      try {
        const data = await request(
          'POST',
          '/erp/auth/login',
          { loginId: creds.loginId, password: creds.password },
          true,
          {},
          { skipErpAutoReauth: true }
        );

        const newSessionId = data?.erpSessionId ?? data?.data?.erpSessionId;
        if (!newSessionId) {
          const invalidRes: any = new Error('Unable to renew VCET ERP session.');
          invalidRes.code = 'ERP_UPSTREAM_INVALID_RESPONSE';
          invalidRes.status = 502;
          invalidRes.authScope = 'erp';
          throw invalidRes;
        }

        await setErpSessionId(newSessionId);
        return newSessionId;
      } catch (err: any) {
        if (
          err?.code === 'ERP_INVALID_CREDENTIALS' ||
          err?.code === 'ERP_STUDENT_ACCOUNT_REQUIRED'
        ) {
          // Credentials are no longer valid upstream (e.g. password changed).
          // Clear saved credentials immediately and request fresh login.
          await clearAllErpAuth();
          clearErpLocalState();
          const changedErr: any = new Error(
            'Your VCET ERP password appears to have changed. Please sign in again with your updated credentials.'
          );
          changedErr.code = 'ERP_CREDENTIALS_CHANGED';
          changedErr.status = 401;
          changedErr.authScope = 'erp';
          throw changedErr;
        }

        if (isTransientErpError(err)) {
          // Preserve saved credentials and session ID during network outages.
          throw err;
        }

        throw err;
      }
    } finally {
      erpReauthPromise = null;
    }
  })();

  return erpReauthPromise;
};

const refreshAccessToken = async (): Promise<string> => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async (): Promise<string> => {
    try {
      return await refreshAccessTokenSingleFlight();
    } catch (err: any) {
      if (err?.code === 'SESSION_EXPIRED') {
        await endExpiredSession();
        throw new Error('SESSION_EXPIRED');
      }
      throw new Error('REFRESH_FAILED');
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};
const inFlightGets = new Map<string, Promise<any>>();

const executeSingleRequest = async (
  method: string,
  endpoint: string,
  body?: object,
  requiresAuth = true,
  extraHeaders: Record<string, string> = {},
  options: RequestOptions = {}
): Promise<any> => {
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (requiresAuth) {
    const token = await getToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(
    `${BASE_URL}${endpoint}`,
    {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    },
    timeoutMs,
    options.signal
  );

  const authScope = res.headers.get('x-auth-scope');

  // Never refresh or destroy the UniFiX session when an ERP-scoped 401 occurs.
  if (res.status === 401 && requiresAuth && authScope !== 'erp') {
    const freshToken = await refreshAccessToken();
    headers['Authorization'] = `Bearer ${freshToken}`;
    const retry = await fetchWithTimeout(
      `${BASE_URL}${endpoint}`,
      {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      },
      timeoutMs,
      options.signal
    );

    const retryScope = retry.headers.get('x-auth-scope');
    if (retry.status === 401 && retryScope !== 'erp') {
      await endExpiredSession();
      throw new Error('SESSION_EXPIRED');
    }

    const retryType = retry.headers.get('content-type');
    const retryData = retryType?.includes('application/json')
      ? await retry.json()
      : { message: await retry.text() };

    if (!retry.ok) {
      if (
        retry.status === 401 &&
        (retryData?.authScope === 'erp' || retryScope === 'erp') &&
        !options.skipErpAutoReauth &&
        !endpoint.startsWith('/erp/auth/') &&
        (retryData?.code === 'ERP_SESSION_EXPIRED' || retryData?.code === 'ERP_SESSION_REQUIRED')
      ) {
        const freshErpSession = await silentReauthErp(extraHeaders['x-erp-session'] ?? null);
        return executeSingleRequest(
          method,
          endpoint,
          body,
          requiresAuth,
          { ...extraHeaders, 'x-erp-session': freshErpSession },
          { ...options, skipErpAutoReauth: true }
        );
      }
      const retryErr: any = new Error(retryData?.error || retryData?.message || 'Request failed');
      retryErr.code = retryData?.code ?? null;
      retryErr.status = retry.status;
      retryErr.authScope = retryData?.authScope ?? retryScope ?? null;
      throw retryErr;
    }
    return retryData;
  }

  const contentType = res.headers.get('content-type');
  const data = contentType?.includes('application/json')
    ? await res.json()
    : { message: await res.text() };

  // Silent ERP re-authentication when JUNO expires the upstream session and
  // the student explicitly opted into persistent ERP sign-in.
  if (
    res.status === 401 &&
    (authScope === 'erp' || data?.authScope === 'erp') &&
    !options.skipErpAutoReauth &&
    !endpoint.startsWith('/erp/auth/') &&
    (data?.code === 'ERP_SESSION_EXPIRED' || data?.code === 'ERP_SESSION_REQUIRED')
  ) {
    const freshErpSession = await silentReauthErp(extraHeaders['x-erp-session'] ?? null);
    return executeSingleRequest(
      method,
      endpoint,
      body,
      requiresAuth,
      { ...extraHeaders, 'x-erp-session': freshErpSession },
      { ...options, skipErpAutoReauth: true }
    );
  }

  if (!res.ok) {
    const err: any = new Error(data?.error || data?.message || 'Request failed');
    err.code = data?.code ?? null;
    err.status = res.status;
    err.authScope = data?.authScope ?? authScope ?? null;
    throw err;
  }
  return data;
};

const request = async (
  method: string,
  endpoint: string,
  body?: object,
  requiresAuth = true,
  extraHeaders: Record<string, string> = {},
  options: RequestOptions = {}
): Promise<any> => {
  const canDedupe =
    method === 'GET' && !options.signal && !options.skipErpAutoReauth;
  const dedupeKey = canDedupe
    ? `${requiresAuth ? '1' : '0'}:${endpoint}:${extraHeaders['x-erp-session'] ?? ''}`
    : '';

  if (canDedupe) {
    const existing = inFlightGets.get(dedupeKey);
    if (existing) return existing;
  }

  const maxRetries = options.retries ?? (method === 'GET' ? DEFAULT_GET_RETRIES : 0);

  const run = async () => {
    let attempt = 0;
    while (true) {
      try {
        return await executeSingleRequest(
          method,
          endpoint,
          body,
          requiresAuth,
          extraHeaders,
          options
        );
      } catch (err: any) {
        if (attempt >= maxRetries || !isRetryableError(err, options.signal)) {
          throw err;
        }
        const delayMs =
          300 * Math.pow(2, attempt) + Math.floor(Math.random() * 100);
        attempt += 1;
        await sleepWithSignal(delayMs, options.signal);
      }
    }
  };

  if (!canDedupe) {
    return run();
  }

  const promise = run().finally(() => {
    inFlightGets.delete(dedupeKey);
  });
  inFlightGets.set(dedupeKey, promise);
  return promise;
};

const get = (endpoint: string, options?: RequestOptions) =>
  request('GET', endpoint, undefined, true, {}, options);
const post = (
  endpoint: string,
  body: object,
  requiresAuth = true,
  options?: RequestOptions
) => request('POST', endpoint, body, requiresAuth, {}, options);

/**
 * Generic authenticated JSON helpers for screens that still call endpoints not
 * wrapped in an API object. They get the same guarantees as the rest of the
 * app: GET single-flight dedupe, bounded retries with backoff, 15s timeout,
 * single-flight token refresh and dead-session handling.
 */
export const apiGet = (endpoint: string, options?: RequestOptions) =>
  get(endpoint, options);
export const apiPost = (
  endpoint: string,
  body: object,
  requiresAuth = true,
  options?: RequestOptions
) => post(endpoint, body, requiresAuth, options);

export const authAPI = {
  googleSignIn: (idToken: string) =>
    post('/auth/firebase', { idToken }, false),

  selectRole: (role: string) =>
    post('/auth/select-role', { role }),

  signup: (fullName: string, email: string, password: string, role: string) =>
    post('/auth/signup', { fullName, email, password, role }, false),

  verifyOtp: (email: string, otp: string, fullName: string, password: string, role: string) =>
    post('/auth/verify-otp', { email, otp, fullName, password, role }, false),

  resendOtp: (email: string, fullName: string, type: string) =>
    post('/auth/resend-otp', { email, fullName, type }, false),

  login: (email: string, password: string) =>
    post('/auth/login', { email, password }, false),

  forgotPassword: (email: string) =>
    post('/auth/forgot-password', { email }, false),

  validateResetOtp: (email: string, otp: string) =>
    post('/auth/validate-reset-otp', { email, otp }, false),

  verifyResetOtp: (email: string, otp: string, newPassword: string) =>
    post('/auth/verify-reset-otp', { email, otp, newPassword }, false),

  refreshToken: (refreshToken: string) =>
    post('/auth/refresh', { refreshToken }, false),

  changePassword: (currentPassword: string, newPassword: string) =>
    post('/auth/change-password', { currentPassword, newPassword }),

  updateProfile: (fullName: string, phone?: string) =>
    post('/auth/update-profile', { fullName, phone }),

  logoutAllDevices: (fcmToken?: string | null) =>
    post('/auth/logout-all-devices', fcmToken ? { fcmToken } : {}),

  deleteAccount: () => post('/auth/delete-account', {}),

  reportSecurityIssue: (issueType: string, description: string) =>
    post('/auth/report-security-issue', { issueType, description }),

  requestIdCardUpdate: (newIdCardUrl: string, newIdCardName?: string) =>
    post('/auth/request-idcard-update', { newIdCardUrl, newIdCardName }),

  myProfile: () => get('/auth/my-profile'),

  savePushToken: (fcmToken: string) =>
    post('/auth/save-push-token', { fcmToken }),

  removePushToken: (fcmToken: string) =>
    post('/auth/remove-push-token', { fcmToken }),

  reportRagging: (payload: {
    incidentDate: string;
    incidentTime: string;
    location: string;
    description: string;
    bullyDescription: string;
    isAnonymous: boolean;
  }) => post('/auth/report-ragging', payload),
};

export const complaintsAPI = {
  submit: (payload: {
    category: string;
    subIssue: string | null;
    customIssue: string | null;
    description: string;
    building: string;
    roomDetail: string;
    photoUrl: string | null;
  }) => post('/complaints/submit', payload),

  accept: (complaintId: string) =>
    post('/complaints/accept', { complaintId }),

  updateStatus: (complaintId: string, status: string) =>
    post('/complaints/update-status', { complaintId, status }),

  reject: (complaintId: string, reason: string) =>
    post('/complaints/reject', { complaintId, reason }),

  rate: (complaintId: string, rating: number, comment?: string) =>
    post('/complaints/rate', { complaintId, rating, comment }),

  myComplaints: () => get('/complaints/my-complaints'),
  myComplaintsSince: (since: number | null) =>
    get(`/complaints/my-complaints${since ? `?since=${since}` : ''}`),
  getHash: () => get('/complaints/my-complaints/hash'),
  allComplaintsSince: (since: number | null) =>
    get(`/admin/all-complaints${since ? `?since=${since}` : ''}`),
  getAdminHash: () => get('/admin/all-complaints/hash'),

  staffComplaints: () => get('/complaints/staff-complaints'),
  staffComplaintsSince: (since: number | null) =>
    get(`/complaints/staff-complaints${since ? `?since=${since}` : ''}`),
  getStaffHash: () => get('/complaints/staff-complaints/hash'),
  getById: (id: string) => get(`/complaints/${id}`),
};

export const lostFoundAPI = {
  feed: (cursor?: string) =>
    get(`/lost-found/feed?limit=10${cursor ? `&after=${cursor}` : ''}`),
  feedSince: (since: number | null) =>
    get(`/lost-found/feed${since ? `?since=${since}` : ''}`),
  getFeedHash: () => get('/lost-found/feed/hash'),

  myPosts: () => get('/lost-found/my-posts'),
  myPostsSince: (since: number | null) =>
    get(`/lost-found/my-posts${since ? `?since=${since}` : ''}`),

  claims: () => get('/lost-found/claims'),
  claimsSince: (since: number | null) =>
    get(`/lost-found/claims${since ? `?since=${since}` : ''}`),
  getClaimsHash: () => get('/lost-found/claims/hash'),

  postItem: (payload: {
    itemName: string;
    category: string;
    description: string;
    roomNumber: string;
    roomLabel: string;
    collectLocation: string;
    photoUrl: string | null;
  }) => post('/lost-found/post', payload),

  handover: (itemId: string, handedToName: string) =>
    post('/lost-found/handover', { itemId, handedToName }),

  deletePost: (itemId: string) =>
    request('DELETE', `/lost-found/${itemId}`, undefined),
};

export const lostReportsAPI = {
  feed: (cursor?: string) =>
    get(`/lost-reports/feed?limit=10${cursor ? `&after=${cursor}` : ''}`),
  feedSince: (since: number | null) =>
    get(`/lost-reports/feed${since ? `?since=${since}` : ''}`),
  getFeedHash: () => get('/lost-reports/feed/hash'),

  post: (payload: {
    itemName: string;
    category: string;
    description: string;
    locationLost: string;
    dateLost: string;
    howToReach: string;
    images: string[];
  }) => request('POST', '/lost-reports/post', payload),

  markFound: (id: string) => request('PATCH', `/lost-reports/${id}/found`, {}),

  deleteReport: (id: string) => request('DELETE', `/lost-reports/${id}`, undefined),
};

async function erpHeaders(): Promise<Record<string, string>> {
  const sessionId = await getErpSessionId();
  return sessionId ? { 'x-erp-session': sessionId } : {};
}

export const erpAPI = {
  status: async (verify = false) => {
    const hdr = await erpHeaders();
    const res = await request(
      'GET',
      `/erp/auth/status${verify ? '?verify=true' : ''}`,
      undefined,
      true,
      hdr
    );

    if (
      verify &&
      res?.enabled !== false &&
      res?.connected === false &&
      (res?.reason === 'ERP_SESSION_EXPIRED' || res?.reason === 'ERP_SESSION_REQUIRED')
    ) {
      try {
        const newSessionId = await silentReauthErp(hdr['x-erp-session'] ?? null);
        return {
          ...res,
          connected: true,
          upstreamReachable: true,
          erpSessionId: newSessionId,
          autoRenewed: true,
          reason: null,
        };
      } catch (err: any) {
        if (err?.code === 'ERP_CREDENTIALS_CHANGED') {
          return {
            enabled: true,
            connected: false,
            reason: 'ERP_CREDENTIALS_CHANGED',
            error: err.message,
          };
        }
        if (isTransientErpError(err)) {
          return {
            enabled: true,
            connected: true,
            upstreamReachable: false,
            reason: err?.code || 'ERP_UPSTREAM_UNAVAILABLE',
          };
        }
        return res;
      }
    }

    return res;
  },

  renewSession: async () => silentReauthErp(await getErpSessionId()),

  login: (loginId: string, password: string) =>
    request('POST', '/erp/auth/login', { loginId, password }, true, {}, { skipErpAutoReauth: true }),

  getAttendance: async (refresh = false) =>
    request(
      'GET',
      `/erp/attendance${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getSubjectAttendanceLogs: async (subjectCode: string, termId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (termId) qs.set('termId', termId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(
      'GET',
      `/erp/attendance/logs/${encodeURIComponent(subjectCode)}${suffix}`,
      undefined,
      true,
      await erpHeaders()
    );
  },

  getOverview: async (refresh = false) =>
    request(
      'GET',
      `/erp/overview${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getTerms: async (refresh = false) =>
    request(
      'GET',
      `/erp/terms${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getSubjects: async (termId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (termId) qs.set('termId', termId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/subjects${suffix}`, undefined, true, await erpHeaders());
  },

  getSyllabus: async (subjectId: string, refresh = false) =>
    request(
      'GET',
      `/erp/syllabus/${encodeURIComponent(subjectId)}${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getResults: async (examScheduleId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (examScheduleId) qs.set('examScheduleId', examScheduleId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/results${suffix}`, undefined, true, await erpHeaders());
  },

  getResultPdfAuthContext: async (examScheduleId?: string) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    const qs = examScheduleId ? `?examScheduleId=${encodeURIComponent(examScheduleId)}` : '';
    return {
      url: `${BASE_URL}/erp/results/pdf${qs}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(sessionId ? { 'x-erp-session': sessionId } : {}),
      },
    };
  },

  getAssignments: async (termId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (termId) qs.set('termId', termId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/assignments${suffix}`, undefined, true, await erpHeaders());
  },

  getQuizzes: async (termId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (termId) qs.set('termId', termId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/quizzes${suffix}`, undefined, true, await erpHeaders());
  },

  getFees: async (refresh = false) =>
    request(
      'GET',
      `/erp/fees${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getTransactions: async (refresh = false) =>
    request(
      'GET',
      `/erp/transactions${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getReceiptAuthContext: async (studentBillId: string, billNo?: string) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    const qs = billNo ? `?billNo=${encodeURIComponent(billNo)}` : '';
    return {
      url: `${BASE_URL}/erp/fees/receipt/${encodeURIComponent(studentBillId)}${qs}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(sessionId ? { 'x-erp-session': sessionId } : {}),
      },
    };
  },

  getUpdates: async (month?: number, year?: number, refresh = false) => {
    const qs = new URLSearchParams();
    if (month) qs.set('month', String(month));
    if (year) qs.set('year', String(year));
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/updates${suffix}`, undefined, true, await erpHeaders());
  },

  getProfile: async (refresh = false) =>
    request(
      'GET',
      `/erp/profile${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getProfilePhoto: async (refresh = false) =>
    request(
      'GET',
      `/erp/profile/photo${refresh ? '?refresh=true' : ''}`,
      undefined,
      true,
      await erpHeaders()
    ),

  getTimetable: async (params?: {
    termId?: string;
    startDate?: string;
    endDate?: string;
    refresh?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.termId) qs.set('termId', params.termId);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/timetable${suffix}`, undefined, true, await erpHeaders());
  },

  getBulletinBoard: async (limit = 30, offset = 0, refresh = false) => {
    const qs = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (refresh) qs.set('refresh', 'true');
    return request('GET', `/erp/bulletin?${qs.toString()}`, undefined, true, await erpHeaders());
  },

  getBulletinAttachmentAuthContext: async (id: string, name?: string) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    const qs = new URLSearchParams({ id });
    if (name) qs.set('name', name);
    return {
      url: `${BASE_URL}/erp/bulletin/attachment?${qs.toString()}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(sessionId ? { 'x-erp-session': sessionId } : {}),
      },
    };
  },

  logout: async () =>
    request('POST', '/erp/auth/logout', {}, true, await erpHeaders()),
};

export function isErpSessionExpiredError(err: any): boolean {
  return (
    err?.code === 'ERP_SESSION_EXPIRED' ||
    err?.code === 'ERP_SESSION_REQUIRED' ||
    err?.code === 'ERP_CREDENTIALS_CHANGED' ||
    (err?.authScope === 'erp' && err?.status === 401)
  );
}