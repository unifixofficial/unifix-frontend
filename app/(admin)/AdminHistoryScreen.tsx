import { AppIcon } from "@/components/AppIcon";
import React, { memo, useCallback, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ThemeColors, useAppTheme } from "@/theme";
import { ComplaintDetailModal } from "./AdminComplaintsScreen";

function formatTimestamp(ts: any): string {
  if (!ts) return "N/A";
  const date = ts.toDate ? ts.toDate() : new Date(ts._seconds * 1000);
  return date.toLocaleString("en-IN");
}

function formatElapsed(ts: any): string {
  if (!ts) return "N/A";
  const date = ts.toDate ? ts.toDate() : new Date(ts._seconds * 1000);
  const ms = Date.now() - date.getTime();
  const totalMins = Math.floor(ms / 60000);
  const hours = Math.floor(totalMins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days} day${days > 1 ? "s" : ""}`;
  if (hours > 0) return `${hours}h ${totalMins % 60}m`;
  return `${totalMins}m`;
}

function formatResolutionTime(acceptedAt: any, completedAt: any): string {
  if (!acceptedAt || !completedAt) return "N/A";
  const start = acceptedAt.toDate ? acceptedAt.toDate() : new Date(acceptedAt._seconds * 1000);
  const end = completedAt.toDate ? completedAt.toDate() : new Date(completedAt._seconds * 1000);
  const ms = end.getTime() - start.getTime();
  const totalMins = Math.floor(ms / 60000);
  const hours = Math.floor(totalMins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days} day${days > 1 ? "s" : ""}`;
  if (hours > 0) return `${hours}h ${totalMins % 60}m`;
  return `${totalMins}m`;
}

function HistoryCardSkeleton({ color, styles, surfaceMuted }: { color: string; styles: any; surfaceMuted: string }) {
  return (
    <View style={[styles.flaggedCard, { opacity: 0.6, borderLeftColor: color }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 10 }}>
        <View style={{ height: 20, width: 80, backgroundColor: surfaceMuted, borderRadius: 6 }} />
        <View style={{ height: 16, width: 16, backgroundColor: surfaceMuted, borderRadius: 8 }} />
      </View>
      <View style={{ height: 16, width: "75%", backgroundColor: surfaceMuted, borderRadius: 6, marginBottom: 8 }} />
      <View style={{ height: 13, width: "50%", backgroundColor: surfaceMuted, borderRadius: 6, marginBottom: 8 }} />
      <View style={{ height: 13, width: "40%", backgroundColor: surfaceMuted, borderRadius: 6, marginBottom: 8 }} />
      <View style={{ height: 12, width: "60%", backgroundColor: surfaceMuted, borderRadius: 6 }} />
    </View>
  );
}

const FlaggedHistoryCard = memo(function FlaggedHistoryCard({
  item,
  styles,
  colors,
  onPress,
}: {
  item: any;
  styles: any;
  colors: ThemeColors;
  onPress: (item: any) => void;
}) {
  const isResolved = item.flagResolved === true;
  return (
    <TouchableOpacity
      style={[styles.flaggedCard, isResolved && styles.flaggedCardResolved]}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
    >
      <View style={styles.flaggedCardTop}>
        <View style={styles.flaggedBadgeRow}>
          <View style={[styles.flagBadge, isResolved && styles.flagBadgeResolved]}>
            <Text style={[styles.flagBadgeText, isResolved && styles.flagBadgeTextResolved]}>
              {isResolved ? "RESOLVED" : "FLAGGED"}
            </Text>
          </View>
          {item.hodEmailSent && (
            <View style={styles.hodBadge}>
              <AppIcon name="mail-outline" size={11} color={colors.textSecondary} />
              <Text style={styles.hodBadgeText}>HOD Notified</Text>
            </View>
          )}
        </View>
        <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
      </View>

      <Text style={styles.flaggedTitle} numberOfLines={2}>
        {item.subIssue || item.customIssue || item.category || "Complaint"}
      </Text>

      {item.assignedToName && (
        <View style={styles.assignedRow}>
          <AppIcon name="people-outline" size={13} color={colors.textSecondary} />
          <Text style={styles.assignedText}>Assigned: {item.assignedToName}</Text>
        </View>
      )}

      <View style={styles.elapsedRow}>
        <AppIcon name="time" size={13} color={isResolved ? colors.accent : colors.danger} />
        <Text style={[styles.elapsedText, isResolved && styles.elapsedTextResolved]}>
          {isResolved
            ? `Resolved in ${formatResolutionTime(item.acceptedAt, item.completedAt)}`
            : item.acceptedAt
            ? `Pending for ${formatElapsed(item.flaggedAt || item.acceptedAt)}`
            : `Flagged at ${formatTimestamp(item.flaggedAt)}`}
        </Text>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.categoryTag}>CATEGORY: {(item.category || "N/A").toUpperCase()}</Text>
      </View>
    </TouchableOpacity>
  );
});

const CompletedHistoryCard = memo(function CompletedHistoryCard({
  item,
  styles,
  colors,
  onPress,
}: {
  item: any;
  styles: any;
  colors: ThemeColors;
  onPress: (item: any) => void;
}) {
  return (
    <TouchableOpacity
      style={styles.completedCard}
      onPress={() => onPress(item)}
      activeOpacity={0.85}
    >
      <View style={styles.completedCardTop}>
        <View style={styles.completedBadge}>
          <Text style={styles.completedBadgeText}>COMPLETED</Text>
        </View>
        <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
      </View>

      <Text style={styles.completedTitle} numberOfLines={2}>
        {item.subIssue || item.customIssue || item.category || "Complaint"}
      </Text>

      {item.assignedToName && (
        <View style={styles.assignedRow}>
          <AppIcon name="person-outline" size={13} color={colors.textSecondary} />
          <Text style={styles.assignedText}>Assigned: {item.assignedToName}</Text>
        </View>
      )}

      <View style={styles.resolvedRow}>
        <AppIcon name="checkmark-circle" size={13} color={colors.accent} />
        <Text style={styles.resolvedText}>
          Resolved in {formatResolutionTime(item.acceptedAt, item.completedAt)}
        </Text>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.categoryTag}>CATEGORY: {(item.category || "N/A").toUpperCase()}</Text>
        <View style={styles.viewLogBtn}>
          <Text style={styles.viewLogBtnText}>VIEW LOG</Text>
          <AppIcon name="document-text-outline" size={12} color={colors.accent} />
        </View>
      </View>

      {item.rating !== null && item.rating !== undefined && (
        <View style={styles.ratingRow}>
          {[1, 2, 3, 4, 5].map((i) => (
            <AppIcon
              key={i}
              name={i <= item.rating ? "star" : "star-outline"}
              size={13}
              color={i <= item.rating ? colors.warning : colors.border}
            />
          ))}
          <Text style={styles.ratingText}>{item.rating}/5</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

interface HistoryScreenProps {
  allComplaints: any[];
  flaggedComplaints: any[];
  onIWillHandle: (id: string) => void;
  onMarkResolved: (id: string) => void;
  actionLoading?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
}

export default memo(function AdminHistoryScreen({
  allComplaints,
  onIWillHandle,
  onMarkResolved,
  actionLoading,
  refreshing = false,
  onRefresh,
}: HistoryScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<"flagged" | "completed">("flagged");
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  const { completedComplaints, allFlagged } = useMemo(() => {
    const completed: any[] = [];
    const active: any[] = [];
    const history: any[] = [];
    for (const c of allComplaints) {
      if (c.flagged !== true && c.flagged !== 1) continue;
      if (c.status === "completed") {
        completed.push(c);
      } else if (c.flagResolved === true || c.flagResolved === 1) {
        history.push(c);
      } else {
        active.push(c);
      }
    }
    return { completedComplaints: completed, allFlagged: [...active, ...history] };
  }, [allComplaints]);

  const selectedComplaint = useMemo(() => 
    allComplaints.find((c) => c.id === selectedComplaintId) ?? allFlagged.find((c) => c.id === selectedComplaintId) ?? null,
    [allComplaints, allFlagged, selectedComplaintId]
  );

  const openComplaint = useCallback((item: any) => {
    setSelectedComplaintId(item.id);
    setModalVisible(true);
  }, []);

  const listData = refreshing ? [] : activeTab === "flagged" ? allFlagged : completedComplaints;

  const listHeader = useMemo(() => {
    if (activeTab === "completed" && !refreshing && completedComplaints.length > 0) {
      return (
        <View style={styles.resolvedSectionHeader}>
          <Text style={styles.resolvedSectionLabel}>RECENTLY RESOLVED</Text>
        </View>
      );
    }
    return null;
  }, [activeTab, refreshing, completedComplaints.length, styles]);

  const listEmpty = useMemo(() => {
    if (refreshing) {
      const skeletonColor = activeTab === "flagged" ? colors.danger : colors.accent;
      return (
        <>
          <HistoryCardSkeleton color={skeletonColor} styles={styles} surfaceMuted={colors.surfaceMuted} />
          <HistoryCardSkeleton color={skeletonColor} styles={styles} surfaceMuted={colors.surfaceMuted} />
          <HistoryCardSkeleton color={skeletonColor} styles={styles} surfaceMuted={colors.surfaceMuted} />
        </>
      );
    }
    return activeTab === "flagged" ? (
      <View style={styles.emptyCard}>
        <AppIcon name="flag-outline" size={36} color={colors.textMuted} style={{ marginBottom: 10 }} />
        <Text style={styles.emptyTitle}>No flagged complaints</Text>
        <Text style={styles.emptySubText}>Escalated complaints will appear here</Text>
      </View>
    ) : (
      <View style={styles.emptyCard}>
        <AppIcon name="checkmark-circle-outline" size={36} color={colors.textMuted} style={{ marginBottom: 10 }} />
        <Text style={styles.emptyTitle}>No completed complaints</Text>
        <Text style={styles.emptySubText}>Resolved complaints will appear here</Text>
      </View>
    );
  }, [refreshing, activeTab, colors.danger, colors.accent, colors.surfaceMuted, colors.textMuted, styles]);

  const renderItem = useCallback(({ item }: { item: any }) => {
    if (activeTab === "flagged") {
      return <FlaggedHistoryCard item={item} styles={styles} colors={colors} onPress={openComplaint} />;
    }
    return <CompletedHistoryCard item={item} styles={styles} colors={colors} onPress={openComplaint} />;
  }, [activeTab, styles, colors, openComplaint]);

  const keyExtractor = useCallback((item: any) => item.id, []);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Resolution History</Text>
      </View>

      <View style={styles.toggleRow}>
        <TouchableOpacity
          style={[styles.toggleBtn, activeTab === "flagged" && styles.toggleBtnActive]}
          onPress={() => setActiveTab("flagged")}
        >
          <Text style={[styles.toggleBtnText, activeTab === "flagged" && styles.toggleBtnTextActive]}>
            Flagged
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleBtn, activeTab === "completed" && styles.toggleBtnActive]}
          onPress={() => setActiveTab("completed")}
        >
          <Text style={[styles.toggleBtnText, activeTab === "completed" && styles.toggleBtnTextActive]}>
            Completed
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        style={styles.scroll}
        data={listData}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.section, { paddingBottom: 100 }]}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
      />

      <ComplaintDetailModal
        complaint={selectedComplaint}
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onIWillHandle={onIWillHandle}
        onMarkResolved={onMarkResolved}
        actionLoading={actionLoading}
      />
    </View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { paddingTop: 52, paddingHorizontal: 20, paddingBottom: 16, backgroundColor: c.bg },
  headerTitle: { fontSize: 26, fontWeight: "800", color: c.text },
  toggleRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  toggleBtnActive: { backgroundColor: c.primary },
  toggleBtnText: { fontSize: 14, fontWeight: "700", color: c.textSecondary },
  toggleBtnTextActive: { color: c.textOnAccent },
  scroll: { flex: 1 },
  section: { paddingHorizontal: 16 },
  flaggedCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: c.danger,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  flaggedCardResolved: { borderLeftColor: c.accent },
  flaggedCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  flaggedBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flagBadge: {
    backgroundColor: c.dangerSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  flagBadgeResolved: { backgroundColor: c.accentSoft, borderColor: c.accentBorder },
  flagBadgeText: { fontSize: 10, fontWeight: "800", color: c.danger, letterSpacing: 0.5 },
  flagBadgeTextResolved: { color: c.accent },
  hodBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: c.surfaceMuted,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: c.border,
  },
  hodBadgeText: { fontSize: 10, fontWeight: "600", color: c.textSecondary },
  flaggedTitle: { fontSize: 16, fontWeight: "800", color: c.text, marginBottom: 10 },
  assignedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  assignedText: { fontSize: 12, color: c.textSecondary, fontWeight: "500" },
  elapsedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  elapsedText: { fontSize: 13, fontWeight: "700", color: c.danger },
  elapsedTextResolved: { color: c.accent },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: c.divider, paddingTop: 10 },
  categoryTag: { fontSize: 10, fontWeight: "700", color: c.textMuted, letterSpacing: 0.5 },
  resolvedSectionHeader: { marginBottom: 12 },
  resolvedSectionLabel: { fontSize: 11, fontWeight: "800", color: c.textMuted, letterSpacing: 1 },
  completedCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: c.accent,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  completedCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  completedBadge: {
    alignSelf: "flex-start",
    backgroundColor: c.accentSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  completedBadgeText: { fontSize: 10, fontWeight: "800", color: c.accent, letterSpacing: 0.5 },
  completedTitle: { fontSize: 16, fontWeight: "800", color: c.text, marginBottom: 10 },
  resolvedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  resolvedText: { fontSize: 13, fontWeight: "700", color: c.accent },
  viewLogBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  viewLogBtnText: { fontSize: 11, fontWeight: "700", color: c.accent },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 10 },
  ratingText: { fontSize: 12, fontWeight: "700", color: c.warning, marginLeft: 4 },
  emptyCard: { backgroundColor: c.card, borderRadius: 18, padding: 32, alignItems: "center", marginTop: 8, borderWidth: 1, borderColor: c.border },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: c.textSecondary, marginBottom: 6, textAlign: "center" },
  emptySubText: { fontSize: 13, color: c.textMuted, textAlign: "center", lineHeight: 18 },
});