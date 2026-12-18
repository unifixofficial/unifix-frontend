import { getValidAccessToken } from '@/utils/secureAuth';
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { ThemeColors, useAppTheme } from "@/theme";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

const FILTER_TABS = ["All", "Pending", "Assigned", "In Progress", "Completed", "Rejected"];

const SEARCH_SUGGESTIONS = [
  { label: "Student complaints", query: "role:student" },
  { label: "Teacher complaints", query: "role:teacher" },
  { label: "HOD notified", query: "hod:yes" },
];

function formatElapsed(acceptedAt: any): string {
  if (!acceptedAt) return "N/A";
  const date = acceptedAt.toDate ? acceptedAt.toDate() : new Date(acceptedAt._seconds * 1000);
  const ms = Date.now() - date.getTime();
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatTimestamp(ts: any): string {
  if (!ts) return "N/A";
  const date = ts.toDate ? ts.toDate() : new Date(ts._seconds * 1000);
  return date.toLocaleString("en-IN");
}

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

const SCREEN_WIDTH = Dimensions.get("window").width;

function ComplaintCardSkeleton({ styles, surfaceMuted }: { styles: any; surfaceMuted: string }) {
  return (
    <View style={[styles.complaintCard, { opacity: 0.6 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
        <View style={{ height: 12, width: 120, backgroundColor: surfaceMuted, borderRadius: 6 }} />
        <View style={{ height: 20, width: 70, backgroundColor: surfaceMuted, borderRadius: 8 }} />
      </View>
      <View style={{ height: 16, width: "70%", backgroundColor: surfaceMuted, borderRadius: 6, marginBottom: 10 }} />
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
        <View style={{ height: 12, width: 100, backgroundColor: surfaceMuted, borderRadius: 6 }} />
        <View style={{ height: 12, width: 80, backgroundColor: surfaceMuted, borderRadius: 6 }} />
      </View>
      <View style={{ height: 36, backgroundColor: surfaceMuted, borderRadius: 8 }} />
    </View>
  );
}

function ImageZoom({ uri }: { uri: string }) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onUpdate((e) => { scale.value = Math.min(Math.max(savedScale.value * e.scale, 1), 4); })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= 1) {
        scale.value = withTiming(1);
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedScale.value = 1;
        savedX.value = 0;
        savedY.value = 0;
      }
    });

  const pan = Gesture.Pan()
    .minPointers(2)
    .onUpdate((e) => {
      if (scale.value > 1) {
        translateX.value = savedX.value + e.translationX;
        translateY.value = savedY.value + e.translationY;
      }
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const composed = Gesture.Simultaneous(pinch, pan);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: translateX.value }, { translateY: translateY.value }],
  }));
  const imgWidth = SCREEN_WIDTH - 40;

  return (
    <View style={[{ height: 220, borderRadius: 14, overflow: "hidden", marginTop: 8 }, { width: imgWidth }]}>
      <GestureDetector gesture={composed}>
        <Animated.View style={[animatedStyle, { width: imgWidth, height: 220 }]}>
          <Image source={{ uri }} style={{ width: imgWidth, height: 220 }} resizeMode="cover" />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
export const ComplaintDetailModal = memo(function ComplaintDetailModal({ complaint, visible, onClose, onIWillHandle, onMarkResolved, actionLoading }: {
  complaint: any;
  visible: boolean;
  onClose: () => void;
  onIWillHandle: (id: string) => void;
  onMarkResolved: (id: string) => void;
  actionLoading?: string | null;
}) {
const { colors, isDark } = useAppTheme();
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
const [imageModal, setImageModal] = useState(false);
const [rejectedByDetails, setRejectedByDetails] = useState<Record<string, any>>({});

const fetchStaffDetails = useCallback(async () => {
  if (!visible || !complaint?.rejectedBy?.length) return;
  const details: Record<string, any> = {};
  for (const r of complaint.rejectedBy) {
    if (!r.uid) continue;
    try {
const base = process.env.EXPO_PUBLIC_BASE_URL;
const token = await getValidAccessToken();
      if (!token) continue;

      const res = await fetch(`${base}/admin/user/${r.uid}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.user) details[r.uid] = data.user;
    } catch (e) {
      // console.log("Error fetching staff:", e);
    }
  }
  setRejectedByDetails(details);
}, [visible, complaint?.rejectedBy, complaint?.id]);

useEffect(() => {
  fetchStaffDetails();
}, [fetchStaffDetails]);

if (!complaint) return null;
const isFlagged = (complaint.flagged === true || complaint.flagged === 1) && !complaint.flagResolved && ["pending", "assigned", "in_progress"].includes(complaint.status);
const wasFlagged = complaint.flagged === true || complaint.flagged === 1;

const TIMELINE = [
  { key: "pending", label: "Submitted", time: complaint.createdAt },
  { key: "assigned", label: "Accepted", time: complaint.acceptedAt || complaint.assignedAt },
  { key: "in_progress", label: "In Progress", time: complaint.inProgressAt || complaint.updatedAt },
  { key: "completed", label: "Completed", time: complaint.completedAt },
];
  const STATUS_ORDER = ["pending", "assigned", "in_progress", "completed"];
  const currentIndex = STATUS_ORDER.indexOf(complaint.status);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose} style={styles.modalBackBtn}>
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Complaint Details</Text>
            <View style={{ width: 36 }} />
          </View>
          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.badgeRowModal}>
              <View style={[styles.statusPill, { backgroundColor: STATUS_BG[complaint.status] || colors.surfaceMuted }]}>
                <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[complaint.status] || colors.textSecondary }]} />
                <Text style={[styles.statusPillText, { color: STATUS_COLORS[complaint.status] || colors.textSecondary }]}>
                  {complaint.status?.replace("_", " ").toUpperCase()}
                </Text>
              </View>
              {isFlagged && (
                <View style={styles.flagPill}>
                  <Ionicons name="flag" size={11} color={colors.danger} />
                  <Text style={styles.flagPillText}>FLAGGED</Text>
                </View>
              )}
              {complaint.hodEmailSent && (
                <View style={styles.hodPill}>
                  <Ionicons name="mail" size={11} color={colors.warning} />
                  <Text style={styles.hodPillText}>HOD NOTIFIED</Text>
                </View>
              )}
            </View>

            <View style={styles.ticketBox}>
              <Text style={styles.ticketLabel}>TICKET ID</Text>
              <Text style={styles.ticketValue}>{complaint.ticketId || "N/A"}</Text>
            </View>

            {complaint.photoUrl && (
              <View style={styles.imageBox}>
                <Text style={styles.sectionLabel}>Complaint Photo</Text>
                <TouchableOpacity activeOpacity={0.9} onPress={() => setImageModal(true)}>
                  <Image source={{ uri: complaint.photoUrl }} style={styles.complaintImage} resizeMode="cover" />
                </TouchableOpacity>
                <Modal visible={imageModal} transparent animationType="fade" onRequestClose={() => setImageModal(false)}>
                  <View style={styles.fullImageWrap}>
                    <TouchableOpacity style={styles.closeZoomBtn} onPress={() => setImageModal(false)}>
                      <Ionicons name="close" size={28} color="#ffffff" />
                    </TouchableOpacity>
                    <Image source={{ uri: complaint.photoUrl }} style={styles.fullImage} resizeMode="contain" />
                  </View>
                </Modal>
              </View>
            )}

            {complaint.status !== "rejected" && (
              <View style={styles.timelineBox}>
                <Text style={styles.sectionLabel}>Progress</Text>
                {TIMELINE.map((step, index) => {
                  const isDone = index <= currentIndex;
                  const isLast = index === TIMELINE.length - 1;
                  return (
                    <View key={step.key} style={styles.timelineRow}>
                      <View style={styles.timelineLeft}>
                        <View style={[styles.timelineDot, isDone && styles.timelineDotDone]} />
                        {!isLast && <View style={[styles.timelineLine, isDone && index < currentIndex && styles.timelineLineDone]} />}
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={[styles.timelineLabel, isDone && styles.timelineLabelDone]}>{step.label}</Text>
                        {isDone && step.time && <Text style={styles.timelineTime}>{formatTimestamp(step.time)}</Text>}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>Details</Text>
            {[
              ["Category", complaint.category],
              ["Issue", complaint.subIssue || complaint.customIssue],
              ["Building", complaint.building],
              ["Room / Area", complaint.roomDetail],
              ["Description", complaint.description],
              ["Submitted By", complaint.submittedByName ? `${complaint.submittedByName} (${complaint.submittedByRole})` : "N/A"],
              ["Email", complaint.submittedByEmail],
              ["Phone", complaint.submittedByPhone],
              ["Submitted At", formatTimestamp(complaint.createdAt)],
              ["Assigned To", complaint.assignedToName || "Not assigned"],
              ["Staff Phone", complaint.assignedToPhone],
              ["Accepted At", formatTimestamp(complaint.acceptedAt)],
              ["Completed At", formatTimestamp(complaint.completedAt)],
             ["Flagged At", wasFlagged ? formatTimestamp(complaint.flaggedAt) : "Not flagged"],
              ["HOD Email Sent At", complaint.hodEmailSent ? formatTimestamp(complaint.hodEmailSentAt) : "Not sent"],
              ["Time Elapsed", complaint.acceptedAt ? formatElapsed(complaint.acceptedAt) : "N/A"],
            ].map(([label, value]) => value ? (
              <View key={label} style={styles.detailRow}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value}</Text>
              </View>
            ) : null)}

        {complaint.flagged && !complaint.flagResolved && complaint.status !== "completed" && complaint.status !== "rejected" && (
              <View style={styles.flagActionsBox}>
                <Text style={styles.sectionLabel}>Flagged Actions</Text>
                {!complaint.adminHandling ? (
              <TouchableOpacity style={styles.iwillhandleBtn}onPress={() => { onIWillHandle(complaint.id); }} disabled={actionLoading === "iwillhandle_" + complaint.id}>
                    {actionLoading === "iwillhandle_" + complaint.id ? (
                      <ActivityIndicator size="small" color={colors.textOnAccent} />
                    ) : (
                      <>
                        <Ionicons name="hand-left" size={16} color={colors.textOnAccent} />
                        <Text style={styles.iwillhandleBtnText}>I Will Handle</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.adminHandlingBadge}>
                    <Ionicons name="hand-left" size={14} color={colors.accent} />
                    <Text style={styles.adminHandlingText}>You are handling this</Text>
                  </View>
                )}
              <TouchableOpacity style={styles.resolveBtn} onPress={() => { onMarkResolved(complaint.id); }} disabled={actionLoading === "resolve_" + complaint.id}>
                  {actionLoading === "resolve_" + complaint.id ? (
                    <ActivityIndicator size="small" color={colors.textOnAccent} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={16} color={colors.textOnAccent} />
                      <Text style={styles.resolveBtnText}>Mark as Resolved</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {complaint.flagResolved && (
              <View style={styles.flagResolvedBadge}>
                <Ionicons name="checkmark-circle" size={16} color={colors.accent} />
                <Text style={styles.flagResolvedText}>Resolved by {complaint.flagResolvedBy === "admin" ? "Admin" : "Staff"}</Text>
              </View>
            )}

            {complaint.rating !== null && complaint.rating !== undefined && (
              <View style={styles.ratingBox}>
                <Text style={styles.sectionLabel}>Student Rating</Text>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map(i => (
                    <Ionicons key={i} name={i <= complaint.rating ? "star" : "star-outline"} size={20} color={i <= complaint.rating ? colors.warning : colors.border} />
                  ))}
                  <Text style={styles.ratingNum}>{complaint.rating}/5</Text>
                </View>
                {complaint.ratingComment ? <Text style={styles.ratingComment}>{`"${complaint.ratingComment}"`}</Text> : null}
                {complaint.ratedAt && <Text style={styles.ratingTime}>Rated at: {formatTimestamp(complaint.ratedAt)}</Text>}
              </View>
            )}

{complaint.rejectedBy?.length > 0 &&
  complaint.rejectedBy.some((r: any) => r.uid !== complaint.assignedTo) && (
  <View style={styles.rejectionsBox}>
    <Text style={styles.sectionLabel}>Rejection History</Text>
    {complaint.rejectedBy.map((r: any, i: number) => {
      const staffInfo = rejectedByDetails[r.uid] || {};
      return (
        <View key={i} style={[styles.rejectionRow, i < complaint.rejectedBy.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.dangerBorder, paddingBottom: 12, marginBottom: 12 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.dangerSoft, borderWidth: 1.5, borderColor: colors.dangerBorder, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: colors.danger }}>{r.name?.[0]?.toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rejectionName}>{r.name}</Text>
              {staffInfo.designation && <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 1 }}>{staffInfo.designation}</Text>}
              {r.rejectedAt && <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>{new Date(r.rejectedAt).toLocaleString("en-IN")}</Text>}
            </View>
          </View>
          {(staffInfo.email || staffInfo.phone) && (
            <View style={{ backgroundColor: colors.card, borderRadius: 8, padding: 10, marginBottom: 8, gap: 4 }}>
              {staffInfo.email && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="mail-outline" size={13} color={colors.textSecondary} />
                  <Text style={{ fontSize: 12, color: colors.text, fontWeight: "500" }}>{staffInfo.email}</Text>
                </View>
              )}
              {staffInfo.phone && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="call-outline" size={13} color={colors.textSecondary} />
                  <Text style={{ fontSize: 12, color: colors.text, fontWeight: "500" }}>{staffInfo.phone}</Text>
                </View>
              )}
            </View>
          )}
          <View style={{ backgroundColor: colors.dangerSoft, borderRadius: 8, padding: 8, borderLeftWidth: 3, borderLeftColor: colors.danger }}>
            <Text style={{ fontSize: 10, fontWeight: "700", color: colors.danger, marginBottom: 2 }}>REASON</Text>
            <Text style={styles.rejectionReason}>{r.reason}</Text>
          </View>
        </View>
      );
    })}
  </View>
)}
            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
});
interface ComplaintsScreenProps {
  allComplaints: any[];
  onIWillHandle: (id: string) => void;
  onMarkResolved: (id: string) => void;
  actionLoading?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
}

export default memo(function AdminComplaintsScreen({
  allComplaints,
  onIWillHandle,
  onMarkResolved,
  actionLoading,
  refreshing = false,
  onRefresh,
}: ComplaintsScreenProps) {
  const { colors, isDark } = useAppTheme();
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
  const [activeFilter, setActiveFilter] = useState("All");
const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
const [modalVisible, setModalVisible] = useState(false);
const selectedComplaint = allComplaints.find((c) => c.id === selectedComplaintId) ?? null;
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<any>(null);

const filteredComplaints = useMemo(() => allComplaints.filter((c) => {
  const q = searchQuery.trim().toLowerCase();
  let statusMatch = false;
  if (activeFilter === "All") statusMatch = true;
  else if (activeFilter === "Rejected") {
    statusMatch = c.status === "rejected" || (Array.isArray(c.rejectedBy) && c.rejectedBy.length > 0);
  }
  else statusMatch = c.status === activeFilter.toLowerCase().replace(/ /g, "_");

    if (!q) return statusMatch;
    if (q === "hod:yes") return statusMatch && c.hodEmailSent === true;
    if (q.startsWith("role:")) {
      const role = q.replace("role:", "").trim();
      return statusMatch && (c.submittedByRole || "").toLowerCase() === role;
    }
    const searchable = [c.submittedByName, c.submittedByEmail, c.assignedToName, c.category, c.subIssue, c.customIssue, c.description, c.location, c.roomNumber, c.floor, c.building, c.roomDetail, c.ticketId, c.submittedByRole]
      .filter(Boolean).join(" ").toLowerCase();
    return statusMatch && searchable.includes(q);
  }), [allComplaints, activeFilter, searchQuery]);

const dynamicSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SEARCH_SUGGESTIONS;
    return SEARCH_SUGGESTIONS.filter((s) => s.label.toLowerCase().includes(q) || s.query.toLowerCase().includes(q));
  }, [searchQuery]);

const openTasksCount = useMemo(() => allComplaints.filter((c) => ["pending", "assigned", "in_progress"].includes(c.status)).length, [allComplaints]);
const rejectedCount = useMemo(() => allComplaints.filter((c) => c.status === "rejected").length, [allComplaints]);

const getSuggestionIcon = useCallback((query: string) => {
    if (query.startsWith("role:")) return "person";
    if (query.startsWith("flagged:")) return "flag";
    if (query.startsWith("hod:")) return "mail";
    return "search";
  }, []);



const openComplaint = useCallback((item: any) => {
  setSelectedComplaintId(item.id);
  setModalVisible(true);
}, []);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Manage Complaints</Text>
        <Text style={styles.headerSubtitle}>Oversee and resolve campus facility issues</Text>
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

     

        <View style={styles.section}>
          <View style={styles.searchWrapper}>
            <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
              <Ionicons name="search" size={16} color={colors.textSecondary} />
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                placeholder="Search by ID, category or student name..."
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery("")} style={styles.clearBtn}>
                  <Ionicons name="close" size={14} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
            {searchFocused && (
              <View style={styles.suggestionsBox}>
                {dynamicSuggestions.map((s, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.suggestionRow, i < dynamicSuggestions.length - 1 && styles.suggestionRowBorder]}
                    onPress={() => { searchInputRef.current?.blur(); setSearchFocused(false); setSearchQuery(s.query); }}
                  >
                    <Ionicons name={getSuggestionIcon(s.query) as any} size={14} color={colors.textMuted} />
                    <Text style={styles.suggestionText}>{s.label}</Text>
                    <Ionicons name="arrow-forward" size={14} color={colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <View style={styles.openTasksCard}>
            <View>
              <Text style={styles.openTasksLabel}>OPEN TASKS</Text>
              <Text style={styles.openTasksValue}>{openTasksCount} Active</Text>
            </View>
            <Ionicons name="flash" size={28} color={colors.accent} />
          </View>

          {searchQuery.length > 0 && (
           <Text style={styles.resultCount}>{filteredComplaints.length} result{filteredComplaints.length !== 1 ? "s" : ""} for &quot;{searchQuery}&quot;</Text>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
            {FILTER_TABS.map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.filterChip, activeFilter === tab && styles.filterChipActive]}
                onPress={() => setActiveFilter(tab)}
              >
                <Text style={[styles.filterChipText, activeFilter === tab && styles.filterChipTextActive]}>{tab}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

       {refreshing ? (
            <>
              <ComplaintCardSkeleton styles={styles} surfaceMuted={colors.surfaceMuted} />
              <ComplaintCardSkeleton styles={styles} surfaceMuted={colors.surfaceMuted} />
              <ComplaintCardSkeleton styles={styles} surfaceMuted={colors.surfaceMuted} />
              <ComplaintCardSkeleton styles={styles} surfaceMuted={colors.surfaceMuted} />
            </>
          ) : filteredComplaints.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name={searchQuery ? "search-outline" : "documents-outline"} size={36} color={colors.textMuted} style={{ marginBottom: 10 }} />
              <Text style={styles.emptyTitle}>
                {searchQuery ? `No results for "${searchQuery}"` : activeFilter !== "All" ? `No ${activeFilter.toLowerCase()} complaints` : "No complaints yet"}
              </Text>
              <Text style={styles.emptySubText}>
                {searchQuery ? "Try a different search term" : "Complaints will appear here once submitted"}
              </Text>
              {searchQuery.length > 0 && (
                <TouchableOpacity style={styles.clearSearchBtn} onPress={() => setSearchQuery("")}>
                  <Text style={styles.clearSearchBtnText}>Clear Search</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            filteredComplaints.map((item) => {
              const isFlagged = item.flagged && ["pending", "assigned", "in_progress"].includes(item.status);
              const statusColor = STATUS_COLORS[item.status] || colors.textSecondary;
              const statusBg = STATUS_BG[item.status] || colors.surfaceMuted;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.complaintCard, isFlagged && styles.complaintCardFlagged]}
                  onPress={() => openComplaint(item)}
                  activeOpacity={0.85}
                >
                  <View style={styles.complaintCardTop}>
                    <Text style={styles.complaintId}>#{item.ticketId || item.id?.slice(0, 6)} · {formatTimeAgo(item.createdAt)}</Text>
                    <View style={[styles.statusChip, { backgroundColor: statusBg }]}>
                      <Text style={[styles.statusChipText, { color: statusColor }]}>
                        {isFlagged ? "FLAGGED" : item.status?.replace("_", " ").toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.complaintTitle} numberOfLines={1}>
                    {item.subIssue || item.customIssue || item.category || "Complaint"}
                  </Text>
                  <View style={styles.complaintMeta}>
                    <View style={styles.complaintMetaItem}>
                      <Ionicons name="person-outline" size={12} color={colors.textSecondary} />
                      <Text style={styles.complaintMetaText}>{item.submittedByName || "N/A"} ({item.submittedByRole || ""})</Text>
                    </View>
                    <View style={styles.complaintMetaItem}>
                      <Ionicons name="construct-outline" size={12} color={colors.textSecondary} />
                      <Text style={styles.complaintMetaText}>{item.category || "N/A"}</Text>
                    </View>
                  </View>
                  {item.assignedToName ? (
                    <View style={styles.assignedRow}>
                      <View style={styles.assignedAvatar}>
                        <Ionicons name="person" size={12} color={colors.accent} />
                      </View>
                      <View>
                        <Text style={styles.assignedLabel}>STAFF</Text>
                        <Text style={styles.assignedName}>{item.assignedToName}</Text>
                      </View>
                      <View style={styles.assignedEditBtn}>
                        <Ionicons name="create-outline" size={14} color={colors.accent} />
                      </View>
                    </View>
                  ) : (
                    <View style={styles.unassignedRow}>
                      <Text style={styles.unassignedText}>Unassigned</Text>
                      <View style={styles.assignIconBtn}>
                        <Ionicons name="person-add-outline" size={16} color={colors.textSecondary} />
                      </View>
                    </View>
                  )}
                  {item.hodEmailSent && (
                    <View style={styles.hodMiniTag}>
                      <Ionicons name="mail" size={11} color={colors.warning} />
                      <Text style={styles.hodMiniTagText}>HOD Notified</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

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

const createStyles = (c: ThemeColors, isDark: boolean) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  header: { paddingTop: 52, paddingHorizontal: 20, paddingBottom: 16, backgroundColor: c.bg },
  headerTitle: { fontSize: 24, fontWeight: "800", color: c.text, marginBottom: 2 },
  headerSubtitle: { fontSize: 13, color: c.textSecondary },
  scroll: { flex: 1 },
  section: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 12, gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: c.text, flex: 1 },
  countBadge: { backgroundColor: c.warning, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  countBadgeText: { fontSize: 11, fontWeight: "700", color: c.textOnAccent },
  staffCard: {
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
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  staffAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" },
  staffAvatarText: { fontSize: 18, fontWeight: "800", color: c.textOnAccent },
  staffInfo: { flex: 1 },
  staffName: { fontSize: 14, fontWeight: "700", color: c.text },
  staffMeta: { fontSize: 12, color: c.textSecondary, marginTop: 2 },
  staffEmail: { fontSize: 11, color: c.textMuted, marginTop: 1 },
  staffActionsCol: { gap: 8 },
  approveBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  searchWrapper: { position: "relative", marginBottom: 14, zIndex: 100 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: c.border,
    gap: 8,
  },
  searchBoxFocused: { borderColor: c.accent },
  searchInput: { flex: 1, fontSize: 13, color: c.text, fontWeight: "500" },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestionsBox: {
    position: "absolute",
    top: 54,
    left: 0,
    right: 0,
    backgroundColor: c.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
    overflow: "hidden",
  },
  suggestionRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  suggestionRowBorder: { borderBottomWidth: 1, borderBottomColor: c.divider },
  suggestionText: { flex: 1, fontSize: 13, color: c.text, fontWeight: "500" },
  openTasksCard: {
    backgroundColor: isDark ? c.card : "#1a3c2e",
    borderRadius: 16,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    borderWidth: isDark ? 1 : 0,
    borderColor: c.border,
  },
  openTasksLabel: { fontSize: 10, fontWeight: "700", color: isDark ? c.accent : "#4ade80", letterSpacing: 1, textTransform: "uppercase" },
  openTasksValue: { fontSize: 20, fontWeight: "800", color: isDark ? c.text : "#ffffff", marginTop: 4 },
  resultCount: { fontSize: 12, color: c.textSecondary, marginBottom: 10, fontWeight: "500" },
  filterRow: { marginBottom: 14 },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: c.card,
    marginRight: 8,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  filterChipActive: { backgroundColor: c.primary, borderColor: c.primary },
  filterChipText: { fontSize: 12, fontWeight: "600", color: c.textSecondary },
  filterChipTextActive: { color: c.textOnAccent },
  complaintCard: {
    backgroundColor: c.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: c.border,
  },
  complaintCardFlagged: { borderLeftColor: c.danger },
  complaintCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  complaintId: { fontSize: 12, color: c.textMuted, fontWeight: "600" },
  statusChip: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusChipText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  complaintTitle: { fontSize: 15, fontWeight: "800", color: c.text, marginBottom: 8 },
  complaintMeta: { gap: 4, marginBottom: 10 },
  complaintMetaItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  complaintMetaText: { fontSize: 12, color: c.textSecondary },
  assignedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: c.accentSoft,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  assignedAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  assignedLabel: { fontSize: 9, fontWeight: "700", color: c.textSecondary, letterSpacing: 0.5 },
  assignedName: { fontSize: 13, fontWeight: "700", color: c.text },
  assignedEditBtn: {
    marginLeft: "auto",
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: c.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  unassignedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: c.surfaceMuted,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: c.border,
  },
  unassignedText: { fontSize: 13, color: c.textMuted, fontWeight: "600" },
  assignIconBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: c.card, alignItems: "center", justifyContent: "center" },
  hodMiniTag: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 },
  hodMiniTagText: { fontSize: 11, fontWeight: "600", color: c.warning },
  emptyCard: { backgroundColor: c.card, borderRadius: 18, padding: 32, alignItems: "center", borderWidth: 1, borderColor: c.border },
  emptyTitle: { fontSize: 14, fontWeight: "700", color: c.textSecondary, marginBottom: 6, textAlign: "center" },
  emptySubText: { fontSize: 12, color: c.textMuted, textAlign: "center", lineHeight: 18 },
  clearSearchBtn: { marginTop: 14, backgroundColor: c.accentSoft, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 9, borderWidth: 1, borderColor: c.accentBorder },
  clearSearchBtnText: { fontSize: 13, fontWeight: "700", color: c.accent },
  modalContainer: { flex: 1, backgroundColor: c.bg },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 52,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: c.card,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  modalBackBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center" },
  modalTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  modalBody: { flex: 1, padding: 20 },
  badgeRowModal: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginBottom: 16 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  flagPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.dangerSoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: c.dangerBorder },
  flagPillText: { fontSize: 11, fontWeight: "700", color: c.danger },
  hodPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.warningSoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: c.warningBorder },
  hodPillText: { fontSize: 11, fontWeight: "700", color: c.warning },
  ticketBox: { backgroundColor: c.accentSoft, borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: c.accentBorder },
  ticketLabel: { fontSize: 10, fontWeight: "700", color: c.accent, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 },
  ticketValue: { fontSize: 15, fontWeight: "800", color: c.accent, fontFamily: "monospace" },
  imageBox: { marginBottom: 16 },
  sectionLabel: { fontSize: 11, fontWeight: "700", color: c.textSecondary, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10 },
  complaintImage: { width: "100%", height: 220, borderRadius: 14, marginTop: 8 },
  fullImageWrap: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center", alignItems: "center" },
  fullImage: { width: "100%", height: "85%" },
  closeZoomBtn: { position: "absolute", top: 50, right: 20, zIndex: 10, backgroundColor: "rgba(255,255,255,0.15)", width: 42, height: 42, borderRadius: 21, justifyContent: "center", alignItems: "center" },
  zoomContainer: { height: 220, borderRadius: 14, overflow: "hidden", marginTop: 8 },
  timelineBox: { backgroundColor: c.card, borderRadius: 14, padding: 16, marginBottom: 14, elevation: 1, borderWidth: 1, borderColor: c.border },
  timelineRow: { flexDirection: "row", marginBottom: 4 },
  timelineLeft: { alignItems: "center", width: 24, marginRight: 12 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.border, borderWidth: 2, borderColor: c.textMuted },
  timelineDotDone: { backgroundColor: c.accent, borderColor: c.accent },
  timelineLine: { width: 2, flex: 1, backgroundColor: c.border, marginVertical: 2 },
  timelineLineDone: { backgroundColor: c.accent },
  timelineContent: { flex: 1, paddingBottom: 16 },
  timelineLabel: { fontSize: 13, fontWeight: "600", color: c.textMuted },
  timelineLabelDone: { color: c.text },
  timelineTime: { fontSize: 11, color: c.textSecondary, marginTop: 2 },
  detailRow: { backgroundColor: c.card, borderRadius: 12, padding: 14, marginBottom: 8, elevation: 1, borderWidth: 1, borderColor: c.border },
  detailLabel: { fontSize: 11, fontWeight: "600", color: c.textMuted, textTransform: "uppercase", marginBottom: 4 },
  detailValue: { fontSize: 13, fontWeight: "600", color: c.text },
  flagActionsBox: { backgroundColor: c.warningSoft, borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: c.warningBorder },
  iwillhandleBtn: { backgroundColor: c.info, borderRadius: 10, paddingVertical: 13, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, marginBottom: 10 },
  iwillhandleBtnText: { fontSize: 14, fontWeight: "700", color: c.textOnAccent },
  resolveBtn: { backgroundColor: c.accent, borderRadius: 10, paddingVertical: 13, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  resolveBtnText: { fontSize: 14, fontWeight: "700", color: c.textOnAccent },
  adminHandlingBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.accentSoft, borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: c.accentBorder },
  adminHandlingText: { fontSize: 13, fontWeight: "600", color: c.accent },
  flagResolvedBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.accentSoft, borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: c.accentBorder },
  flagResolvedText: { fontSize: 13, fontWeight: "700", color: c.accent },
  ratingBox: { backgroundColor: c.card, borderRadius: 14, padding: 16, marginBottom: 14, elevation: 1, borderWidth: 1, borderColor: c.border },
  starsRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  ratingNum: { fontSize: 14, fontWeight: "700", color: c.text, marginLeft: 6 },
  ratingComment: { fontSize: 13, color: c.textSecondary, fontStyle: "italic", marginBottom: 4 },
  ratingTime: { fontSize: 11, color: c.textMuted },
  rejectionsBox: { backgroundColor: c.dangerSoft, borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: c.dangerBorder },
  rejectionRow: { marginBottom: 10 },
  rejectionName: { fontSize: 13, fontWeight: "700", color: c.text },
  rejectionReason: { fontSize: 12, color: c.danger, marginTop: 2 },
});
