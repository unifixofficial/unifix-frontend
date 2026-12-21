import ScreenWrapper from "@/wrappers/ScreenWrapper";
import CallConfirmationModal from "@/components/CallConfirmationModal";
import { AppIcon } from "@/components/AppIcon";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useAppTheme, ThemeColors } from "@/theme";
import {
  FlatList,
  Linking,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { getAccessTokenUid, getValidAccessToken } from '@/utils/secureAuth';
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

type StatusMetaItem = { label: string; color: string; bg: string; dot: string };

const MyComplaintCard = memo(function MyComplaintCard({
  item: c,
  sm,
  colors,
  s,
  onPress,
  onCall,
}: {
  item: RecentComplaint;
  sm: StatusMetaItem;
  colors: ThemeColors;
  s: ReturnType<typeof createStyles>;
  onPress: () => void;
  onCall: (phone: string, name: string) => void;
}) {
  const issue = c.subIssue || c.customIssue || "Issue reported";
  const isAssigned = c.status === "assigned" || c.status === "in_progress";
  return (
    <TouchableOpacity style={s.card} activeOpacity={0.85} onPress={onPress}>
      <View style={s.cardTop}>
        <View style={[s.statusDot, { backgroundColor: sm.dot }]} />
        <View style={[s.statusBadge, { backgroundColor: sm.bg }]}>
          <Text style={[s.statusBadgeText, { color: sm.color }]}>{sm.label}</Text>
        </View>
      </View>
      <View style={s.cardBody}>
        <Text style={s.issueTitle} numberOfLines={2}>{issue}</Text>
        <View style={s.metaRow}>
          <AppIcon name="location-outline" size={13} color={colors.textSecondary} />
          <Text style={s.metaText}>{c.building}</Text>
        </View>
        <View style={s.metaRow}>
          <AppIcon name="calendar-outline" size={13} color={colors.textMuted} />
          <Text style={s.metaDate}>{formatDateShort(c.createdAt)}</Text>
        </View>
      </View>

      {isAssigned && c.assignedToName ? (
        <View style={s.staffBanner}>
          <View style={s.staffLeft}>
            <View style={s.staffIconWrap}>
              <AppIcon name="person" size={14} color={colors.info} />
            </View>
            <View>
              <Text style={s.staffLabel}>Assigned Staff</Text>
              <Text style={s.staffName}>{c.assignedToName}</Text>
            </View>
          </View>
          {c.assignedToPhone ? (
            <TouchableOpacity
              style={s.callBtn}
              onPress={() => onCall(c.assignedToPhone!, c.assignedToName!)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <AppIcon name="call" size={16} color={colors.white} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <View style={s.trackBtn}>
        <Text style={s.trackBtnText}>View Tracking</Text>
        <AppIcon name="arrow-forward" size={13} color={colors.accent} />
      </View>
    </TouchableOpacity>
  );
});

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
      const uid = cached?.uid ?? (await getAccessTokenUid());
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
  }, [forceSync, markLoaded, router]);

  const filtered = useMemo(
    () =>
      complaints.filter((c) => {
        if (filterTab === "all") return true;
        if (filterTab === "pending") return c.status === "pending";
        if (filterTab === "assigned") return c.status === "assigned" || c.status === "in_progress";
        if (filterTab === "resolved") return c.status === "completed" || c.status === "rejected";
        return true;
      }),
    [complaints, filterTab],
  );

  const handleOpenSubmit = useCallback(() => {
    router.push("/submit-complaint" as any);
  }, [router]);

  const keyExtractor = useCallback((item: RecentComplaint) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: RecentComplaint }) => (
      <MyComplaintCard
        item={item}
        sm={statusMeta[item.status ?? "pending"] || statusMeta.pending}
        colors={colors}
        s={s}
        onPress={handleOpenSubmit}
        onCall={handleCall}
      />
    ),
    [statusMeta, colors, s, handleOpenSubmit, handleCall],
  );

  const emptyComponent = useMemo(
    () => (
      <View style={s.emptyState}>
        <View style={s.emptyIconWrap}>
          <AppIcon name="clipboard-outline" size={36} color={colors.accent} />
        </View>
        <Text style={s.emptyTitle}>No complaints found</Text>
        <Text style={s.emptySub}>
          {filterTab === "all"
            ? "You haven't submitted any complaints yet."
            : `No ${filterTab} complaints right now.`}
        </Text>
        <TouchableOpacity style={s.reportBtn} onPress={handleOpenSubmit}>
          <Text style={s.reportBtnText}>Report an Issue</Text>
        </TouchableOpacity>
      </View>
    ),
    [s, colors.accent, filterTab, handleOpenSubmit],
  );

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
            <AppIcon name="arrow-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>My Complaints</Text>
          <View style={s.notifBtn}>
            <AppIcon name="notifications-outline" size={18} color={colors.text} />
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
        <FlatList
          data={filtered}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ListEmptyComponent={emptyComponent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={true}
          contentContainerStyle={s.container}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} tintColor={colors.accent} />}
        />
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
  filterRow: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 8, backgroundColor: c.headerBg, borderBottomWidth: 1, borderBottomColor: c.headerBorder },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.border },
  filterChipActive: { backgroundColor: c.primary, borderColor: c.primary },
  filterChipText: { fontSize: 13, color: c.textSecondary, fontWeight: "600" },
  filterChipTextActive: { color: c.onPrimary, fontWeight: "700" },
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  emptyState: { alignItems: "center", paddingTop: 72 },
  emptyIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accentBorder, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: c.text, marginBottom: 6 },
  emptySub: { fontSize: 14, color: c.textSecondary, textAlign: "center", lineHeight: 22, marginBottom: 20, paddingHorizontal: 20 },
  reportBtn: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 28 },
  reportBtnText: { color: c.onPrimary, fontSize: 14, fontWeight: "700" },
  card: { backgroundColor: c.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: c.borderSubtle },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusBadgeText: { fontSize: 12, fontWeight: "700" },
  cardBody: { marginBottom: 12 },
  issueTitle: { fontSize: 15, fontWeight: "700", color: c.text, marginBottom: 8, lineHeight: 22 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 },
  metaText: { fontSize: 13, color: c.textSecondary },
  metaDate: { fontSize: 12, color: c.textSecondary },
  staffBanner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.infoSoft, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: c.infoBorder },
  staffLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  staffIconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: c.infoBorder, alignItems: "center", justifyContent: "center" },
  staffLabel: { fontSize: 11, color: c.textSecondary, fontWeight: "600", marginBottom: 2 },
  staffName: { fontSize: 13, color: c.infoText, fontWeight: "700" },
  callBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" },
  trackBtn: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: c.dividerLight, paddingTop: 12 },
  trackBtnText: { fontSize: 13, color: c.accent, fontWeight: "600" },
});