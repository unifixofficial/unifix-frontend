import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { getValidAccessToken } from '@/utils/secureAuth';
import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { useEffect, useMemo, useState } from "react";
import { useAppTheme, ThemeColors } from "@/theme";
import AttachmentPickerModal from "@/components/AttachmentPickerModal";
import { CategoryIcon } from "@/components/CategoryIcon";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";  


const BACKEND_URL = process.env.EXPO_PUBLIC_BASE_URL;
import { useMasterData, resolveRoom as resolveRoomFromMaster, type Category } from "../../hooks/useMasterData";
const SUB_ISSUES: Record<string, string[]> = {
  electrical: [
    "Projector not working",
    "AC not working",
    "Fan not working",
    "Light not working",
    "Power socket issue",
    "Wiring problem",
  ],
  plumbing: [
    "Water leakage",
    "Tap not working",
    "Blocked drain",
    "No water supply",
    "Broken pipe",
  ],
  carpentry: [
    "Broken desk",
    "Broken chair",
    "Door not closing",
    "Window damaged",
    "Cupboard broken",
    "Shelf damaged",
  ],
  cleaning: [
    "Classroom dirty",
    "Garbage not collected",
    "Floor not cleaned",
    "Dustbin full",
    "Bad smell",
  ],
  technician: [
    "Computer not working",
    "Projector issue",
    "WiFi not working",
    "Printer issue",
    "Speaker not working",
    "Smart board issue",
  ],
  safety: [
    "Emergency",
    "Fire Hazard",
    "Broken Stairs",
    "Loose Railing",
    "Suspicious Activity",
    "Medical Emergency",
  ],
  washroom: [
    "Washroom dirty",
    "Water leakage in washroom",
    "No water supply",
    "Broken flush",
    "Broken door/lock",
    "Bad smell",
    "Blocked drain",
  ],
  others: [],
};


async function uploadToCloudinary(
  uri: string,
  fileName: string,
): Promise<string> {
  return uploadPhotoViaBackend(uri, 'complaint', fileName);
}

export default function SubmitComplaintScreen() {
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const params = useLocalSearchParams();
  const initCategory = (params.category as string) || "";
  const { data: masterData, loading: masterLoading } = useMasterData();

  const [selectedCategory, setSelectedCategory] = useState(initCategory);
  const [subIssue, setSubIssue] = useState("");
  const [issueTitle, setIssueTitle] = useState("");
  const [description, setDescription] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [resolvedRoom, setResolvedRoom] = useState<{
    building: string;
    label: string;
  } | null>(null);
  const [roomError, setRoomError] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; name: string } | null>(
    null,
  );
const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [availabilityChecked, setAvailabilityChecked] = useState(false);
  const [availabilityOpen, setAvailabilityOpen] = useState(true);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
useEffect(() => {
    getValidAccessToken().then((token) => {
      if (!token) router.replace("/login" as any);
    });
  }, []);

  useEffect(() => {
    const checkAvailability = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/complaints/settings`);
        const data = await res.json();
        if (res.ok) {
          setAvailabilityOpen(data.isCurrentlyOpen);
          if (!data.isCurrentlyOpen) {
            const days = data.workingDays;
            const dayNames: Record<string, string> = { monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday" };
            const enabledDays = Object.entries(days).filter(([, v]) => v).map(([k]) => dayNames[k]).join(", ");
            setAvailabilityMessage(`Complaint submissions are currently closed.\n\nAvailable: ${enabledDays || "No days configured"}\n${data.openingTime} - ${data.closingTime} (${data.timezone})`);
          }
        }
      } catch {
        setAvailabilityOpen(true);
      } finally {
        setAvailabilityChecked(true);
      }
    };
    checkAvailability();
  }, []);

const handleRoomInput = (val: string) => {
    setRoomInput(val);
    setRoomError("");
    if (!val.trim()) {
      setResolvedRoom(null);
      return;
    }
    if (masterLoading || !masterData?.buildings?.length) {
      setResolvedRoom(null);
      return;
    }
    const resolved = resolveRoomFromMaster(masterData.buildings, val);
    if (resolved) {
      setResolvedRoom(resolved);
    } else {
      setResolvedRoom(null);
      if (val.trim().length >= 3)
        setRoomError("Room not found. Try e.g. 319, 214, 003A.");
    }
  };
const [pickerVisible, setPickerVisible] = useState(false);

const handleGallery = async () => {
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
      setPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `complaint_${Date.now()}.jpg`,
      });
    } catch {}
  };

  const handleCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      setPhoto({
        uri: asset.uri,
        name: asset.uri.split("/").pop() || `complaint_${Date.now()}.jpg`,
      });
    } catch {}
  };

  const pickPhoto = () => setPickerVisible(true);

const handleSubmit = async () => {
    setError("");
    const category = selectedCategory || "others";
    const finalSubIssue = subIssue || null;
    const finalCustom = issueTitle.trim() || null;
    if (!finalSubIssue && !finalCustom)
      return setError("Please select or describe the issue.");
    if (!resolvedRoom) return setError("Please enter a valid room number.");

    setSubmitting(true);
    try {
const freshToken = await getValidAccessToken();
      if (!freshToken) {
        setError("Authentication error. Please login again.");
        return;
      }

      let photoUrl: string | null = null;
      if (photo) {
        setUploadingPhoto(true);
        try {
          photoUrl = await uploadToCloudinary(photo.uri, photo.name);
        } catch {
          setError("Failed to upload photo. Please try again.");
          return;
        } finally {
          setUploadingPhoto(false);
        }
      }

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
          description: description.trim(),
          building: `${resolvedRoom.building}, Room ${roomInput.trim()}`,
          roomDetail: `${roomInput.trim()}, ${resolvedRoom.label}`,
          photoUrl,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || data.message || "Failed to submit complaint.");
        return;
      }
      router.replace(`/complaint-success?ticketId=${data.ticketId}&complaintId=${data.complaintId}` as any);
    } catch (err: any) {
      if (err?.message?.includes("Network request failed")) {
        setError(
          "Cannot reach server. Make sure you're on the same WiFi network.",
        );
      } else {
        setError("Failed to submit. Please check your connection.");
      }
    } finally {
      setSubmitting(false);
      setUploadingPhoto(false);
    }
  };

const selectedCategoryObj = masterData?.categories.find(
    (c) => c.name.toLowerCase() === selectedCategory.toLowerCase()
  );
  const subIssues = selectedCategoryObj?.subCategories.map((s) => s.name) ?? [];
  const categories = masterData?.categories ?? [];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.root}>
        <View style={s.heroSection}>
          <View style={s.header}>
            <TouchableOpacity
              onPress={() => router.replace("/" as any)}
              style={s.backBtn}
            >
              <Ionicons name="arrow-back" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={s.headerTitle}>Report Issue</Text>
            <View style={{ width: 36 }} />
          </View>
          <View style={s.progressDots}>
            <View style={[s.dot, s.dotActive]} />
            <View style={s.dot} />
            <View style={s.dot} />
          </View>
          <Text style={s.pageTitle}>{"What's the issue?"}</Text>
          <Text style={s.pageSubtitle}>
            Please provide details about the maintenance request.
          </Text>
        </View>

{availabilityChecked && !availabilityOpen && (
          <View style={{ backgroundColor: colors.dangerSoft, borderBottomWidth: 1, borderBottomColor: colors.dangerBorder, padding: 16 }}>
            <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 13, marginBottom: 4 }}>Complaints Currently Closed</Text>
            <Text style={{ color: colors.dangerText, fontSize: 12, lineHeight: 18 }}>{availabilityMessage}</Text>
          </View>
        )}
        <ScrollView
          contentContainerStyle={s.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >

          <Text style={s.sectionLabel}>SELECT CATEGORY</Text>
<ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.catScroll}
          >
            {masterLoading ? (
              <Text style={{ color: colors.textMuted, fontSize: 13, paddingVertical: 10 }}>Loading…</Text>
            ) : (
              categories.map((cat) => {
                const active = selectedCategory === cat.name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[s.catChip, active && s.catChipActive]}
                    onPress={() => {
                      setSelectedCategory(cat.name.toLowerCase());
                      setSubIssue("");
                    }}
                    activeOpacity={0.85}
                  >
                    <CategoryIcon
                      category={cat.name}
                      size={18}
                      color={active ? colors.white : undefined}
                    />
                    <Text style={[s.catChipText, active && s.catChipTextActive]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

        {selectedCategory === "washroom" && masterData && (
            <View style={s.washroomNote}>
              <Ionicons
                name="information-circle-outline"
                size={14}
                color={colors.infoText}
                style={{ marginRight: 6, marginTop: 1 }}
              />
              <Text style={s.washroomNoteText}>
                Washroom requests are assigned to staff based on your gender for
                privacy.
              </Text>
            </View>
          )}

          {subIssues.length > 0 && (
            <>
              <Text style={s.fieldLabel}>Specific Issue</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 4 }}
              >
                {subIssues.map((issue) => (
                  <TouchableOpacity
                    key={issue}
                    style={[s.subChip, subIssue === issue && s.subChipActive]}
                    onPress={() => setSubIssue(subIssue === issue ? "" : issue)}
                  >
                    <Text
                      style={[
                        s.subChipText,
                        subIssue === issue && s.subChipTextActive,
                      ]}
                    >
                      {issue}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          <Text style={s.fieldLabel}>Location</Text>
          <View
            style={[
              s.locationWrap,
              resolvedRoom
                ? s.locationWrapSuccess
                : roomError
                  ? s.locationWrapError
                  : null,
            ]}
          >
            <Ionicons
              name="location-outline"
              size={16}
              color={resolvedRoom ? colors.accent : colors.textMuted}
              style={{ marginRight: 8 }}
            />
            <TextInput
              style={s.locationInput}
              placeholder="Enter room number e.g. 214"
              placeholderTextColor={colors.textMuted}
              value={roomInput}
              onChangeText={handleRoomInput}
              autoCapitalize="characters"
              maxLength={5}
            />
          </View>
          {resolvedRoom && (
            <View style={s.resolvedBox}>
              <Ionicons
                name="checkmark-circle"
                size={14}
                color={colors.accent}
                style={{ marginRight: 5 }}
              />
              <Text style={s.resolvedText}>
                Room {roomInput}, {resolvedRoom.label}, {resolvedRoom.building}
              </Text>
            </View>
          )}
          {roomError ? (
            <View style={s.roomErrorBox}>
              <Ionicons
                name="alert-circle-outline"
                size={13}
                color={colors.danger}
                style={{ marginRight: 5 }}
              />
              <Text style={s.roomErrorText}>{roomError}</Text>
            </View>
          ) : null}

          <Text style={s.fieldLabel}>Description</Text>
          <TextInput
            style={s.textarea}
            placeholder="Describe the issue in detail..."
            placeholderTextColor={colors.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

          <Text style={s.fieldLabel}>Add Photos</Text>
          <TouchableOpacity
            style={s.photoBox}
            onPress={pickPhoto}
            activeOpacity={0.85}
          >
            {photo ? (
              <View style={s.photoSelected}>
                <View style={s.photoSelectedIcon}>
                  <Ionicons name="image-outline" size={22} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.photoName} numberOfLines={1}>
                    {photo.name}
                  </Text>
                  <Text style={s.photoReady}>Ready to upload</Text>
                </View>
                <Text style={s.changeBtn}>Change</Text>
              </View>
            ) : (
              <View style={s.photoEmpty}>
                <View style={s.cameraIconWrap}>
                  <Ionicons name="camera-outline" size={22} color={colors.textSecondary} />
                </View>
                <Text style={s.photoEmptyText}>
                  Upload photo or take a picture
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {error ? (
            <View style={s.errorBox}>
              <Ionicons
                name="alert-circle-outline"
                size={15}
                color={colors.danger}
                style={{ marginRight: 6 }}
              />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

   <TouchableOpacity
            style={[s.submitBtn, (submitting || !availabilityOpen) && s.btnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !availabilityOpen}
            activeOpacity={0.85}
          >
            {submitting ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <ActivityIndicator color={colors.disabledText} />
                <Text style={[s.submitBtnText, { color: colors.disabledText }]}>
                  {uploadingPhoto ? "Uploading photo..." : "Submitting..."}
                </Text>
              </View>
            ) : (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Text style={[s.submitBtnText, !availabilityOpen && { color: colors.disabledText }]}>Submit Report</Text>
                <Ionicons name="arrow-forward" size={16} color={!availabilityOpen ? colors.disabledText : colors.onPrimary} />
              </View>
            )}
          </TouchableOpacity>

<Text style={s.disclaimer}>
            By submitting, you agree to our maintenance guidelines.
          </Text>
        </ScrollView>
      </View>
      <AttachmentPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onGallery={handleGallery}
        onCamera={handleCamera}
      />
    </KeyboardAvoidingView>
  );
}
const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  heroSection: {
    backgroundColor: c.bg,
    paddingTop: 52,
    paddingBottom: 18,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: c.dividerLight,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  backBtn: {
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
  progressDots: { flexDirection: "row", gap: 6, marginBottom: 16 },
  dot: { width: 24, height: 5, borderRadius: 3, backgroundColor: c.border },
  dotActive: { backgroundColor: c.accent, width: 32 },
  pageTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: c.text,
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  pageSubtitle: { fontSize: 13, color: c.textSecondary, lineHeight: 20 },
  container: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 1,
    marginBottom: 12,
    marginTop: 4,
  },
  catScroll: { marginBottom: 4 },
  catChip: {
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
  catChipActive: { backgroundColor: c.primary, borderColor: c.primary },
  catChipText: { fontSize: 13, fontWeight: "600", color: c.text },
  catChipTextActive: { color: c.onPrimary, fontWeight: "700" },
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
  subChip: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  subChipActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  subChipText: { fontSize: 13, color: c.text, fontWeight: "500" },
  subChipTextActive: { color: c.accent, fontWeight: "700" },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: c.text,
    marginBottom: 8,
    marginTop: 18,
  },
  locationWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.inputBg,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    paddingHorizontal: 12,
  },
  locationWrapSuccess: { borderColor: c.accent, backgroundColor: c.accentSoft },
  locationWrapError: { borderColor: c.danger },
  locationInput: {
    flex: 1,
    fontSize: 14,
    color: c.text,
    paddingVertical: 13,
  },
  resolvedBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.accentSoft,
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  resolvedText: { fontSize: 13, color: c.accent, fontWeight: "600" },
  roomErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.dangerSoft,
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  roomErrorText: { fontSize: 12, color: c.danger },
  textarea: {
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
  photoBox: {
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
  photoEmpty: { alignItems: "center", gap: 10 },
  cameraIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  photoEmptyText: { fontSize: 13, color: c.textSecondary, fontWeight: "500" },
  photoSelected: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
  },
  photoSelectedIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  photoName: { fontSize: 13, fontWeight: "600", color: c.text },
  photoReady: { fontSize: 12, color: c.accent, marginTop: 2 },
  changeBtn: { color: c.accent, fontSize: 13, fontWeight: "700" },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.dangerSoft,
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  errorText: { color: c.danger, fontSize: 13, fontWeight: "500", flex: 1 },
  submitBtn: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 28,
  },
  btnDisabled: { backgroundColor: c.disabledBg },
  submitBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  disclaimer: {
    textAlign: "center",
    fontSize: 12,
    color: c.textSecondary,
    marginTop: 14,
  },
});