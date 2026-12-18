import ScreenWrapper from "@/wrappers/ScreenWrapper";
import CallConfirmationModal from "@/components/CallConfirmationModal";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useAppTheme, ThemeColors } from "@/theme";
import {
  Linking,
  RefreshControl,
  ScrollView, StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { getValidAccessToken } from '@/utils/secureAuth';
import { loadUserCache } from '@/utils/cache';
import { useLoadingStore } from "../../store/loadingStore";
import { getStudentComplaintsFromDb, syncStudentComplaints } from '../../sync/syncManager';

type RecentComplaint = {
  id: string;
  subIssue?: string | null;
  customIssue?: string | null;
  building?: string;
  status?: string;
  createdAt?: any;
  assignedToName?: string | null;
  assignedToPhone?: string | null;
};

const STATUS_META: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  pending:     { label: "Pending",     color: "#d97706", bg: "#fef3c7", dot: "#d97706" },
  assigned:    { label: "Assigned",    color: "#2563eb", bg: "#dbeafe", dot: "#2563eb" },
  in_progress: { label: "In Progress", color: "#7c3aed", bg: "#ede9fe", dot: "#7c3aed" },
  completed:   { label: "Resolved",    color: "#16a34a", bg: "#dcfce7", dot: "#16a34a" },
  rejected:    { label: "Rejected",    color: "#dc2626", bg: "#fee2e2", dot: "#dc2626" },
};

function formatAgo(ts: any): string {
  if (!ts) return "";
  const seconds = ts._seconds ?? ts.seconds ?? (typeof ts === "number" ? ts : null);
  if (!seconds) return "";
  const diff = Math.floor((Date.now() / 1000) - seconds);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDateShort(ts: any): string {
  if (!ts) return "—";
  let ms: number | null = null;
  if (typeof ts === "number") ms = ts * 1000;
  else if (ts?.toDate) ms = ts.toDate().getTime();
  else if (ts?._seconds) ms = ts._seconds * 1000;
  else if (ts?.seconds) ms = ts.seconds * 1000;
  if (!ms || isNaN(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

type FilterTab = "all" | "pending" | "assigned" | "resolved";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all",      label: "All" },
  { key: "pending",  label: "Pending" },
  { key: "assigned", label: "Assigned" },
  { key: "resolved", label: "Resolved" },
];

export default memo(function MyComplaintsScreen() {
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const statusMeta = useMemo(
    () => ({
      pending:     { label: "Pending",     color: colors.warningText, bg: colors.warningSoft, dot: colors.warning },
      assigned:    { label: "Assigned",    color: colors.infoText,    bg: colors.infoSoft,    dot: colors.info },
      in_progress: { label: "In Progress", color: colors.purple,      bg: colors.purpleSoft,  dot: colors.purple },
      completed:   { label: "Resolved",    color: colors.accent,      bg: colors.accentSoft,  dot: colors.accent },
      rejected:    { label: "Rejected",    color: colors.danger,      bg: colors.dangerSoft,  dot: colors.danger },
    }) as Record<string, { label: string; color: string; bg: string; dot: string }>,
    [colors],
  );
const SCREEN_KEY = 'my-complaints';
  const { isLoaded, markLoaded } = useLoadingStore();
  const [complaints, setComplaints] = useState<RecentComplaint[]>([]);
  const [loading, setLoading] = useState(!isLoaded(SCREEN_KEY));
  const [refreshing, setRefreshing] = useState(false);
const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [callModal, setCallModal] = useState<{ phone: string; name: string } | null>(null);
const router = useRouter();
  const { forceSync } = useLocalSearchParams<{ forceSync?: string }>();


const fetchComplaints = useCallback(async (uid: string) => {
    await syncStudentComplaints(uid);
    const local = await getStudentComplaintsFromDb(uid);
    setComplaints(local);
  }, []);

const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const cached = loadUserCache();
    if (cached?.uid) await fetchComplaints(cached.uid);
    setRefreshing(false);
  }, [fetchComplaints]);

const handleCall = useCallback((phone: string, name: string) => {
    setCallModal({ phone, name });
  }, []);

useEffect(() => {
    const init = async () => {
      const token = await getValidAccessToken();
      if (!token) { router.replace("/login" as any); return; }
      const cached = loadUserCache();
      const uid = cached?.uid;
      if (!uid) { router.replace("/login" as any); return; }
      if (!forceSync) {
        const local = await getStudentComplaintsFromDb(uid);
        if (local.length > 0) { setComplaints(local); setLoading(false); }
      }
      await syncStudentComplaints(uid);
      const updated = await getStudentComplaintsFromDb(uid);
      setComplaints(updated);
      markLoaded(SCREEN_KEY);
      setLoading(false);
    };
    init();
  }, [forceSync]);

  const filtered = complaints.filter((c) => {
    if (filterTab === "all") return true;
    if (filterTab === "pending") return c.status === "pending";
    if (filterTab === "assigned") return c.status === "assigned" || c.status === "in_progress";
    if (filterTab === "resolved") return c.status === "completed" || c.status === "rejected";
    return true;
  });

  return (
    <ScreenWrapper loading={loading} skeleton="complaint">
 <View style={s.root}>
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.headerBg} />
        <CallConfirmationModal
          visible={!!callModal}
          name={callModal?.name}
          phone={callModal?.phone ?? ""}
          onCancel={() => setCallModal(null)}
          onConfirm={() => {
            if (callModal) Linking.openURL(`tel:${callModal.phone}`)
            setCallModal(null)
          }}
        />
        <View style={s.header}>
          <TouchableOpacity onPress={() => {
const cached = loadUserCache();
  const uid = cached?.uid;
  if (uid) import("../../sync/syncManager").then(({ syncStudentComplaints }) => {
    syncStudentComplaints(uid);
  });
  router.replace("/" as any);
}} style={s.backBtn}>
            <Ionicons name="arrow-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>My Complaints</Text>
          <View style={s.notifBtn}>
            <Ionicons name="notifications-outline" size={18} color={colors.text} />
          </View>
        </View>
        <View style={s.filterRow}>
          {FILTER_TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[s.filterChip, filterTab === tab.key && s.filterChipActive]}
              onPress={() => setFilterTab(tab.key)}
            >
              <Text style={[s.filterChipText, filterTab === tab.key && s.filterChipTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <ScrollView
          contentContainerStyle={s.container}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} tintColor={colors.accent} />}
        >
          {filtered.length === 0 ? (
            <View style={s.emptyState}>
              <View style={s.emptyIconWrap}>
                <Ionicons name="clipboard-outline" size={36} color={colors.accent} />
              </View>
              <Text style={s.emptyTitle}>No complaints found</Text>
              <Text style={s.emptySub}>
                {filterTab === "all"
                  ? "You haven't submitted any complaints yet."
                  : `No ${filterTab} complaints right now.`}
              </Text>
              <TouchableOpacity style={s.reportBtn} onPress={() => router.push("/submit-complaint" as any)}>
                <Text style={s.reportBtnText}>Report an Issue</Text>
              </TouchableOpacity>
            </View>
          ) : (
            filtered.map((c) => {
              const sm = statusMeta[c.status ?? 'pending'] || statusMeta.pending;
              const issue = c.subIssue || c.customIssue || "Issue reported";
              const isAssigned = c.status === "assigned" || c.status === "in_progress";

              return (
                <TouchableOpacity key={c.id} style={s.card} activeOpacity={0.85} onPress={() => router.push("/submit-complaint" as any)}>
                  <View style={s.cardTop}>
                    <View style={[s.statusDot, { backgroundColor: sm.dot }]} />
                    <View style={[s.statusBadge, { backgroundColor: sm.bg }]}>
                      <Text style={[s.statusBadgeText, { color: sm.color }]}>{sm.label}</Text>
                    </View>
                  </View>
                  <View style={s.cardBody}>
                    <Text style={s.issueTitle} numberOfLines={2}>{issue}</Text>
                    <View style={s.metaRow}>
                      <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
                      <Text style={s.metaText}>{c.building}</Text>
                    </View>
                    <View style={s.metaRow}>
                      <Ionicons name="calendar-outline" size={13} color={colors.textMuted} />
                      <Text style={s.metaDate}>{formatDateShort(c.createdAt)}</Text>
                    </View>
                  </View>

                  {isAssigned && c.assignedToName ? (
                    <View style={s.staffBanner}>
                      <View style={s.staffLeft}>
                        <View style={s.staffIconWrap}>
                          <Ionicons name="person" size={14} color={colors.info} />
                        </View>
                        <View>
                          <Text style={s.staffLabel}>Assigned Staff</Text>
                          <Text style={s.staffName}>{c.assignedToName}</Text>
                        </View>
                      </View>
                      {c.assignedToPhone ? (
                        <TouchableOpacity
                          style={s.callBtn}
                          onPress={() => handleCall(c.assignedToPhone!, c.assignedToName!)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Ionicons name="call" size={16} color={colors.white} />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={s.trackBtn}>
                    <Text style={s.trackBtnText}>View Tracking</Text>
                    <Ionicons name="arrow-forward" size={13} color={colors.accent} />
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </View>
    </ScreenWrapper>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  loader: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: c.bg },
  root: { flex: 1, backgroundColor: c.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 56, paddingHorizontal: 20, paddingBottom: 14, backgroundColor: c.headerBg, borderBottomWidth: 1, borderBottomColor: c.border },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  notifBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  filterRow: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 8, backgroundColor: c.headerBg, borderBottomWidth: 1, borderBottomColor: c.border },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: c.surfaceAlt, borderWidth: 1.5, borderColor: c.border },
  filterChipActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  filterChipText: { fontSize: 13, color: c.textSecondary, fontWeight: "600" },
  filterChipTextActive: { color: c.accent, fontWeight: "700" },
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  emptyState: { alignItems: "center", paddingTop: 72 },
  emptyIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: c.accentSoft, borderWidth: 1.5, borderColor: c.accentBorder, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: c.text, marginBottom: 6 },
  emptySub: { fontSize: 14, color: c.textMuted, textAlign: "center", lineHeight: 22, marginBottom: 20, paddingHorizontal: 20 },
  reportBtn: { backgroundColor: c.accent, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 28 },
  reportBtnText: { color: c.white, fontSize: 14, fontWeight: "700" },
  card: { backgroundColor: c.card, borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: c.border, shadowColor: c.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusBadgeText: { fontSize: 12, fontWeight: "700" },
  cardBody: { marginBottom: 12 },
  issueTitle: { fontSize: 15, fontWeight: "700", color: c.text, marginBottom: 8, lineHeight: 22 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 },
  metaText: { fontSize: 13, color: c.textSecondary },
  metaDate: { fontSize: 12, color: c.textMuted },
  staffBanner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.infoSoft, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: c.infoBorder },
  staffLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  staffIconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: c.infoBorder, alignItems: "center", justifyContent: "center" },
  staffLabel: { fontSize: 11, color: c.textSecondary, fontWeight: "600", marginBottom: 2 },
  staffName: { fontSize: 13, color: c.infoText, fontWeight: "700" },
  callBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" },
  trackBtn: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: c.dividerLight, paddingTop: 12 },
  trackBtnText: { fontSize: 13, color: c.accent, fontWeight: "600" },
});