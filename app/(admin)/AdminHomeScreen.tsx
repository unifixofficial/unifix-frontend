import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { memo, useCallback, useMemo } from "react";
import {
  Dimensions,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { ThemeColors, useAppTheme } from "@/theme";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const CATEGORY_ICONS: Record<string, string> = {
  Electrical: "flash",
  Plumbing: "water",
  Cleaning: "sparkles",
  "IT / Technical": "wifi",
  Civil: "construct",
  Carpentry: "hammer",
  Lab: "flask",
};

function formatTimeAgo(ts: any): string {
  if (!ts) return "";
  const date = ts.toDate ? ts.toDate() : new Date(ts._seconds * 1000);
  const ms = Date.now() - date.getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

interface HomeScreenProps {
  flaggedComplaints: any[];
  allComplaints: any[];
  pendingStaff: any[];
  adminData: any;
  onNavigateToComplaints: () => void;
  onNavigateToHistory: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  getAdminToken: () => Promise<string>;
}

export default memo(function AdminHomeScreen({
  flaggedComplaints,
  allComplaints,
  pendingStaff,
  adminData,
  onNavigateToComplaints,
  onNavigateToHistory,
  refreshing = false,
  onRefresh,
  getAdminToken,
}: HomeScreenProps) {
  const { colors, resolvedScheme, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const STATUS_COLORS = useMemo<Record<string, string>>(() => ({
    pending: colors.warning,
    assigned: colors.info,
    in_progress: colors.purple,
    completed: colors.accent,
    rejected: colors.danger,
  }), [colors]);
  const STATUS_BG = useMemo<Record<string, string>>(() => ({
    pending: colors.warningSoft,
    assigned: colors.infoSoft,
    in_progress: colors.purpleSoft,
    completed: colors.accentSoft,
    rejected: colors.dangerSoft,
  }), [colors]);
  const router = useRouter();
  const getHour = useCallback(() => new Date().getHours(), []);
  const greeting = useMemo(() => {
    const hour = getHour();
    return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  }, [getHour]);

  const totalComplaints = useMemo(() => allComplaints.length, [allComplaints]);
  const pendingCount = useMemo(() => allComplaints.filter((c) => c.status === "pending").length, [allComplaints]);
  const inProgressCount = useMemo(() => allComplaints.filter((c) => c.status === "in_progress").length, [allComplaints]);
  const completedCount = useMemo(() => allComplaints.filter((c) => c.status === "completed").length, [allComplaints]);
  const flaggedCount = useMemo(() => flaggedComplaints.length, [flaggedComplaints]);

  const monthlyResolved = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return allComplaints.filter((c) => {
      if (c.status !== "completed" || !c.completedAt) return false;
      const d = c.completedAt.toDate ? c.completedAt.toDate() : new Date(c.completedAt._seconds * 1000);
      return d >= monthStart;
    }).length;
  }, [allComplaints]);

  const recentActivity = useMemo(() => allComplaints.slice(0, 5), [allComplaints]);

  const getCategoryIcon = useCallback((category: string): string => {
    for (const key of Object.keys(CATEGORY_ICONS)) {
      if (category?.toLowerCase().includes(key.toLowerCase())) return CATEGORY_ICONS[key];
    }
    return "alert-circle";
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {adminData?.photoUrl ? (
            <Image source={{ uri: adminData.photoUrl }} style={[styles.avatarSmall, { borderWidth: 1.5, borderColor: colors.accent }]} />
          ) : (
            <View style={styles.avatarSmall}>
              <Text style={styles.avatarSmallText}>{adminData?.fullName?.[0]?.toUpperCase() ?? "A"}</Text>
            </View>
          )}
     <View>
            <Text style={styles.appName}>UniFix</Text>
            <Text style={styles.appSubtitle}>VCET Admin</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.bellBtn} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      >

        <View style={styles.greetingSection}>
          <Text style={styles.greetingText}>{greeting}, Admin</Text>
          <Text style={styles.greetingSubtitle}>Here is the status of campus facilities today.</Text>
        </View>

        <View style={styles.totalCard}>
          <View>
            <Text style={styles.totalLabel}>TOTAL REPORTS</Text>
            <View style={styles.totalValueRow}>
              <Text style={styles.totalValue}>{totalComplaints}</Text>
              <View style={styles.trendBadge}>
                <Ionicons name="trending-up" size={12} color={colors.accent} />
                <Text style={styles.trendText}>Active</Text>
              </View>
            </View>
          </View>
          <View style={styles.miniBarChart}>
            {[0.4, 0.7, 0.5, 0.9, 0.6, 0.8, 1.0].map((h, i) => (
              <View key={i} style={[styles.miniBar, { height: 28 * h, opacity: 0.3 + i * 0.1 }]} />
            ))}
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { borderTopColor: colors.warning }]}>
            <Ionicons name="time-outline" size={20} color={colors.warning} />
            <Text style={styles.statValue}>{pendingCount}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
          <View style={[styles.statCard, { borderTopColor: colors.info }]}>
            <Ionicons name="construct-outline" size={20} color={colors.info} />
            <Text style={styles.statValue}>{inProgressCount}</Text>
            <Text style={styles.statLabel}>Under Repair</Text>
          </View>
        </View>

        {flaggedCount > 0 && (
          <TouchableOpacity style={styles.criticalCard} onPress={onNavigateToHistory} activeOpacity={0.85}>
            <View style={styles.criticalLeft}>
              <Text style={styles.criticalLabel}>CRITICAL PRIORITY</Text>
              <View style={styles.criticalCountRow}>
                <Ionicons name="alert-circle" size={22} color={colors.danger} />
                <Text style={styles.criticalCount}>{String(flaggedCount).padStart(2, "0")}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.viewFlagsBtn} onPress={onNavigateToHistory}>
              <Text style={styles.viewFlagsBtnText}>View Flags</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        )}

        <View style={styles.monthlyCard}>
          <View>
            <Text style={styles.monthlyLabel}>Monthly Resolved</Text>
            <Text style={styles.monthlyValue}>{monthlyResolved}</Text>
          </View>
          <View style={styles.monthlyCheck}>
            <Ionicons name="checkmark" size={22} color={colors.textOnAccent} />
          </View>
        </View>

{pendingStaff.length > 0 && (
  <TouchableOpacity
    style={styles.pendingStaffCard}
    activeOpacity={0.8}
    onPress={() => router.push("/(admin)/MaintenanceScreen" as any)}
  >
    <View style={styles.pendingStaffLeft}>
      <Ionicons name="person-add-outline" size={18} color={colors.warning} />
      <Text style={styles.pendingStaffText}>
        {pendingStaff.length} Staff Pending Approval
      </Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
  </TouchableOpacity>
)}

        <View style={styles.mgmtSection}>
          <Text style={styles.mgmtTitle}>Management</Text>
          <View style={styles.mgmtGrid}>
            {[
              { label: "Maintenance", icon: "construct", color: colors.info, bg: colors.infoSoft, route: "/(admin)/MaintenanceScreen" },
              { label: "Staff & Users", icon: "people", color: colors.purple, bg: colors.purpleSoft, route: "/(admin)/StaffUsersScreen" },
              { label: "ID Cards", icon: "card", color: colors.warning, bg: colors.warningSoft, route: "/(admin)/IdCardsScreen" },
              { label: "Deletions", icon: "trash", color: colors.danger, bg: colors.dangerSoft, route: "/(admin)/DeletionsScreen" },
              { label: "Security", icon: "shield-checkmark", color: colors.accent, bg: colors.accentSoft, route: "/(admin)/SecurityScreen" },
            ].map((item) => (
              <TouchableOpacity
                key={item.label}
                style={styles.mgmtCard}
                activeOpacity={0.82}
                onPress={() => router.push({ pathname: item.route as any, params: {} })}
              >
                <View style={[styles.mgmtIconWrap, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon as any} size={22} color={item.color} />
                </View>
                <Text style={styles.mgmtLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.recentSection}>
          <View style={styles.recentHeader}>
            <Text style={styles.recentTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={onNavigateToComplaints}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          {recentActivity.map((item) => {
            const isFlagged = item.flagged && ["pending", "assigned", "in_progress"].includes(item.status);
            const statusColor = STATUS_COLORS[item.status] || colors.textSecondary;
            const statusBg = STATUS_BG[item.status] || colors.surfaceMuted;
            return (
              <View key={item.id} style={[styles.activityCard, isFlagged && styles.activityCardFlagged]}>
                <View style={[styles.activityIcon, { backgroundColor: statusBg }]}>
                  <Ionicons name={getCategoryIcon(item.category) as any} size={18} color={statusColor} />
                </View>
                <View style={styles.activityContent}>
                  <Text style={styles.activityTitle} numberOfLines={1}>
                    {item.subIssue || item.customIssue || item.category || "Complaint"}
                  </Text>
                  <Text style={styles.activityLocation} numberOfLines={1}>
                    {item.building ? `${item.building}${item.roomDetail ? `, ${item.roomDetail}` : ""}` : `Floor ${item.floor || "N/A"}`}
                  </Text>
                </View>
                <View style={styles.activityRight}>
                  <View style={[styles.activityStatusBadge, { backgroundColor: statusBg }]}>
                    <Text style={[styles.activityStatusText, { color: statusColor }]}>
                      {isFlagged ? "Critical" : item.status?.replace("_", " ")}
                    </Text>
                  </View>
                  <Text style={styles.activityTime}>{formatTimeAgo(item.createdAt)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={onNavigateToComplaints} activeOpacity={0.85}>
        <Ionicons name="add" size={28} color={colors.textOnAccent} />
      </TouchableOpacity>
    </View>
  );
});

const createStyles = (c: ThemeColors, isDark: boolean) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: c.bg,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarSmall: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSmallText: { fontSize: 16, fontWeight: "800", color: c.textOnAccent },
  appName: { fontSize: 15, fontWeight: "800", color: c.text },
 appSubtitle: { fontSize: 11, color: c.accent, fontWeight: "600" },
  bellBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", shadowColor: c.shadowColor, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  scroll: { flex: 1 },
  greetingSection: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
  greetingText: { fontSize: 26, fontWeight: "800", color: c.text, marginBottom: 4 },
  greetingSubtitle: { fontSize: 13, color: c.textSecondary, lineHeight: 18 },
  totalCard: {
    marginHorizontal: 20,
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  totalLabel: { fontSize: 11, fontWeight: "700", color: c.textSecondary, letterSpacing: 0.8, textTransform: "uppercase" },
  totalValueRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  totalValue: { fontSize: 36, fontWeight: "800", color: c.text },
  trendBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: c.accentSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  trendText: { fontSize: 11, fontWeight: "700", color: c.accent },
  miniBarChart: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 32 },
  miniBar: { width: 8, backgroundColor: c.accent, borderRadius: 3 },
  statsRow: { flexDirection: "row", gap: 14, marginHorizontal: 20, marginBottom: 14 },
  statCard: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: 16,
    padding: 16,
    alignItems: "flex-start",
    borderTopWidth: 3,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statValue: { fontSize: 28, fontWeight: "800", color: c.text, marginTop: 8, marginBottom: 2 },
  statLabel: { fontSize: 12, color: c.textSecondary, fontWeight: "600" },
  criticalCard: {
    marginHorizontal: 20,
    backgroundColor: c.dangerSoft,
    borderRadius: 18,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: c.dangerBorder,
  },
  criticalLeft: {},
  criticalLabel: { fontSize: 10, fontWeight: "800", color: c.danger, letterSpacing: 1, textTransform: "uppercase" },
  criticalCountRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  criticalCount: { fontSize: 30, fontWeight: "800", color: c.danger },
  viewFlagsBtn: {
    backgroundColor: c.danger,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  viewFlagsBtnText: { fontSize: 13, fontWeight: "700", color: c.textOnAccent },
  monthlyCard: {
    marginHorizontal: 20,
    backgroundColor: isDark ? c.card : "#1a3c2e",
    borderRadius: 18,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    borderWidth: isDark ? 1 : 0,
    borderColor: c.border,
  },
  monthlyLabel: { fontSize: 12, color: isDark ? c.accent : "#4ade80", fontWeight: "600", marginBottom: 4 },
  monthlyValue: { fontSize: 36, fontWeight: "800", color: isDark ? c.text : "#ffffff" },
  monthlyCheck: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: isDark ? c.accentSoft : "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  pendingStaffCard: {
    marginHorizontal: 20,
    backgroundColor: c.warningSoft,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: c.warningBorder,
  },
  pendingStaffLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  pendingStaffText: { fontSize: 13, fontWeight: "600", color: c.warning },
  recentSection: { paddingHorizontal: 20 },
  recentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  recentTitle: { fontSize: 17, fontWeight: "800", color: c.text },
  viewAllText: { fontSize: 13, fontWeight: "700", color: c.accent },
  activityCard: {
    backgroundColor: c.card,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    borderLeftWidth: 3,
    borderLeftColor: c.border,
  },
  activityCardFlagged: { borderLeftColor: c.danger },
  activityIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  activityContent: { flex: 1 },
  activityTitle: { fontSize: 13, fontWeight: "700", color: c.text, marginBottom: 2 },
  activityLocation: { fontSize: 12, color: c.textSecondary },
  activityRight: { alignItems: "flex-end", gap: 4 },
  activityStatusBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  activityStatusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  activityTime: { fontSize: 11, color: c.textMuted },
 mgmtSection: { paddingHorizontal: 20, marginBottom: 20 },
  mgmtTitle: { fontSize: 17, fontWeight: "800", color: c.text, marginBottom: 14 },
  mgmtGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  mgmtCard: {
    width: (SCREEN_WIDTH - 40 - 12 * 2) / 3,
    backgroundColor: c.card,
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  mgmtIconWrap: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  mgmtLabel: { fontSize: 11, fontWeight: "700", color: c.text, textAlign: "center" },
  fab: {
    position: "absolute",
    bottom: 90,
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: c.accent,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
});