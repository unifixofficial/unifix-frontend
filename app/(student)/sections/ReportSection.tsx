import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { memo, useCallback, useMemo, useState } from "react";
import AttachmentPickerModal from "@/components/AttachmentPickerModal";
import { CategoryIcon } from "@/components/CategoryIcon";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, ThemeColors } from '@/theme';
import { getValidAccessToken } from '@/utils/secureAuth';
import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { useMasterData, resolveRoom as resolveRoomFromMaster } from "../../../hooks/useMasterData";



interface ReportSectionProps {
  bottomNavHeight: number;
  onBackToHome: () => void;
}

async function uploadToCloudinary(
  uri: string,
  folder: string,
): Promise<string> {
  const kind = folder.includes('complaint') ? 'complaint' : (folder.includes('lost') || folder.includes('Found')) ? 'lostfound' : folder.includes('idcard') || folder.includes('IdCard') ? 'idcard' : (folder.includes('profile') || folder.includes('avatar')) ? 'profile' : 'general';
  return uploadPhotoViaBackend(uri, kind);
}

export default memo(function ReportSection({
  bottomNavHeight,
  onBackToHome,
}: ReportSectionProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, resolvedScheme } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [reportCategory, setReportCategory] = useState("");
  const [reportSubIssue, setReportSubIssue] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportRoomInput, setReportRoomInput] = useState("");
  const [reportResolvedRoom, setReportResolvedRoom] = useState<{
    building: string;
    label: string;
  } | null>(null);
  const [reportRoomError, setReportRoomError] = useState("");
  const [reportPhoto, setReportPhoto] = useState<{
    uri: string;
    name: string;
  } | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportUploadingPhoto, setReportUploadingPhoto] = useState(false);
  const [reportError, setReportError] = useState("");

const { data: masterData, loading: masterLoading, error: masterError } = useMasterData();
  const reportSubIssues = useMemo(() => {
    const cat = masterData?.categories.find(c => c.name.toLowerCase() === reportCategory.toLowerCase());
    return cat?.subCategories.map(s => s.name) ?? [];
  }, [reportCategory, masterData]);

  const handleReportRoomInput = useCallback((val: string) => {
    setReportRoomInput(val);
    setReportRoomError("");
    if (!val.trim()) {
      setReportResolvedRoom(null);
      return;
    }
    const resolved = resolveRoomFromMaster(masterData?.buildings ?? [], val);
    if (resolved) {
      setReportResolvedRoom(resolved);
    } else {
      setReportResolvedRoom(null);
      if (val.trim().length >= 3)
        setReportRoomError("Room not found. Try e.g. 319, 214, 003A.");
    }
  }, [masterData]);

const [reportPickerVisible, setReportPickerVisible] = useState(false);

  const handleReportPickPhoto = useCallback(() => {
    setReportPickerVisible(true);
  }, []);

  const handleReportGallery = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setReportPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `complaint_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);

  const handleReportCamera = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setReportPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `complaint_${Date.now()}.jpg`,
      });
    } catch {}
  }, []);

  const handleReportSubmit = useCallback(async () => {
    setReportError("");
    const category = reportCategory || "others";
    const finalSubIssue = reportSubIssue || null;
    const finalCustom = null;
    if (!finalSubIssue && !finalCustom)
      return setReportError("Please select the specific issue.");
    if (!reportResolvedRoom)
      return setReportError("Please enter a valid room number.");
    setReportSubmitting(true);
    try {
const freshToken = await getValidAccessToken();
      if (!freshToken) {
        setReportError("Authentication error. Please login again.");
        return;
      }
      let photoUrl: string | null = null;
      if (reportPhoto) {
        setReportUploadingPhoto(true);
        try {
          photoUrl = await uploadPhotoViaBackend(reportPhoto.uri, 'complaint', reportPhoto.name);
        } catch {
          setReportError("Failed to upload photo. Please try again.");
          return;
        } finally {
          setReportUploadingPhoto(false);
        }
      }
      const BACKEND_URL = process.env.EXPO_PUBLIC_BASE_URL;
      const response = await fetch(`${BACKEND_URL}/complaints/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${freshToken}`,
        },
        body: JSON.stringify({
          category,
          subIssue: finalSubIssue,
          customIssue: finalCustom,
          description: reportDescription.trim(),
          building: `${reportResolvedRoom.building}, Room ${reportRoomInput.trim()}`,
          roomDetail: `${reportRoomInput.trim()}, ${reportResolvedRoom.label}`,
          photoUrl,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setReportError(
          data.error || data.message || "Failed to submit complaint.",
        );
        return;
      }
      setReportCategory("");
      setReportSubIssue("");
      setReportDescription("");
      setReportRoomInput("");
      setReportResolvedRoom(null);
      setReportPhoto(null);
      setReportError("");
      router.replace(`/complaint-success?ticketId=${data.ticketId}` as any);
    } catch (err: any) {
      setReportError("Failed to submit. Please check your connection.");
    } finally {
      setReportSubmitting(false);
      setReportUploadingPhoto(false);
    }
  }, [reportCategory, reportSubIssue, reportResolvedRoom, reportDescription, reportRoomInput, reportPhoto, router]);


  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: bottomNavHeight + 48,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
              <View style={[styles.header, { paddingTop: insets.top }]}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onBackToHome} style={styles.backButton}>
              <Ionicons name="arrow-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Report Issue</Text>
            <View style={{ width: 36 }} />
          </View>
          <View style={styles.progressContainer}>
            <View style={[styles.progressDot, styles.progressDotActive]} />
            <View style={[styles.progressDot, styles.progressDotInactive]} />
            <View style={[styles.progressDot, styles.progressDotInactive]} />
          </View>
          <Text style={styles.mainTitle}>{"What's the issue?"}</Text>
          <Text style={styles.subText}>
            Please provide details about the maintenance request.
          </Text>
        </View>

 <Text style={styles.sectionLabel}>SELECT CATEGORY</Text>
      <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryScroll}
          contentContainerStyle={{ paddingRight: 16 }}
        >
          {masterLoading ? (
            <Text style={{ color: colors.textSecondary, fontSize: 13, paddingVertical: 10 }}>Loading…</Text>
          ) : (
            (masterData?.categories ?? []).map((cat) => {
              const active = reportCategory === cat.name.toLowerCase();
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.categoryBtn, active && styles.categoryBtnActive]}
                  onPress={() => {
                    setReportCategory(cat.name.toLowerCase());
                    setReportSubIssue("");
                  }}
                  activeOpacity={0.85}
                >
                  <CategoryIcon
                    category={cat.name}
                    size={18}
                    color={active ? colors.onPrimary : undefined}
                  />
                  <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>

     {reportCategory === "washroom" && masterData && (
          <View style={styles.washroomNote}>
            <Ionicons
              name="information-circle-outline"
              size={14}
              color={colors.infoText}
              style={{ marginRight: 6, marginTop: 1 }}
            />
            <Text style={styles.washroomNoteText}>
              Washroom requests are assigned to staff based on your gender for
              privacy.
            </Text>
          </View>
        )}

        {reportSubIssues.length > 0 && (
          <>
            <Text style={styles.subIssuesTitle}>Specific Issue</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.subIssuesContainer}
            >
              {reportSubIssues.map((issue) => (
                <TouchableOpacity
                  key={issue}
                  style={[
                    styles.subIssueBtn,
                    reportSubIssue === issue && styles.subIssueBtnActive,
                  ]}
                  onPress={() =>
                    setReportSubIssue(reportSubIssue === issue ? "" : issue)
                  }
                >
                  <Text
                    style={[
                      styles.subIssueText,
                      reportSubIssue === issue && styles.subIssueTextActive,
                    ]}
                  >
                    {issue}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        <Text style={styles.locationTitle}>Location</Text>
        <View
          style={[
            styles.roomInputContainer,
            reportResolvedRoom
              ? styles.roomInputContainerValid
              : reportRoomError
                ? styles.roomInputContainerError
                : null,
          ]}
        >
          <Ionicons
            name="location-outline"
            size={16}
            color={reportResolvedRoom ? colors.accent : colors.textMuted}
            style={styles.roomInputIcon}
          />
          <TextInput
            style={styles.roomInput}
            placeholder="Enter room number e.g. 214"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={reportRoomInput}
            onChangeText={handleReportRoomInput}
            autoCapitalize="characters"
            maxLength={5}
          />
        </View>
        {reportResolvedRoom && (
          <View style={styles.resolvedRoomContainer}>
            <Ionicons
              name="checkmark-circle"
              size={14}
              color={colors.accent}
              style={{ marginRight: 5 }}
            />
            <Text style={styles.resolvedRoomText}>
              Room {reportRoomInput}, {reportResolvedRoom.label},{" "}
              {reportResolvedRoom.building}
            </Text>
          </View>
        )}
        {reportRoomError && (
          <View style={styles.errorContainer}>
            <Ionicons
              name="alert-circle-outline"
              size={13}
              color={colors.danger}
              style={{ marginRight: 5 }}
            />
            <Text style={styles.errorText}>{reportRoomError}</Text>
          </View>
        )}

        <Text style={styles.descriptionTitle}>Description</Text>
        <TextInput
          style={styles.descriptionInput}
          placeholder="Describe the issue in detail..."
          placeholderTextColor={colors.inputPlaceholder}
          keyboardAppearance={resolvedScheme}
          value={reportDescription}
          onChangeText={setReportDescription}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />

        <Text style={styles.photoTitle}>Add Photos</Text>
        <TouchableOpacity
          style={styles.photoButton}
          onPress={handleReportPickPhoto}
          activeOpacity={0.85}
        >
          {reportPhoto ? (
            <View style={styles.photoPreview}>
              <View style={styles.photoPreviewIcon}>
                <Ionicons name="image-outline" size={22} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.photoPreviewName} numberOfLines={1}>
                  {reportPhoto.name}
                </Text>
                <Text style={styles.photoPreviewStatus}>Ready to upload</Text>
              </View>
              <Text style={styles.photoPreviewChange}>Change</Text>
            </View>
          ) : (
            <View style={styles.photoPlaceholder}>
              <View style={styles.photoPlaceholderIcon}>
                <Ionicons name="camera-outline" size={22} color={colors.textSecondary} />
              </View>
              <Text style={styles.photoPlaceholderText}>
                Upload photo or take a picture
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {reportError && (
          <View style={styles.errorContainer}>
            <Ionicons
              name="alert-circle-outline"
              size={15}
              color={colors.danger}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.errorText, { flex: 1 }]}>{reportError}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.submitButton,
            reportSubmitting && styles.submitButtonDisabled,
          ]}
          onPress={handleReportSubmit}
          disabled={reportSubmitting}
          activeOpacity={0.85}
        >
          {reportSubmitting ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <ActivityIndicator color={colors.disabledText} />
              <Text style={[styles.submitButtonText, { color: colors.disabledText }]}>
                {reportUploadingPhoto ? "Uploading photo..." : "Submitting..."}
              </Text>
            </View>
          ) : (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Text style={styles.submitButtonText}>Submit Report</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.onPrimary} />
            </View>
          )}
        </TouchableOpacity>
<Text style={styles.footerText}>
          By submitting, you agree to our maintenance guidelines.
        </Text>
      </ScrollView>
      <AttachmentPickerModal
        visible={reportPickerVisible}
        onClose={() => setReportPickerVisible(false)}
        onGallery={handleReportGallery}
        onCamera={handleReportCamera}
      />
    </View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: c.bg },
  header: {
    backgroundColor: c.bg,
    marginHorizontal: -20,
    paddingBottom: 18,
    paddingHorizontal: 20,
    marginBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: c.dividerLight,
  },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    backButton: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: c.surfaceElevated,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: c.borderSubtle,
    },
    headerTitle: { fontSize: 16, fontWeight: "700", color: c.text },
    progressContainer: { flexDirection: "row", gap: 6, marginBottom: 16 },
    progressDot: { width: 32, height: 5, borderRadius: 3 },
    progressDotActive: { backgroundColor: c.accent },
    progressDotInactive: { backgroundColor: c.border },
    mainTitle: {
      fontSize: 24,
      fontWeight: "800",
      color: c.text,
      marginBottom: 6,
      letterSpacing: -0.3,
    },
    subText: { fontSize: 13, color: c.textSecondary, lineHeight: 20 },
    sectionLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: c.accent,
      letterSpacing: 1,
      marginBottom: 12,
      marginTop: 4,
    },
    categoryScroll: { marginBottom: 4 },
    categoryBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 15,
      borderRadius: 22,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.border,
      marginRight: 10,
    },
    categoryBtnActive: { backgroundColor: c.primary, borderColor: c.primary },
    categoryText: { fontSize: 13, fontWeight: "600", color: c.text },
    categoryTextActive: { color: c.onPrimary, fontWeight: "700" },
    washroomNote: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: c.infoSoft,
      borderRadius: 10,
      padding: 12,
      marginTop: 8,
      marginBottom: 4,
      borderWidth: 1,
      borderColor: c.infoBorder,
    },
    washroomNoteText: {
      fontSize: 12,
      color: c.infoText,
      lineHeight: 18,
      fontWeight: "500",
      flex: 1,
    },
    subIssuesContainer: { marginBottom: 4 },
    subIssuesTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: c.text,
      marginBottom: 8,
      marginTop: 18,
    },
    subIssueBtn: {
      backgroundColor: c.surfaceAlt,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 8,
      marginRight: 8,
      borderWidth: 1.5,
      borderColor: c.border,
    },
    subIssueBtnActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
    subIssueText: { fontSize: 13, color: c.text, fontWeight: "500" },
    subIssueTextActive: { color: c.accent, fontWeight: "700" },
    locationTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: c.text,
      marginBottom: 8,
      marginTop: 18,
    },
    roomInputContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: c.inputBg,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: c.inputBorder,
      paddingHorizontal: 12,
    },
    roomInputContainerValid: {
      borderColor: c.accent,
      backgroundColor: c.accentSoft,
    },
    roomInputContainerError: { borderColor: c.danger },
    roomInputIcon: { marginRight: 8 },
    roomInput: { flex: 1, fontSize: 14, color: c.text, paddingVertical: 13 },
    resolvedRoomContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: c.accentSoft,
      borderRadius: 8,
      padding: 10,
      marginTop: 6,
      borderWidth: 1,
      borderColor: c.accentBorder,
    },
    resolvedRoomText: { fontSize: 13, color: c.accent, fontWeight: "600" },
    errorContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: c.dangerSoft,
      borderRadius: 8,
      padding: 10,
      marginTop: 6,
      borderWidth: 1,
      borderColor: c.dangerBorder,
    },
    errorText: { fontSize: 12, color: c.danger },
    descriptionTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: c.text,
      marginBottom: 8,
      marginTop: 18,
    },
    descriptionInput: {
      backgroundColor: c.inputBg,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 14,
      color: c.text,
      borderWidth: 1.5,
      borderColor: c.inputBorder,
      height: 110,
      textAlignVertical: "top",
    },
    photoTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: c.text,
      marginBottom: 8,
      marginTop: 18,
    },
    photoButton: {
      backgroundColor: c.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      borderStyle: "dashed",
      paddingVertical: 26,
      paddingHorizontal: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    photoPreview: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      width: "100%",
    },
    photoPreviewIcon: {
      width: 44,
      height: 44,
      borderRadius: 10,
      backgroundColor: c.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    photoPreviewName: {
      fontSize: 13,
      fontWeight: "600",
      color: c.text,
      flex: 1,
    },
    photoPreviewStatus: { fontSize: 12, color: c.accent, marginTop: 2 },
    photoPreviewChange: { color: c.accent, fontSize: 13, fontWeight: "700" },
    photoPlaceholder: { alignItems: "center", gap: 10 },
    photoPlaceholderIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: c.surfaceElevated,
      alignItems: "center",
      justifyContent: "center",
    },
    photoPlaceholderText: { fontSize: 13, color: c.textSecondary, fontWeight: "500" },
    submitButton: {
      backgroundColor: c.primary,
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 8,
      marginTop: 28,
    },
    submitButtonDisabled: { backgroundColor: c.disabledBg },
    submitButtonText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
    footerText: {
      textAlign: "center",
      fontSize: 12,
      color: c.textSecondary,
      marginTop: 14,
    },
  });