import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { upsertComplaints } from "../../../db/complaintsDb";
import { loadUserCache } from '@/utils/cache';
import { complaintsAPI } from "../../../services/api";
import { getStudentComplaintsFromDb } from "../../../sync/syncManager";
import { ThemeColors, useAppTheme } from "@/theme";

type Complaint = {
  id: string;
  ticketId: string;
  category: string;
  subIssue: string | null;
  customIssue: string | null;
  description: string;
  building: string;
  roomDetail: string;
  status: string;
  queueStatus?: string;
  createdAt: any;
  assignedToName: string | null;
  assignedToPhone: string | null;
  photoUrl?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: any;
};

type FilterTab = "all" | "pending" | "resolved";

interface ComplaintsSectionProps {
  complaints: Complaint[];
  complaintsLoading: boolean;
  filterTab: FilterTab;
  refreshing: boolean;
  onRefresh: () => void;
  onSetFilterTab: (tab: FilterTab) => void;
  onCall: (phone: string | null, name: string | null) => void;
  bottomNavHeight: number;
  topInset: number;
onComplaintsRefreshed?: (fresh: Complaint[]) => void;
  onReportIssue?: () => void;
}
const STATUS_CONFIG: Record<
  string,
  {
    color: string;
    bg: string;
    label: string;
    dot: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  pending: {
    color: "#d97706",
    bg: "#fef3c7",
    label: "Pending",
    dot: "#d97706",
    icon: "time-outline",
  },
  assigned: {
    color: "#2563eb",
    bg: "#dbeafe",
    label: "Assigned",
    dot: "#2563eb",
    icon: "person-outline",
  },
  in_progress: {
    color: "#7c3aed",
    bg: "#ede9fe",
    label: "In Progress",
    dot: "#7c3aed",
    icon: "reload-outline",
  },
  completed: {
    color: "#16a34a",
    bg: "#dcfce7",
    label: "Completed",
    dot: "#16a34a",
    icon: "checkmark-circle",
  },
  rejected: {
    color: "#dc2626",
    bg: "#fef2f2",
    label: "Rejected",
    dot: "#dc2626",
    icon: "close-circle-outline",
  },
};

const CAT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  electrical: "flash-outline",
  plumbing: "water-outline",
  carpentry: "hammer-outline",
  cleaning: "sparkles-outline",
  technician: "desktop-outline",
  safety: "shield-outline",
  others: "clipboard-outline",
};

function formatDateShort(ts: any): string {
  if (!ts) return "—";
  let ms: number | null = null;
  if (typeof ts === "number") ms = ts * 1000;
  else if (typeof ts === "string") ms = new Date(ts).getTime();
  else if (ts?.toDate) ms = ts.toDate().getTime();
  else if (ts?._seconds) ms = ts._seconds * 1000;
  else if (ts?.seconds) ms = ts.seconds * 1000;
  if (!ms || isNaN(ms)) return "—";
  return new Date(ms).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

const renderStars = (count: number, size: number = 16, inactiveColor: string = "#e2e8f0", activeColor: string = "#f59e0b") => (
  <View style={{ flexDirection: "row", gap: 4 }}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Ionicons
        key={star}
        name={star <= count ? "star" : "star-outline"}
        size={size}
        color={star <= count ? activeColor : inactiveColor}
      />
    ))}
  </View>
);

const PROGRESS_STEPS = ["pending", "assigned", "in_progress", "completed"];
const STEP_LABELS = ["Pending", "Assigned", "In Progress", "Done"];

export default memo(function ComplaintsSection({
  complaints,
  complaintsLoading,
  filterTab,
  refreshing,
  onRefresh,
  onSetFilterTab,
  onCall,
  bottomNavHeight,
  topInset,
onComplaintsRefreshed,
  onReportIssue,
}: ComplaintsSectionProps) {
   
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const trackingStyles = useMemo(() => createTrackingStyles(colors), [colors]);
  const modalStyles = useMemo(() => createModalStyles(colors), [colors]);
  const statusConfig = useMemo(
    () => ({
      pending: {
        color: colors.warningText,
        bg: colors.warningSoft,
        label: "Pending",
        dot: colors.warning,
        icon: "time-outline" as keyof typeof Ionicons.glyphMap,
      },
      assigned: {
        color: colors.infoText,
        bg: colors.infoSoft,
        label: "Assigned",
        dot: colors.info,
        icon: "person-outline" as keyof typeof Ionicons.glyphMap,
      },
      in_progress: {
        color: colors.purple,
        bg: colors.purpleSoft,
        label: "In Progress",
        dot: colors.purple,
        icon: "reload-outline" as keyof typeof Ionicons.glyphMap,
      },
      completed: {
        color: colors.accent,
        bg: colors.accentSoft,
        label: "Completed",
        dot: colors.accent,
        icon: "checkmark-circle" as keyof typeof Ionicons.glyphMap,
      },
      rejected: {
        color: colors.danger,
        bg: colors.dangerSoft,
        label: "Rejected",
        dot: colors.danger,
        icon: "close-circle-outline" as keyof typeof Ionicons.glyphMap,
      },
    }) as Record<string, { color: string; bg: string; label: string; dot: string; icon: keyof typeof Ionicons.glyphMap }>,
    [colors],
  );

  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(
    null,
  );
  const [trackingVisible, setTrackingVisible] = useState(false);
  const [ratingComplaint, setRatingComplaint] = useState<Complaint | null>(
    null,
  );
  const [ratingVisible, setRatingVisible] = useState(false);
  const [selectedStars, setSelectedStars] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingError, setRatingError] = useState("");
const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);
  const [trackingRefreshing, setTrackingRefreshing] = useState(false);
const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeTrackingComplaintIdRef = useRef<string | null>(null);
  const inFlightPollRef = useRef<boolean>(false);

  const stopTrackingPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    inFlightPollRef.current = false;
  }, []);

  const closeTrackingModal = useCallback(() => {
    setTrackingVisible(false);
    setTrackingRefreshing(false);
    stopTrackingPolling();
    activeTrackingComplaintIdRef.current = null;
  }, [stopTrackingPolling]);

  const pollComplaint = useCallback(async (id: string) => {
    if (inFlightPollRef.current || activeTrackingComplaintIdRef.current !== id) return;
    inFlightPollRef.current = true;
    try {
      const updated = await complaintsAPI.getById(id);
      if (updated && activeTrackingComplaintIdRef.current === id) {
        await upsertComplaints([updated as any]);
        setSelectedComplaint(updated as any);
        if (onComplaintsRefreshed) {
          const cachedUser = loadUserCache();
          const fresh = await getStudentComplaintsFromDb(cachedUser?.uid ?? "");
          onComplaintsRefreshed(fresh as any);
        }
      }
    } catch {}
    finally {
      inFlightPollRef.current = false;
    }
  }, [onComplaintsRefreshed]);

  const startTrackingPolling = useCallback((complaintId: string) => {
    stopTrackingPolling();
    activeTrackingComplaintIdRef.current = complaintId;
    pollingRef.current = setInterval(() => {
      if (activeTrackingComplaintIdRef.current === complaintId) {
        pollComplaint(complaintId);
      }
    }, 8000);
  }, [stopTrackingPolling, pollComplaint]);

  const openTrackingModal = useCallback(async (complaint: Complaint) => {
    stopTrackingPolling();
    activeTrackingComplaintIdRef.current = complaint.id;
    setSelectedComplaint(null);
    setTrackingRefreshing(true);
    setTrackingVisible(true);
    try {
      const updated = await complaintsAPI.getById(complaint.id);
      if (updated && activeTrackingComplaintIdRef.current === complaint.id) {
        try {
          await upsertComplaints([updated as any]);
        } catch {}
        setSelectedComplaint(updated as any);
        if (onComplaintsRefreshed) {
          const cachedUser = loadUserCache();
          const fresh = await getStudentComplaintsFromDb(cachedUser?.uid ?? "");
          onComplaintsRefreshed(fresh as any);
        }
      }
    } catch (err: any) {
      if (activeTrackingComplaintIdRef.current === complaint.id) {
        setSelectedComplaint(complaint);
      }
    } finally {
      setTrackingRefreshing(false);
    }
    if (activeTrackingComplaintIdRef.current === complaint.id) {
      startTrackingPolling(complaint.id);
    }
  }, [onComplaintsRefreshed, pollComplaint, stopTrackingPolling, startTrackingPolling]);

  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState.match(/inactive|background/)) {
        stopTrackingPolling();
      } else if (nextState === "active" && activeTrackingComplaintIdRef.current) {
        const id = activeTrackingComplaintIdRef.current;
        pollComplaint(id);
        startTrackingPolling(id);
      }
    };
    const sub = AppState.addEventListener("change", handleAppStateChange);
    return () => {
      sub.remove();
      stopTrackingPolling();
      activeTrackingComplaintIdRef.current = null;
    };
  }, [stopTrackingPolling, startTrackingPolling, pollComplaint]);

const handleSubmitRating = useCallback(async () => {
    if (selectedStars === 0) {
      setRatingError("Please select a star rating.");
      return;
    }
    if (!ratingComplaint) return;
    setRatingLoading(true);
    setRatingError("");
    try {
      await complaintsAPI.rate(
        ratingComplaint.id,
        selectedStars,
        ratingComment.trim(),
      );
      await upsertComplaints([{
        ...ratingComplaint,
        rating: selectedStars,
        ratingComment: ratingComment.trim() || null,
      }]);
      setRatingVisible(false);
      setRatingComplaint(null);
      setSelectedStars(0);
      setRatingComment("");
      if (onComplaintsRefreshed) {
        const cachedUser = loadUserCache();
        const fresh = await getStudentComplaintsFromDb(cachedUser?.uid ?? "");
        onComplaintsRefreshed(fresh as any);
      }
    } catch (err: any) {
      setRatingError(err.message || "Failed to submit rating.");
    } finally {
      setRatingLoading(false);
    }
  }, [ratingComplaint, selectedStars, ratingComment, onComplaintsRefreshed]);

  const renderInteractiveStars = (count: number, size: number = 28) => (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          onPress={() => setSelectedStars(star)}
          activeOpacity={0.7}
        >
          <Ionicons
            name={star <= count ? "star" : "star-outline"}
            size={size}
            color={star <= count ? colors.warning : colors.border}
          />
        </TouchableOpacity>
      ))}
    </View>
  );

  const filteredComplaints = useMemo(
    () =>
      complaints.filter((c) => {
        if (filterTab === "all") return true;
        if (filterTab === "pending") return c.status === "pending";
        if (filterTab === "resolved")
          return c.status === "completed" || c.status === "rejected";
        return true;
      }),
    [complaints, filterTab],
  );

  return (
    <>
   <View style={styles.fullTab}>
        <View style={[styles.tabHeader, { paddingTop: topInset + 14 }]}>
          <Text style={styles.tabHeaderTitle}>My Complaints</Text>
        </View>
        <View style={styles.filterRow}>
          {(["all", "pending", "resolved"] as FilterTab[]).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[
                styles.filterChip,
                filterTab === tab && styles.filterChipActive,
              ]}
              onPress={() => onSetFilterTab(tab)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filterTab === tab && styles.filterChipTextActive,
                ]}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
    {complaintsLoading ? (
          <ScrollView contentContainerStyle={[styles.tabContainer, { paddingBottom: bottomNavHeight + 20 }]}>
            {[1, 2, 3].map((i) => (
              <View key={i} style={[styles.complaintCard, { opacity: 0.6 }]}>
                <View style={styles.complaintCardTop}>
                  <View style={[styles.complaintCatIcon, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ height: 16, width: "80%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                    <View style={{ height: 12, width: "60%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                    <View style={{ height: 12, width: "40%", backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                  </View>
                  <View style={[styles.complaintThumb, styles.complaintThumbEmpty, { backgroundColor: colors.surfaceAlt, borderColor: colors.surfaceAlt }]} />
                </View>
                <View style={[styles.complaintCardBottom, { borderTopColor: colors.dividerLight }]}>
                  <View style={{ height: 28, width: 80, backgroundColor: colors.surfaceAlt, borderRadius: 8 }} />
                  <View style={{ height: 13, width: 100, backgroundColor: colors.surfaceAlt, borderRadius: 6 }} />
                </View>
              </View>
            ))}
          </ScrollView>
       ) : (
          <FlatList
            data={filteredComplaints}
            keyExtractor={(item) => item.id}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews={true}
            updateCellsBatchingPeriod={50}
            contentContainerStyle={[
              styles.tabContainer,
              { paddingBottom: bottomNavHeight + 20 },
            ]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.accent]}
                tintColor={colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons
                    name="clipboard-outline"
                    size={40}
                    color={colors.accent}
                  />
                </View>
                <Text style={styles.emptyStateTitle}>No complaints found</Text>
        <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => onReportIssue?.()}
                >
                  <Text style={styles.actionBtnText}>Report an Issue</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={({ item: complaint }) => {
                const sc =
                  statusConfig[complaint.status] || statusConfig.pending;
                const issueTitle =
                  complaint.subIssue ||
                  complaint.customIssue ||
                  "Issue reported";
                const catIcon =
                  CAT_ICONS[complaint.category] || "clipboard-outline";
                const isCompleted = complaint.status === "completed";
                const resolvedByAdmin =
                  (complaint as any).flagResolvedBy === "admin";
                const hasRating = complaint.rating != null;
                const ratingDisabled =
                  (complaint as any).ratingDisabled === true || resolvedByAdmin;
                const isAssigned =
                  complaint.status === "assigned" ||
                  complaint.status === "in_progress";
                return (
                  <View key={complaint.id} style={styles.complaintCard}>
                    <View style={styles.complaintCardTop}>
                      <View style={styles.complaintCatIcon}>
                        <Ionicons name={catIcon} size={18} color={colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.complaintTitle} numberOfLines={2}>
                          {issueTitle}
                        </Text>
                   <View style={styles.complaintMetaRow}>
                          <Ionicons
                            name="location-outline"
                            size={12}
                            color={colors.textSecondary}
                          />
                          <Text style={styles.complaintMetaText} numberOfLines={1} ellipsizeMode="tail">
                            {complaint.building}
                          </Text>
                        </View>
                    {complaint.roomDetail ? (
                          <Text style={[styles.complaintMetaText, { marginLeft: 16, marginBottom: 3 }]} numberOfLines={1} ellipsizeMode="tail">
                            {complaint.roomDetail.includes(",") 
                              ? complaint.roomDetail.split(",").slice(1).join(",").trim() 
                              : complaint.roomDetail}
                          </Text>
                        ) : null} 
                        <View style={styles.complaintMetaRow}>
                          <Ionicons
                            name="calendar-outline"
                            size={12}
                            color={colors.textMuted}
                          />
                          <Text style={styles.complaintDate}>
                            {formatDateShort(complaint.createdAt)}
                          </Text>
                        </View>
                        {complaint.status === "pending" &&
                          complaint.queueStatus === "waiting_for_staff" && (
                            <View style={styles.queueBanner}>
                              <Ionicons
                                name="time-outline"
                                size={12}
                                color={colors.purple}
                                style={{ marginRight: 4 }}
                              />
                              <Text style={styles.queueBannerText}>
                                Waiting for staff to be assigned
                              </Text>
                            </View>
                          )}
                      </View>
                {complaint.photoUrl ? (
                        <TouchableOpacity onPress={() => setImageViewerUri(complaint.photoUrl!)} activeOpacity={0.85}>
                          <Image
                            source={{ uri: complaint.photoUrl }}
                            style={styles.complaintThumb}
                            resizeMode="cover"
                          />
                        </TouchableOpacity>
                      ) : (
                        <View
                          style={[
                            styles.complaintThumb,
                            styles.complaintThumbEmpty,
                          ]}
                        >
                          <Ionicons name={catIcon} size={20} color={colors.textMuted} />
                        </View>
                      )}
                    </View>
                    {isAssigned && complaint.assignedToName && (
                      <View style={styles.staffBanner}>
                        <View style={styles.staffLeft}>
                          <View style={styles.staffIconWrap}>
                            <Ionicons name="person" size={14} color={colors.info} />
                          </View>
                          <View>
                            <Text style={styles.staffLabel}>
                              Assigned Staff
                            </Text>
                            <Text style={styles.staffName}>
                              {complaint.assignedToName}
                            </Text>
                          </View>
                        </View>
                        {complaint.assignedToPhone && (
                          <TouchableOpacity
                            style={styles.staffCallBtn}
                            onPress={() =>
                              onCall(
                                complaint.assignedToPhone,
                                complaint.assignedToName,
                              )
                            }
                            hitSlop={{
                              top: 10,
                              bottom: 10,
                              left: 10,
                              right: 10,
                            }}
                          >
                            <Ionicons name="call" size={16} color={colors.white} />
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                    {isCompleted &&
                      (complaint as any).flagResolvedBy === "admin" && (
                        <View style={styles.adminResolvedBadge}>
                          <Ionicons
                            name="shield-checkmark"
                            size={13}
                            color={colors.purple}
                            style={{ marginRight: 5 }}
                          />
                          <Text style={styles.adminResolvedText}>
                            Resolved by Admin
                          </Text>
                        </View>
                      )}
                    {isCompleted && hasRating && !resolvedByAdmin && (
                      <View style={styles.ratingDisplayRow}>
                        {renderStars(complaint.rating!, 16, colors.border, colors.warning)}
                        <Text style={styles.ratingDisplayText}>
                          You rated {complaint.rating}/5
                        </Text>
                      </View>
                    )}
                    <View style={styles.complaintCardBottom}>
                      <View
                        style={[styles.statusBadge, { backgroundColor: sc.bg }]}
                      >
                        <View
                          style={[
                            styles.statusDot,
                            { backgroundColor: sc.dot },
                          ]}
                        />
                        <Text
                          style={[styles.statusBadgeText, { color: sc.color }]}
                        >
                          {sc.label}
                        </Text>
                      </View>
                      <View
                        style={{
                          flexDirection: "row",
                          gap: 10,
                          alignItems: "center",
                        }}
                      >
                        {isCompleted && !hasRating && !ratingDisabled && (
                          <TouchableOpacity
                            style={styles.rateBtn}
                            onPress={() => {
                              setRatingComplaint(complaint);
                              setSelectedStars(0);
                              setRatingComment("");
                              setRatingError("");
                              setRatingVisible(true);
                            }}
                          >
                            <Ionicons
                              name="star-outline"
                              size={12}
                              color={colors.warningText}
                              style={{ marginRight: 4 }}
                            />
                            <Text style={styles.rateBtnText}>Rate</Text>
                          </TouchableOpacity>
                        )}
       <TouchableOpacity
                          style={styles.trackBtn}
                          onPress={() => openTrackingModal(complaint)}
                          activeOpacity={0.85}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Text style={styles.trackBtnText}>View Tracking</Text>
                          <Ionicons
                            name="arrow-forward"
                            size={13}
                            color={colors.accent}
                            style={{ marginLeft: 4 }}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
       }}
          />
        )}
      </View>

<Modal visible={!!imageViewerUri} animationType="slide" onRequestClose={() => setImageViewerUri(null)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <TouchableOpacity style={{ position: "absolute", top: 52, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" }} onPress={() => setImageViewerUri(null)}>
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          {imageViewerUri && (
            <Image source={{ uri: imageViewerUri }} style={{ flex: 1, width: "100%" }} resizeMode="contain" />
          )}
        </View>
      </Modal>
{trackingVisible && <Modal
  visible={trackingVisible}
  animationType="slide"
  transparent
  onRequestClose={closeTrackingModal}
  onShow={() => {}}
>
        <View style={modalStyles.overlay}>
          <View style={modalStyles.sheet}>
            <View style={modalStyles.sheetHeader}>
              <Text style={modalStyles.sheetTitle}>Track Complaint</Text>
              <TouchableOpacity onPress={closeTrackingModal}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

        {trackingRefreshing ? (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 }}>
    <ActivityIndicator size="large" color={colors.accent} />
    <Text style={{ marginTop: 12, fontSize: 14, color: colors.textSecondary, fontWeight: '600' }}>
      Fetching latest status...
    </Text>
  </View>
) : (selectedComplaint && 
              (() => {
                const sc =
                  statusConfig[selectedComplaint.status] ||
                  statusConfig.pending;
                const catIcon =
                  CAT_ICONS[selectedComplaint.category] || "clipboard-outline";
                const currentIdx = PROGRESS_STEPS.indexOf(
                  selectedComplaint.status,
                );
                const isRejected = selectedComplaint.status === "rejected";
                return (
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 8 }}
                  >
                    {/* Header */}
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 20,
                      }}
                    >
                      <View
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 12,
                          backgroundColor: colors.accentSoft,
                          borderWidth: 1.5,
                          borderColor: colors.accentBorder,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Ionicons name={catIcon} size={22} color={colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "800",
                            color: colors.text,
                          }}
                          numberOfLines={2}
                        >
                          {selectedComplaint.subIssue ||
                            selectedComplaint.customIssue ||
                            "Issue reported"}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            color: colors.textSecondary,
                            marginTop: 2,
                            textTransform: "capitalize",
                          }}
                        >
                          {selectedComplaint.category}
                        </Text>
                      </View>
                      <View
                        style={{
                          borderRadius: 8,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          backgroundColor: sc.bg,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Ionicons name={sc.icon} size={12} color={sc.color} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: sc.color,
                          }}
                        >
                          {sc.label}
                        </Text>
                      </View>
                    </View>

                    {/* Info rows */}
                    <View style={{ marginBottom: 20 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          paddingVertical: 10,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            color: colors.textMuted,
                            fontWeight: "600",
                          }}
                        >
                          Ticket ID
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "700",
                            color: colors.accent,
                          }}
                        >
                          {selectedComplaint.ticketId}
                        </Text>
                      </View>
                      <View style={{ height: 1, backgroundColor: colors.dividerLight }} />
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          paddingVertical: 10,
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            color: colors.textMuted,
                            fontWeight: "600",
                            flexShrink: 0,
                          }}
                        >
                          Location
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "600",
                            color: colors.text,
                            maxWidth: "65%",
                            textAlign: "right",
                          }}
                        >
                          {[
                            selectedComplaint.building,
                            selectedComplaint.roomDetail,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </Text>
                      </View>
                      <View style={{ height: 1, backgroundColor: colors.dividerLight }} />
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          paddingVertical: 10,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            color: colors.textMuted,
                            fontWeight: "600",
                          }}
                        >
                          Submitted
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "600",
                            color: colors.text,
                          }}
                        >
                          {formatDateShort(selectedComplaint.createdAt)}
                        </Text>
                      </View>
                    </View>

                    <View style={trackingStyles.progressTracker}>
                      <View style={trackingStyles.progressRow}>
                        {PROGRESS_STEPS.map((step, i) => {
                          const isStepActive = i <= currentIdx && !isRejected;
                          return (
                            <View
                              key={step}
                              style={trackingStyles.progressStepWrap}
                            >
                              <View style={trackingStyles.progressDotCol}>
                                <View
                                  style={[
                                    trackingStyles.progressDot,
                                    isStepActive &&
                                      trackingStyles.progressDotActive,
                                  ]}
                                />
                                <Text
                                  style={[
                                    trackingStyles.progressLabel,
                                    isStepActive &&
                                      trackingStyles.progressLabelActive,
                                  ]}
                                >
                                  {STEP_LABELS[i]}
                                </Text>
                              </View>
                              {i < 3 && (
                                <View
                                  style={[
                                    trackingStyles.progressLine,
                                    i < currentIdx &&
                                      !isRejected &&
                                      trackingStyles.progressLineActive,
                                  ]}
                                />
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>

                    {/* Assigned staff */}
                    {selectedComplaint.assignedToName && (
                      <View style={modalStyles.staffBanner}>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <View style={modalStyles.staffIcon}>
                            <Ionicons name="person" size={14} color={colors.info} />
                          </View>
                          <View>
                            <Text style={modalStyles.staffLabel}>
                              Assigned Staff
                            </Text>
                            <Text style={modalStyles.staffName}>
                              {selectedComplaint.assignedToName}
                            </Text>
                          </View>
                        </View>
                        {selectedComplaint.assignedToPhone && (
                          <TouchableOpacity
                            style={modalStyles.callBtn}
                            onPress={() =>
                              onCall(
                                selectedComplaint.assignedToPhone,
                                selectedComplaint.assignedToName,
                              )
                            }
                          >
                            <Ionicons name="call" size={16} color={colors.white} />
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {/* Rating display */}
                    {selectedComplaint.rating != null && (
                      <View style={{ marginBottom: 16 }}>
                        <Text style={modalStyles.metaLabel}>Your Rating</Text>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                            marginTop: 4,
                          }}
                        >
                          {renderStars(selectedComplaint.rating, 18, colors.border, colors.warning)}
                          <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                            {selectedComplaint.rating}/5
                          </Text>
                        </View>
                        {selectedComplaint.ratingComment ? (
                          <Text
                            style={{
                              fontSize: 13,
                              color: colors.textSecondary,
                              marginTop: 4,
                            }}
                          >
                            &ldquo;{selectedComplaint.ratingComment}&rdquo;
                          </Text>
                        ) : null}
                      </View>
                    )}

                    {/* Close button */}
                    <TouchableOpacity
                      style={{
                        backgroundColor: colors.accent,
                        borderRadius: 14,
                        paddingVertical: 16,
                        alignItems: "center",
                        marginTop: 8,
                      }}
                onPress={closeTrackingModal}
                    >
                      <Text
                        style={{
                          color: colors.white,
                          fontSize: 16,
                          fontWeight: "700",
                        }}
                      >
                        Close
                      </Text>
                    </TouchableOpacity>
                  </ScrollView>
                );
      })())}
          </View>
        </View>
      </Modal>}

      {/* Rating Modal */}
{ratingVisible && <Modal
        visible={ratingVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRatingVisible(false)}
      >
        <View style={modalStyles.overlay}>
          <View style={modalStyles.sheet}>
            <View style={modalStyles.sheetHeader}>
              <Text style={modalStyles.sheetTitle}>Rate Service</Text>
              <TouchableOpacity onPress={() => setRatingVisible(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 14, color: colors.textSecondary, marginBottom: 20 }}>
              How satisfied are you with how this complaint was handled?
            </Text>
            <View style={{ alignItems: "center", marginBottom: 24 }}>
              {renderInteractiveStars(selectedStars, 36)}
            </View>
            <TextInput
              style={modalStyles.ratingInput}
              placeholder="Add a comment (optional)"
              placeholderTextColor={colors.textMuted}
              value={ratingComment}
              onChangeText={setRatingComment}
              multiline
              numberOfLines={3}
            />
            {ratingError ? (
              <Text style={{ color: colors.danger, fontSize: 13, marginBottom: 8 }}>
                {ratingError}
              </Text>
            ) : null}
            <TouchableOpacity
              style={[modalStyles.submitBtn, ratingLoading && { opacity: 0.7 }]}
              onPress={handleSubmitRating}
              disabled={ratingLoading}
            >
              {ratingLoading ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={modalStyles.submitBtnText}>Submit Rating</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
 </Modal>}
    </>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  fullTab: { flex: 1, backgroundColor: c.bg },
tabHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: c.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  tabHeaderTitle: { fontSize: 17, fontWeight: "800", color: c.text },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    backgroundColor: c.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: c.surfaceAlt,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  filterChipActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  filterChipText: { fontSize: 13, color: c.textSecondary, fontWeight: "600" },
  filterChipTextActive: { color: c.accent, fontWeight: "700" },
  tabLoader: { flex: 1, justifyContent: "center", alignItems: "center" },
  tabContainer: { padding: 16, gap: 12 },
  emptyState: { alignItems: "center", paddingTop: 60, paddingBottom: 20 },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: c.text,
    marginBottom: 6,
  },
  emptyStateSub: {
    fontSize: 13,
    color: c.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  actionBtn: {
    backgroundColor: c.accent,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 28,
    marginTop: 8,
  },
  actionBtnText: { color: c.white, fontSize: 14, fontWeight: "700" },
  complaintCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  complaintCardTop: { flexDirection: "row", gap: 12, marginBottom: 14 },
  complaintCatIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  complaintTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: c.text,
    marginBottom: 6,
    lineHeight: 22,
  },
  complaintMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 3,
  },
  complaintMetaText: { fontSize: 12, color: c.textSecondary },
  complaintDate: { fontSize: 12, color: c.textMuted },
  complaintThumb: { width: 72, height: 72, borderRadius: 10 },
  complaintThumbEmpty: {
    backgroundColor: c.surfaceAlt,
    borderWidth: 1.5,
    borderColor: c.border,
    alignItems: "center",
    justifyContent: "center",
  },
  queueBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.purpleSoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 4,
    alignSelf: "flex-start",
  },
  queueBannerText: { fontSize: 11, color: c.purple, fontWeight: "600" },
  staffBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: c.infoSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: c.infoBorder,
  },
  staffLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  staffIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.infoBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  staffLabel: {
    fontSize: 11,
    color: c.textSecondary,
    fontWeight: "600",
    marginBottom: 2,
  },
  staffName: { fontSize: 13, color: c.infoText, fontWeight: "700" },
  staffCallBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  complaintCardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: c.dividerLight,
    paddingTop: 12,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 12, fontWeight: "700" },
  ratingDisplayRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  ratingDisplayText: { fontSize: 12, color: c.textSecondary, fontWeight: "500" },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.warningSoft,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: c.warningBorder,
  },
  rateBtnText: { fontSize: 12, fontWeight: "700", color: c.warningText },
  trackBtn: { flexDirection: "row", alignItems: "center" },
  trackBtnText: { fontSize: 13, color: c.accent, fontWeight: "600" },
  adminResolvedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.purpleSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: "flex-start",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: c.purple,
  },
  adminResolvedText: { fontSize: 12, fontWeight: "700", color: c.purple },
});

const createTrackingStyles = (c: ThemeColors) => StyleSheet.create({
  progressTracker: { marginBottom: 20 },
  progressRow: { flexDirection: "row", alignItems: "flex-start" },
  progressStepWrap: { flexDirection: "row", alignItems: "center", flex: 1 },
  progressDotCol: { alignItems: "center", gap: 6 },
  progressDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: c.border,
    borderWidth: 2,
    borderColor: c.border,
  },
  progressDotActive: { backgroundColor: c.accent, borderColor: c.accent },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: c.border,
    marginBottom: 20,
  },
  progressLineActive: { backgroundColor: c.accent },
  progressLabel: {
    fontSize: 10,
    color: c.textMuted,
    fontWeight: "600",
    textAlign: "center",
  },
  progressLabelActive: { color: c.accent, fontWeight: "700" },
});

const createModalStyles = (c: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: c.modalBackdrop,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: c.modalBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: "88%",
    borderTopWidth: 1,
    borderColor: c.border,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  metaLabel: {
    fontSize: 12,
    color: c.textMuted,
    fontWeight: "600",
    marginBottom: 2,
    textTransform: "uppercase",
  },
  metaValue: {
    fontSize: 15,
    fontWeight: "600",
    color: c.text,
    marginBottom: 14,
  },
  staffBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: c.infoSoft,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.infoBorder,
  },
  staffIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.infoBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  staffLabel: { fontSize: 11, color: c.textSecondary, fontWeight: "600" },
  staffName: { fontSize: 13, color: c.infoText, fontWeight: "700" },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  ratingInput: {
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    backgroundColor: c.inputBg,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: c.text,
    minHeight: 80,
    textAlignVertical: "top",
    marginBottom: 16,
  },
  submitBtn: {
    backgroundColor: c.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitBtnText: { color: c.white, fontSize: 15, fontWeight: "700" },
});
