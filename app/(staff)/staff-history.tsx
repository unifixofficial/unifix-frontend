import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThemeColors, useAppTheme } from "@/theme";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PanResponder,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { complaintsAPI } from "../../services/api";

const { width: SW, height: SH } = Dimensions.get("window");

const CAT_ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  electrical: "flash-outline",
  plumbing: "water-outline",
  carpentry: "hammer-outline",
  cleaning: "sparkles-outline",
  technician: "desktop-outline",
  safety: "shield-outline",
  others: "clipboard-outline",
};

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
  submittedByName: string;
  submittedByEmail: string;
  submittedByRole: string;
  submittedByPhone?: string;
  photoUrl?: string | null;
  createdAt: any;
  assignedTo?: string;
  assignedToName?: string;
  rejectedBy?: {
    uid: string;
    name: string;
    reason: string;
    rejectedAt: string;
  }[];
  assignableTo?: string[];
};

function ImageViewer({
  uri,
  visible,
  onClose,
}: {
  uri: string;
  visible: boolean;
  onClose: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const lastScale = useRef(1);
  const lastX = useRef(0);
  const lastY = useRef(0);
  const initialDistance = useRef(0);
  const reset = () => {
    lastScale.current = 1;
    lastX.current = 0;
    lastY.current = 0;
    scale.setValue(1);
    translateX.setValue(0);
    translateY.setValue(0);
  };
  useEffect(() => {
    if (visible) reset();
  }, [visible]);
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (_, gs) => {
        if (gs.numberActiveTouches === 2) initialDistance.current = 0;
      },
      onPanResponderMove: (e, gs) => {
        const touches = e.nativeEvent.touches;
        if (touches.length === 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (initialDistance.current === 0) {
            initialDistance.current = dist;
            return;
          }
          scale.setValue(
            Math.max(
              1,
              Math.min(5, lastScale.current * (dist / initialDistance.current)),
            ),
          );
        } else if (touches.length === 1 && lastScale.current > 1) {
          translateX.setValue(lastX.current + gs.dx);
          translateY.setValue(lastY.current + gs.dy);
        }
      },
      onPanResponderRelease: () => {
        lastScale.current = (scale as any)._value;
        lastX.current = (translateX as any)._value;
        lastY.current = (translateY as any)._value;
        if (lastScale.current <= 1) reset();
      },
    }),
  ).current;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={iv.overlay}>
        <TouchableOpacity style={iv.closeBtn} onPress={onClose}>
          <Ionicons name="close" size={20} color="#fff" />
        </TouchableOpacity>
        <Animated.View
          style={{ transform: [{ scale }, { translateX }, { translateY }] }}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => {
              if (lastScale.current <= 1) onClose();
            }}
            onLongPress={reset}
          >
            <Image source={{ uri }} style={iv.image} resizeMode="contain" />
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const iv = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    position: "absolute",
    top: 52,
    right: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: SW, height: SH },
});

type StaffHistoryProps = {
  allComplaints: Complaint[];
  staffUid: string | null;
  refreshing: boolean;
  onRefresh: () => void;
};

export default memo(function StaffHistoryScreen({
  allComplaints,
  staffUid,
  refreshing,
  onRefresh,
}: StaffHistoryProps) {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const STATUS_CONFIG = useMemo<Record<string, { label: string; color: string; bg: string }>>(() => ({
    pending: { label: "New", color: colors.warning, bg: colors.warningSoft },
    assigned: { label: "Assigned", color: colors.info, bg: colors.infoSoft },
    in_progress: { label: "In Progress", color: colors.purple, bg: colors.purpleSoft },
    completed: { label: "Completed", color: colors.accent, bg: colors.accentSoft },
    rejected: { label: "Rejected", color: colors.danger, bg: colors.dangerSoft },
  }), [colors]);

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [rejectVisible, setRejectVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);

  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<any>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const showToast = useCallback((
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastAnim.setValue(0);
    Animated.spring(toastAnim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 80,
      friction: 10,
    }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => setToast(null));
    }, 3000);
  }, [toastAnim]);




  const handleCall = useCallback((phone?: string) => {
    if (!phone?.trim()) {
      showToast("No phone number available.", "info");
      return;
    }
    Linking.openURL(`tel:${phone.trim()}`);
  }, [showToast]);

  const handleAccept = useCallback(async (complaintId: string) => {
    setActionLoading(complaintId);
    try {
      await complaintsAPI.accept(complaintId);
      showToast("Task accepted!", "success");
      setDetailVisible(false);
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [showToast]);

  const openRejectModal = useCallback((complaintId: string) => {
    setRejectTarget(complaintId);
    setRejectReason("");
    setDetailVisible(false);
    setRejectVisible(true);
  }, []);

  const handleReject = useCallback(async () => {
    if (!rejectReason.trim()) {
      showToast("Please enter a rejection reason.", "error");
      return;
    }
    if (!rejectTarget) return;
    setActionLoading(rejectTarget);
    try {
      await complaintsAPI.reject(rejectTarget, rejectReason.trim());
      showToast("Rejected.", "info");
      setRejectVisible(false);
      setRejectTarget(null);
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [rejectReason, rejectTarget, showToast]);

  const handleUpdateStatus = useCallback(async (complaintId: string, status: string) => {
    setActionLoading(complaintId);
    try {
      await complaintsAPI.updateStatus(complaintId, status);
      showToast("Status updated!", "success");
      setDetailVisible(false);
    } catch (err: any) {
      showToast(err.message || "Failed.", "error");
    } finally {
      setActionLoading(null);
    }
  }, [showToast]);

  const uid = staffUid ?? "";
  const completed = useMemo(() => allComplaints.filter(
    (c) => c.status === "completed" && c.assignedTo === uid,
  ), [allComplaints, uid]);
  const rejected = useMemo(() => allComplaints.filter(
    (c) =>
      Array.isArray(c.rejectedBy) && c.rejectedBy.some((r) => r.uid === uid),
  ), [allComplaints, uid]);

  const bottomNavHeight = useMemo(() => 60 + insets.bottom, [insets.bottom]);

  const renderTaskCard = (c: Complaint) => {
    const sc = STATUS_CONFIG[c.status] || STATUS_CONFIG.pending;
    const catIconName = CAT_ICON_MAP[c.category] || "clipboard-outline";
    const catLabel = c.category.charAt(0).toUpperCase() + c.category.slice(1);
    const title = c.subIssue || c.customIssue || "Issue";
    const location = c.building || "Campus";
    return (
      <View key={c.id} style={s.taskCard}>
        {c.photoUrl ? (
          <TouchableOpacity
            onPress={() => setImageViewerUri(c.photoUrl!)}
            activeOpacity={0.9}
            style={{ position: "relative" }}
          >
            <Image
              source={{ uri: c.photoUrl }}
              style={s.taskPhoto}
              resizeMode="cover"
            />
            <View style={[s.urgentBadge, { backgroundColor: sc.color }]}>
              <Text style={s.urgentBadgeText}>{sc.label.toUpperCase()}</Text>
            </View>
          </TouchableOpacity>
        ) : null}
        <View style={s.taskBody}>
          {!c.photoUrl && (
            <View style={[s.statusBadgeTop, { backgroundColor: sc.bg }]}>
              <Text style={[s.statusBadgeTopText, { color: sc.color }]}>
                {sc.label}
              </Text>
            </View>
          )}
          <Text style={s.taskTitle} numberOfLines={2}>
            {title}
          </Text>
          <View style={s.taskCatBadge}>
            <Ionicons name={catIconName} size={12} color={colors.accent} />
            <Text style={s.taskCatText}>{catLabel.toUpperCase()}</Text>
          </View>
          <View style={s.taskLocationRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={s.taskLocationText} numberOfLines={1}>
              {location}
            </Text>
          </View>
          <View style={s.taskReporterRow}>
            <View style={s.taskReporterAvatar}>
              <Text style={s.taskReporterAvatarText}>
                {c.submittedByName?.[0]?.toUpperCase()}
              </Text>
            </View>
            <Text style={s.taskReporterName}>
              Reporter: {c.submittedByName}
            </Text>
          </View>
          {c.status === "completed" && (c as any).rating != null && (
            <View style={s.taskRatingRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Ionicons
                  key={star}
                  name={star <= (c as any).rating ? "star" : "star-outline"}
                  size={14}
                  color={star <= (c as any).rating ? colors.warning : colors.border}
                />
              ))}
              <Text style={s.taskRatingText}>
                {(c as any).rating}/5, rated by reporter
              </Text>
            </View>
          )}
          <View style={s.taskBtnRow}>
            {(c.status === "completed" || c.status === "rejected") && (
              <TouchableOpacity
                style={[s.detailBtn, { flex: 1 }]}
                onPress={() => {
                  setSelectedComplaint(c);
                  setDetailVisible(true);
                }}
              >
                <Text style={s.detailBtnText}>View Details</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  };

  const renderRejectedCard = (c: Complaint) => {
    const catIconName = CAT_ICON_MAP[c.category] || "clipboard-outline";
    const catLabel = c.category.charAt(0).toUpperCase() + c.category.slice(1);
    const title = c.subIssue || c.customIssue || "Issue";
    const myRejection = Array.isArray(c.rejectedBy)
      ? c.rejectedBy.find((r) => r.uid === uid)
      : null;
    return (
      <View key={c.id} style={s.taskCard}>
        {c.photoUrl ? (
          <TouchableOpacity
            onPress={() => setImageViewerUri(c.photoUrl!)}
            activeOpacity={0.9}
          >
            <Image
              source={{ uri: c.photoUrl }}
              style={s.taskPhoto}
              resizeMode="cover"
            />
            <View style={[s.urgentBadge, { backgroundColor: colors.danger }]}>
              <Text style={s.urgentBadgeText}>REJECTED</Text>
            </View>
          </TouchableOpacity>
        ) : null}
        <View style={s.taskBody}>
          {!c.photoUrl && (
            <View style={[s.statusBadgeTop, { backgroundColor: colors.dangerSoft }]}>
              <Text style={[s.statusBadgeTopText, { color: colors.danger }]}>
                Rejected by You
              </Text>
            </View>
          )}
          <Text style={s.taskTitle} numberOfLines={2}>
            {title}
          </Text>
          <View style={s.taskCatBadge}>
            <Ionicons name={catIconName} size={12} color={colors.accent} />
            <Text style={s.taskCatText}>{catLabel.toUpperCase()}</Text>
          </View>
          <View style={s.taskLocationRow}>
            <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
            <Text style={s.taskLocationText} numberOfLines={1}>
              {c.building || "Campus"}
            </Text>
          </View>
          <View style={s.taskReporterRow}>
            <View style={s.taskReporterAvatar}>
              <Text style={s.taskReporterAvatarText}>
                {c.submittedByName?.[0]?.toUpperCase()}
              </Text>
            </View>
            <Text style={s.taskReporterName}>
              Reporter: {c.submittedByName}
            </Text>
          </View>
          {myRejection?.reason ? (
            <View style={s.rejectedReasonBox}>
              <Text style={s.rejectedReasonLabel}>Your reason:</Text>
              <Text style={s.rejectedReasonText}>{myRejection.reason}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={[s.detailBtn, { marginTop: 10 }]}
            onPress={() => {
              setSelectedComplaint(c);
              setDetailVisible(true);
            }}
          >
            <Text style={s.detailBtnText}>View Details</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.card} />

        <ScrollView
          style={s.tabScroll}
          contentContainerStyle={[
            s.tabContainer,
            { paddingBottom: bottomNavHeight + 20 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          }
        >
       <View style={s.subHeader}>
  <Text style={s.subHeaderTitle}>History</Text>
</View>
          <View style={s.historyStats}>
            <View style={s.historyItem}>
              <Text style={[s.historyNum, { color: colors.accent }]}>
                {completed.length}
              </Text>
              <Text style={s.historyLabel}>Completed</Text>
            </View>
            <View style={s.historyDivider} />
            <View style={s.historyItem}>
              <Text style={[s.historyNum, { color: colors.danger }]}>
                {rejected.length}
              </Text>
              <Text style={s.historyLabel}>Rejected</Text>
            </View>
          </View>
      {refreshing ? (
            <>
           <View style={[s.taskCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ height: 24, width: 90, backgroundColor: colors.accentSoft, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 18, width: "65%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 22, width: 100, backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 38, width: "100%", backgroundColor: colors.surfaceMuted, borderRadius: 10 }} />
              </View>
              <View style={[s.taskCard, { opacity: 0.6, padding: 16 }]}>
                <View style={{ height: 24, width: 90, backgroundColor: colors.accentSoft, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 18, width: "65%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 22, width: 100, backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 13, width: "45%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 12 }} />
                <View style={{ height: 13, width: "40%", backgroundColor: colors.surfaceMuted, borderRadius: 6, marginBottom: 14 }} />
                <View style={{ height: 38, width: "100%", backgroundColor: colors.surfaceMuted, borderRadius: 10 }} />
              </View>
            </>
          ) : completed.length === 0 && rejected.length === 0 ? (
            <View style={s.emptyState}>
              <View style={s.emptyIconWrap}>
                <Ionicons name="time-outline" size={36} color={colors.textMuted} />
              </View>
              <Text style={s.emptyText}>No history yet</Text>
            </View>
          ) : null}
          {!refreshing && completed.length > 0 && (
            <>
              <View style={s.historySection}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={colors.accent}
                  style={{ marginRight: 6 }}
                />
                <Text style={s.historySectionTitle}>Completed</Text>
              </View>
              {completed.map((c) => renderTaskCard(c))}
            </>
          )}
         {!refreshing && rejected.length > 0 && (
            <>
              <View style={s.historySection}>
                <Ionicons
                  name="close-circle"
                  size={14}
                  color={colors.danger}
                  style={{ marginRight: 6 }}
                />
                <Text style={[s.historySectionTitle, { color: colors.danger }]}>
                  Rejected by You
                </Text>
              </View>
              {rejected.map((c) => renderRejectedCard(c))}
            </>
          )}
        </ScrollView>

        <Modal
          visible={detailVisible}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setDetailVisible(false)}
        >
          <View style={s.modalRoot}>
            <View style={s.modalTopBar}>
              <TouchableOpacity
                onPress={() => setDetailVisible(false)}
                style={s.modalBackBtn}
              >
                <Ionicons name="arrow-back" size={18} color={colors.text} />
              </TouchableOpacity>
              <Text style={s.modalTopTitle}>Task Details</Text>
              <View style={{ width: 36 }} />
            </View>
            {selectedComplaint && (
              <ScrollView contentContainerStyle={s.modalContent}>
                {selectedComplaint.photoUrl ? (
                  <TouchableOpacity
                    onPress={() =>
                      setImageViewerUri(selectedComplaint.photoUrl!)
                    }
                    activeOpacity={0.9}
                  >
                    <Image
                      source={{ uri: selectedComplaint.photoUrl }}
                      style={s.modalPhoto}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : null}
                <Text style={s.modalIssueTitle}>
                  {selectedComplaint.subIssue ||
                    selectedComplaint.customIssue ||
                    "Issue"}
                </Text>
                <View
                  style={[
                    s.statusPill,
                    {
                      backgroundColor: (
                        STATUS_CONFIG[selectedComplaint.status] ||
                        STATUS_CONFIG.pending
                      ).bg,
                      alignSelf: "flex-start",
                      marginBottom: 16,
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.statusPillText,
                      {
                        color: (
                          STATUS_CONFIG[selectedComplaint.status] ||
                          STATUS_CONFIG.pending
                        ).color,
                      },
                    ]}
                  >
                    {
                      (
                        STATUS_CONFIG[selectedComplaint.status] ||
                        STATUS_CONFIG.pending
                      ).label
                    }
                  </Text>
                </View>
                <Text style={s.modalSectionLabel}>REPORTER</Text>
                <View style={s.reporterCard}>
                  <View style={s.reporterAvatar}>
                    <Text style={s.reporterAvatarText}>
                      {selectedComplaint.submittedByName?.[0]?.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.reporterName}>
                      {selectedComplaint.submittedByName}
                    </Text>
                    {selectedComplaint.submittedByPhone ? (
                      <Text style={s.reporterPhone}>
                        {selectedComplaint.submittedByPhone}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={s.callBtn}
                    onPress={() =>
                      handleCall(selectedComplaint.submittedByPhone)
                    }
                  >
                    <Ionicons name="call-outline" size={20} color={colors.accent} />
                  </TouchableOpacity>
                </View>
                <Text style={s.modalSectionLabel}>LOCATION</Text>
                <View style={s.locationCard}>
                  <View style={s.locationCardIcon}>
                    <Ionicons
                      name="location-outline"
                      size={20}
                      color={colors.accent}
                    />
                  </View>
                  <View>
                    <Text style={s.locationCardMain}>
                      {selectedComplaint.building || "Campus"}
                    </Text>
                    <Text style={s.locationCardSub}>
                      {selectedComplaint.roomDetail || "—"}
                    </Text>
                  </View>
                </View>
                {selectedComplaint.description ? (
                  <>
                    <Text style={s.modalSectionLabel}>DESCRIPTION</Text>
                    <View style={s.descCard}>
                      <Text style={s.descText}>
                        {selectedComplaint.description}
                      </Text>
                    </View>
                  </>
                ) : null}
                <View style={s.modalActions}>
                  {(selectedComplaint.status === "completed" ||
                    selectedComplaint.status === "rejected") && (
                    <View style={s.resolvedBanner}>
                      <Text style={s.resolvedBannerText}>
                        {selectedComplaint.status === "completed"
                          ? (selectedComplaint as any).flagResolvedBy ===
                            "admin"
                            ? "Resolved by Admin"
                            : "Task completed"
                          : "Task rejected"}
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </Modal>

        <Modal
          visible={rejectVisible}
          animationType="fade"
          transparent
          onRequestClose={() => setRejectVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={s.sheetOverlay}
          >
            <View style={[s.sheet, { paddingBottom: insets.bottom + 24 }]}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Reject Complaint</Text>
              <Text style={s.sheetSub}>
                Please provide a reason for rejection
              </Text>
              <TextInput
                style={s.sheetInput}
                placeholder="Enter reason here..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                value={rejectReason}
                onChangeText={setRejectReason}
                textAlignVertical="top"
              />
              <View style={s.sheetBtnRow}>
                <TouchableOpacity
                  style={s.sheetCancelBtn}
                  onPress={() => {
                    setRejectVisible(false);
                    setDetailVisible(true);
                  }}
                >
                  <Text style={s.sheetCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    s.sheetRejectBtn,
                    !!actionLoading && { opacity: 0.55 },
                  ]}
                  onPress={handleReject}
                  disabled={!!actionLoading}
                >
                  {actionLoading ? (
                    <ActivityIndicator color={colors.textOnAccent} />
                  ) : (
                    <Text style={s.sheetRejectText}>Confirm Reject</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {imageViewerUri && (
          <ImageViewer
            uri={imageViewerUri}
            visible={!!imageViewerUri}
            onClose={() => setImageViewerUri(null)}
          />
        )}

        {toast && (
          <Animated.View
            style={[
              s.toast,
              toast.type === "success" && s.toastSuccess,
              toast.type === "error" && s.toastError,
              toast.type === "info" && s.toastInfo,
              {
                transform: [
                  {
                    translateY: toastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-80, 0],
                    }),
                  },
                ],
                opacity: toastAnim,
              },
            ]}
            pointerEvents="none"
          >
            <Ionicons
              name={
                toast.type === "success"
                  ? "checkmark-circle"
                  : toast.type === "error"
                    ? "close-circle"
                    : "information-circle"
              }
              size={18}
              color={colors.textOnAccent}
            />
            <Text style={s.toastText}>{toast.message}</Text>
          </Animated.View>
        )}
</View>
    </View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  tabScroll: { flex: 1 },
  tabContainer: { paddingHorizontal: 16 },
  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: c.accentSoft,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyText: { fontSize: 15, color: c.textMuted, fontWeight: "600" },
  taskCard: {
    backgroundColor: c.card,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  taskPhoto: { width: "100%", height: 180 },
  urgentBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  urgentBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: c.textOnAccent,
    letterSpacing: 0.5,
  },
  statusBadgeTop: {
    alignSelf: "flex-start",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  statusBadgeTopText: { fontSize: 11, fontWeight: "700" },
  taskBody: { padding: 14 },
  taskTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: c.text,
    marginBottom: 8,
    lineHeight: 22,
  },
  taskCatBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: c.accentSoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: "flex-start",
    marginBottom: 10,
  },
  taskCatText: {
    fontSize: 10,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 0.3,
  },
  taskLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 10,
  },
  taskLocationText: { fontSize: 13, color: c.textSecondary, flex: 1 },
  taskReporterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  taskReporterAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  taskReporterAvatarText: { fontSize: 11, fontWeight: "700", color: c.accent },
  taskReporterName: { fontSize: 12, color: c.textSecondary },
  taskRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 12,
    backgroundColor: c.warningSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  taskRatingText: {
    fontSize: 11,
    color: c.warning,
    fontWeight: "600",
    marginLeft: 4,
  },
  taskBtnRow: { flexDirection: "row", gap: 10 },
  detailBtn: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
  },
  detailBtnText: { color: c.accent, fontSize: 13, fontWeight: "600" },
  statusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 56,
    paddingBottom: 16,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
    marginBottom: 16,
  },

  subHeaderTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  historyStats: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  historyItem: { flex: 1, alignItems: "center" },
  historyNum: { fontSize: 28, fontWeight: "800" },
  historyLabel: {
    fontSize: 13,
    color: c.textSecondary,
    fontWeight: "600",
    marginTop: 4,
  },
  historyDivider: { width: 1, height: 40, backgroundColor: c.divider },
  historySection: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    marginTop: 4,
  },
  historySectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 0.2,
  },
  rejectedReasonBox: {
    backgroundColor: c.dangerSoft,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  rejectedReasonLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.danger,
    marginBottom: 3,
  },
  rejectedReasonText: { fontSize: 13, color: c.danger, lineHeight: 18 },
  modalRoot: { flex: 1, backgroundColor: c.bg },
  modalTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 56,
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: c.card,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  modalBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: c.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTopTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  modalContent: { padding: 16, gap: 12, paddingBottom: 60 },
  modalPhoto: { width: "100%", height: 220, borderRadius: 14 },
  modalIssueTitle: { fontSize: 20, fontWeight: "800", color: c.text },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.8,
    marginTop: 4,
  },
  reporterCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  reporterAvatar: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  reporterAvatarText: { fontSize: 18, fontWeight: "800", color: c.accent },
  reporterName: { fontSize: 15, fontWeight: "700", color: c.text },
  reporterPhone: { fontSize: 13, color: c.textSecondary, marginTop: 2 },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: c.accentBorder,
  },
  locationCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  locationCardIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  locationCardMain: { fontSize: 14, fontWeight: "700", color: c.text },
  locationCardSub: { fontSize: 13, color: c.textMuted, marginTop: 2 },
  descCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  descText: { fontSize: 14, color: c.textSecondary, lineHeight: 22 },
  modalActions: { gap: 10, paddingTop: 4 },
  resolvedBanner: {
    backgroundColor: c.accentSoft,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  resolvedBannerText: { color: c.accent, fontSize: 14, fontWeight: "700" },
  sheetOverlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.border,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: c.text,
    marginBottom: 4,
  },
  sheetSub: { fontSize: 13, color: c.textSecondary, marginBottom: 16 },
  sheetInput: {
    backgroundColor: c.inputBg,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: c.text,
    borderWidth: 1.5,
    borderColor: c.border,
    textAlignVertical: "top",
    minHeight: 100,
    marginBottom: 16,
  },
  sheetBtnRow: { flexDirection: "row", gap: 10 },
  sheetCancelBtn: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
  },
  sheetCancelText: { fontSize: 14, fontWeight: "600", color: c.textSecondary },
  sheetRejectBtn: {
    flex: 1,
    backgroundColor: c.danger,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  sheetRejectText: { fontSize: 14, fontWeight: "700", color: c.textOnAccent },
  toast: {
    position: "absolute",
    top: 60,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    zIndex: 9999,
    shadowColor: c.shadowColor,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 10,
  },
  toastSuccess: { backgroundColor: c.primary },
  toastError: { backgroundColor: c.danger },
  toastInfo: { backgroundColor: c.info },
  toastText: {
    fontSize: 14,
    fontWeight: "600",
    color: c.textOnAccent,
    flex: 1,
    lineHeight: 20,
  },
});