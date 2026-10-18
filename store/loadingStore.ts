import { mmkvGetJSON, mmkvSetJSON, mmkvDelete } from '@/utils/mmkv';
import { create } from 'zustand';

const LOADED_CACHE_KEY = 'unifix_loaded_map';
const DATA_CACHE_KEY = 'unifix_data_cache';
// Legacy key: kept only so clearPersistedState() can purge values persisted by
// older builds. The active tab is intentionally NOT persisted anymore — see
// the note on `activeTab` below.
const ACTIVE_TAB_KEY = 'unifix_active_tabs';

function readLoaded(): Record<string, boolean> {
  return mmkvGetJSON<Record<string, boolean>>(LOADED_CACHE_KEY) ?? {};
}

function writeLoaded(map: Record<string, boolean>): void {
  mmkvSetJSON(LOADED_CACHE_KEY, map);
}

function readDataCache(): Record<string, any> {
  return mmkvGetJSON<Record<string, any>>(DATA_CACHE_KEY) ?? {};
}

function writeDataCache(cache: Record<string, any>): void {
  mmkvSetJSON(DATA_CACHE_KEY, cache);
}

type LoadingStore = {
  loadingMap: Record<string, boolean>
  setLoading: (key: string, value: boolean) => void
  isLoading: (key: string) => boolean
  loaded: Record<string, boolean>
  markLoaded: (key: string) => void
  isLoaded: (key: string) => boolean
  dataCache: Record<string, any>
  setDataCache: (key: string, value: any) => void
  getDataCache: (key: string) => any
  activeTab: Record<string, string>
  setActiveTab: (screen: string, tab: string) => void
  getActiveTab: (screen: string, defaultTab: string) => string
  studentData: {
    userData: any | null
    complaints: any[]
    feedItems: any[]
    lostReports: any[]
    claimItems: any[]
    userLostReports: any[]
    currentUserId: string
    userRole: string
    hasPendingIdCard: boolean
  }
  setStudentData: (patch: Partial<LoadingStore['studentData']>) => void
  staffData: {
    allComplaints: any[]
    staffUid: string | null
    staffProfile: any | null
    avgRating: number | null
    ratingCount: number
  }
  setStaffData: (patch: Partial<LoadingStore['staffData']>) => void
  adminData: {
    allComplaints: any[]
    flaggedComplaints: any[]
    pendingStaff: any[]
    adminProfile: any | null
  }
  setAdminData: (patch: Partial<LoadingStore['adminData']>) => void
  clearPersistedState: () => void
}

export const useLoadingStore = create<LoadingStore>((set, get) => ({
  loadingMap: {},
  setLoading: (key, value) =>
    set((state) => ({ loadingMap: { ...state.loadingMap, [key]: value } })),
  isLoading: (key) => get().loadingMap[key] ?? false,

  loaded: readLoaded(),
  markLoaded: (key) => {
    const next = { ...get().loaded, [key]: true };
    writeLoaded(next);
    set({ loaded: next });
  },
  isLoaded: (key) => get().loaded[key] === true,

  dataCache: readDataCache(),
  setDataCache: (key, value) => {
    const next = { ...get().dataCache, [key]: value };
    writeDataCache(next);
    set({ dataCache: next });
  },
  getDataCache: (key) => get().dataCache[key] ?? null,

  // Active tab per screen — in-memory only. Persisting this to MMKV caused a
  // fresh app launch (process restart, "remove from recents", or dev reload)
  // to reopen the previously viewed section (Profile/Complaints/...) instead
  // of the role's Home screen. Keeping it in memory preserves in-session
  // navigation and remounts, while every fresh launch starts on the role
  // default tab returned by getActiveTab().
  activeTab: {},
  setActiveTab: (screen, tab) => {
    set((state) => ({ activeTab: { ...state.activeTab, [screen]: tab } }));
  },
  getActiveTab: (screen, defaultTab) =>
    get().activeTab[screen] ?? defaultTab,

  studentData: {
    userData: null,
    complaints: [],
    feedItems: [],
    lostReports: [],
    claimItems: [],
    userLostReports: [],
    currentUserId: '',
    userRole: '',
    hasPendingIdCard: false,
  },
  setStudentData: (patch) =>
    set((state) => ({ studentData: { ...state.studentData, ...patch } })),

  staffData: {
    allComplaints: [],
    staffUid: null,
    staffProfile: null,
    avgRating: null,
    ratingCount: 0,
  },
  setStaffData: (patch) =>
    set((state) => ({ staffData: { ...state.staffData, ...patch } })),

  adminData: {
    allComplaints: [],
    flaggedComplaints: [],
    pendingStaff: [],
    adminProfile: null,
  },
  setAdminData: (patch) =>
    set((state) => ({ adminData: { ...state.adminData, ...patch } })),

  clearPersistedState: () => {
    mmkvDelete(LOADED_CACHE_KEY);
    mmkvDelete(DATA_CACHE_KEY);
    mmkvDelete(ACTIVE_TAB_KEY);
    set({
      loaded: {},
      dataCache: {},
      activeTab: {},
      studentData: {
        userData: null,
        complaints: [],
        feedItems: [],
        lostReports: [],
        claimItems: [],
        userLostReports: [],
        currentUserId: '',
        userRole: '',
        hasPendingIdCard: false,
      },
      staffData: {
        allComplaints: [],
        staffUid: null,
        staffProfile: null,
        avgRating: null,
        ratingCount: 0,
      },
      adminData: {
        allComplaints: [],
        flaggedComplaints: [],
        pendingStaff: [],
        adminProfile: null,
      },
    });
  },
}));