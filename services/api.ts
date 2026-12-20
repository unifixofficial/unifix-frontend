import { loadUserCache } from '@/utils/cache';
import { clearErpLocalState } from '@/utils/erpCache';
import {
  clearAllErpAuth,
  getAccessToken,
  getErpSessionId,
  getRefreshToken,
  getSavedErpCredentials,
  setAccessToken,
  setErpSessionId,
  setRefreshToken,
} from '@/utils/secureAuth';
import { clearUserSession } from '@/utils/session';

const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;
const REQUEST_TIMEOUT_MS = 15000;
const fetchWithTimeout = async (url: string, options: any): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } catch (err: any) {
    if (err?.name === 'AbortError') throw new Error('Request timed out. Please check your connection.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const getToken = async (): Promise<string> => {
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

      const uid = loadUserCache()?.uid ?? null;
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
      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        // The backend rejected the access token and there is nothing to
        // refresh with: the session is genuinely dead.
        await endExpiredSession();
        throw new Error('SESSION_EXPIRED');
      }

      const res = await fetchWithTimeout(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          await endExpiredSession();
          throw new Error('SESSION_EXPIRED');
        }
        throw new Error('REFRESH_FAILED');
      }

      const data = await res.json();
      const token = data?.data?.token ?? data?.token;
      const newRefresh = data?.data?.refreshToken ?? data?.refreshToken;
      if (!token) {
        await endExpiredSession();
        throw new Error('SESSION_EXPIRED');
      }
      await setAccessToken(token);
      if (newRefresh) await setRefreshToken(newRefresh);
      return token;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};
const request = async (
  method: string,
  endpoint: string,
  body?: object,
  requiresAuth = true,
  extraHeaders: Record<string, string> = {},
  options: { skipErpAutoReauth?: boolean } = {}
): Promise<any> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };

  if (requiresAuth) {
    const token = await getToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetchWithTimeout(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const authScope = res.headers.get('x-auth-scope');

  // Never refresh or destroy the UniFiX session when an ERP-scoped 401 occurs.
  if (res.status === 401 && requiresAuth && authScope !== 'erp') {
    try {
      const freshToken = await refreshAccessToken();
      headers['Authorization'] = `Bearer ${freshToken}`;
      const retry = await fetchWithTimeout(`${BASE_URL}${endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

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
          headers['x-erp-session'] = freshErpSession;
          return request(method, endpoint, body, requiresAuth, { ...extraHeaders, 'x-erp-session': freshErpSession }, { skipErpAutoReauth: true });
        }
        const retryErr: any = new Error(retryData?.error || retryData?.message || 'Request failed');
        retryErr.code = retryData?.code ?? null;
        retryErr.status = retry.status;
        retryErr.authScope = retryData?.authScope ?? retryScope ?? null;
        throw retryErr;
      }
      return retryData;
    } catch (err: any) {
      throw err;
    }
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
    return request(
      method,
      endpoint,
      body,
      requiresAuth,
      { ...extraHeaders, 'x-erp-session': freshErpSession },
      { skipErpAutoReauth: true }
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

const get = (endpoint: string) => request('GET', endpoint);
const post = (endpoint: string, body: object, requiresAuth = true) =>
  request('POST', endpoint, body, requiresAuth);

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

  getAssignments: async (termId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (termId) qs.set('termId', termId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/assignments${suffix}`, undefined, true, await erpHeaders());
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

  getReceiptAuthContext: async (studentBillId: string) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    return {
      url: `${BASE_URL}/erp/fees/receipt/${encodeURIComponent(studentBillId)}`,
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

  getDocuments: async (categoryId = '0', refresh = false) => {
    const qs = new URLSearchParams();
    if (categoryId && categoryId !== '0') qs.set('categoryId', categoryId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/documents${suffix}`, undefined, true, await erpHeaders());
  },

  getDocumentDownloadAuthContext: async (params: {
    source: 'dms' | 'office';
    id: string;
    type?: string;
    name?: string;
  }) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    const qs = new URLSearchParams({
      source: params.source,
      id: params.id,
    });
    if (params.type) qs.set('type', params.type);
    if (params.name) qs.set('name', params.name);
    return {
      url: `${BASE_URL}/erp/documents/download?${qs.toString()}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(sessionId ? { 'x-erp-session': sessionId } : {}),
      },
    };
  },

  getHallTickets: async (examScheduleId?: string, refresh = false) => {
    const qs = new URLSearchParams();
    if (examScheduleId) qs.set('examScheduleId', examScheduleId);
    if (refresh) qs.set('refresh', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request('GET', `/erp/hall-tickets${suffix}`, undefined, true, await erpHeaders());
  },

  getHallTicketPdfAuthContext: async (params: {
    examScheduleId: string;
    examScheduleSyllabusId: string;
    semesterId: string;
    isHandicapExam?: boolean;
  }) => {
    const token = await getToken();
    const sessionId = await getErpSessionId();
    const qs = new URLSearchParams({
      examScheduleId: params.examScheduleId,
      examScheduleSyllabusId: params.examScheduleSyllabusId,
      semesterId: params.semesterId,
    });
    if (params.isHandicapExam) qs.set('isHandicapExam', 'true');
    return {
      url: `${BASE_URL}/erp/hall-tickets/pdf?${qs.toString()}`,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(sessionId ? { 'x-erp-session': sessionId } : {}),
      },
    };
  },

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