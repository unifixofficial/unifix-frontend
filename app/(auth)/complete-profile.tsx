import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { getAccessToken, clearAuthTokens } from '@/utils/secureAuth';
import { uploadFileViaBackend } from '@/services/photoUpload';
import { saveUserCache, clearUserCache } from '@/utils/cache';
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import AttachmentPickerModal from "@/components/AttachmentPickerModal";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, ThemeColors } from "@/theme";
import {
  ActivityIndicator,
  Image,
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
import { authAPI } from "../../services/api";

const YEARS = ["1", "2", "3", "4"];
const BRANCHES = ["Computer Engineering", "IT", "EXTC", "Mechanical", "Civil"];
const DEPARTMENTS = ["Computer", "IT", "EXTC", "Mechanical", "Civil"];
const DESIGNATIONS = [
  "Electrician",
  "Plumber",
  "Carpenter",
  "Technician",
  "Cleaner",
  "Safety Officer",
];
const GENDERS: { value: string; icon: AppIconName }[] = [
  { value: "Male", icon: "man-outline" },
  { value: "Female", icon: "woman-outline" },
  { value: "Other", icon: "person-outline" },
];

async function uploadToCloudinary(
  uri: string,
  fileName: string,
  folder: string,
): Promise<string> {
  return uploadFileViaBackend(uri, fileName, 'idcard');
}

const DropdownPicker = React.memo(function DropdownPicker({
  label,
  options,
  selected,
  onSelect,
  iconName,
}: {
  label: string;
  options: string[];
  selected: string;
  onSelect: (v: string) => void;
  iconName?: AppIconName;
}) {
  const { colors } = useAppTheme();
  const dp = useMemo(() => createDpStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ zIndex: open ? 99 : 1 }}>
      <TouchableOpacity
        style={[dp.trigger, open && dp.triggerOpen]}
        onPress={() => setOpen(!open)}
      >
        {iconName && (
          <AppIcon
            name={iconName}
            size={16}
            color={colors.textMuted}
            style={dp.triggerIcon}
          />
        )}
        <Text style={selected ? dp.selected : dp.placeholder}>
          {selected || `Select ${label}`}
        </Text>
        <AppIcon
          name={open ? "chevron-up" : "chevron-down"}
          size={14}
          color={colors.textMuted}
        />
      </TouchableOpacity>
      {open && (
        <View style={dp.dropdown}>
          {options.map((opt) => (
            <TouchableOpacity
              key={opt}
              style={[dp.option, selected === opt && dp.optionActive]}
              onPress={() => {
                onSelect(opt);
                setOpen(false);
              }}
            >
              <Text
                style={[dp.optionText, selected === opt && dp.optionTextActive]}
              >
                {opt}
              </Text>
              {selected === opt && (
                <AppIcon name="checkmark" size={14} color={colors.accent} />
              )}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
});

const createDpStyles = (c: ThemeColors) => StyleSheet.create({
  trigger: {
    backgroundColor: c.inputBg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    flexDirection: "row",
    alignItems: "center",
  },
  triggerOpen: { borderColor: c.accent },
  triggerIcon: { marginRight: 10 },
  placeholder: { color: c.textMuted, fontSize: 15, flex: 1 },
  selected: { color: c.text, fontSize: 15, flex: 1 },
  dropdown: {
    backgroundColor: c.card,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: c.border,
    marginTop: 4,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
    overflow: "hidden",
  },
  option: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.dividerLight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionActive: { backgroundColor: c.accentSoft },
  optionText: { fontSize: 14, color: c.text },
  optionTextActive: { color: c.accent, fontWeight: "700" },
});

type FileItem = { name: string; uri: string; preview?: string } | null;

const FileUploadBox = React.memo(function FileUploadBox({
  label,
  file,
  onPick,
  iconName,
}: {
  label: string;
  file: FileItem;
  onPick: () => void;
  iconName: AppIconName;
}) {
  const { colors } = useAppTheme();
  const fu = useMemo(() => createFuStyles(colors), [colors]);
  return (
    <TouchableOpacity style={fu.box} onPress={onPick} activeOpacity={0.85}>
      {file ? (
        <View style={fu.fileRow}>
          {file.preview ? (
            <Image source={{ uri: file.preview }} style={fu.preview} />
          ) : (
            <View style={fu.fileIconWrap}>
              <AppIcon name="document-outline" size={22} color={colors.accent} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={fu.fileName} numberOfLines={1}>
              {file.name}
            </Text>
            <Text style={fu.fileReady}>Ready to upload</Text>
          </View>
          <Text style={fu.changeBtn}>Change</Text>
        </View>
      ) : (
        <View style={fu.empty}>
          <View style={fu.emptyIconWrap}>
            <AppIcon name={iconName} size={22} color={colors.accent} />
          </View>
          <Text style={fu.emptyLabel}>{label}</Text>
          <Text style={fu.emptyHint}>PNG, JPG up to 5MB</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

const createFuStyles = (c: ThemeColors) => StyleSheet.create({
  box: {
    backgroundColor: c.inputBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    borderStyle: "dashed",
    padding: 20,
    minHeight: 80,
    justifyContent: "center",
  },
  empty: { alignItems: "center", gap: 6 },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyLabel: { color: c.text, fontSize: 13, fontWeight: "600" },
  emptyHint: { color: c.textMuted, fontSize: 12 },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  fileIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  preview: { width: 44, height: 44, borderRadius: 10 },
  fileName: { color: c.text, fontSize: 13, fontWeight: "600" },
  fileReady: { color: c.accent, fontSize: 12, marginTop: 2 },
  changeBtn: { color: c.accent, fontSize: 13, fontWeight: "700" },
});

const GenderSelector = React.memo(function GenderSelector({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (v: string) => void;
}) {
  const { colors } = useAppTheme();
  const gst = useMemo(() => createGstStyles(colors), [colors]);
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {GENDERS.map((g) => {
        const active = selected === g.value;
        return (
          <TouchableOpacity
            key={g.value}
            style={[gst.btn, active && gst.btnActive]}
            onPress={() => onSelect(g.value)}
            activeOpacity={0.85}
          >
            <AppIcon
              name={g.icon}
              size={22}
              color={active ? colors.accent : colors.textMuted}
            />
            <Text style={[gst.label, active && gst.labelActive]}>
              {g.value}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
});

const createGstStyles = (c: ThemeColors) => StyleSheet.create({
  btn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: c.border,
    backgroundColor: c.card,
    gap: 6,
  },
  btnActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
  label: { fontSize: 13, fontWeight: "600", color: c.textSecondary },
  labelActive: { color: c.accent, fontWeight: "700" },
});

export default function CompleteProfileScreen() {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [uid, setUid] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [error, setError] = useState("");
  const [pendingApproval, setPendingApproval] = useState(false);
  const [rejectionMessage, setRejectionMessage] = useState("");
  const [gender, setGender] = useState("");
  const [year, setYear] = useState("");
  const [branch, setBranch] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [department, setDepartment] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [designation, setDesignation] = useState("");
  const [experience, setExperience] = useState("");
  const [phone, setPhone] = useState("");
const [idCard, setIdCard] = useState<FileItem>(null);
  const [certificate, setCertificate] = useState<FileItem>(null);
  const [teacherIdCard, setTeacherIdCard] = useState<FileItem>(null);
  const [fromRoleSelect, setFromRoleSelect] = useState(false);

useEffect(() => {
getAccessToken().then(async (token) => {
      if (!token) {
        router.replace("/login" as any);
        return;
      }
      try {
   const res = await authAPI.myProfile();
        const data = res.profile;
        setUid(data.id);
        setRole(data.role || "");
        setFullName(data.fullName || "");
        setEmail(data.email || "");
        if (!data.profileCompleted) {
          setFromRoleSelect(true);
        }
        if (data.role === "staff") {
          if (data.verificationStatus === "pending" && data.profileCompleted)
            setPendingApproval(true);
          else if (data.verificationStatus === "rejected")
            setRejectionMessage(data.rejectionMessage || "");
        }
      } catch {
        setError("Failed to load profile data.");
      } finally {
        setLoading(false);
      }
    });
  }, []);
const [activeFileSetter, setActiveFileSetter] = useState<((f: FileItem) => void) | null>(null);
  const [filePickerVisible, setFilePickerVisible] = useState(false);
  const pickerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pickerTimerRef.current) clearTimeout(pickerTimerRef.current);
    };
  }, []);

  const pickImage = useCallback(async (setter: (f: FileItem) => void) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const name = asset.uri.split("/").pop() || `file_${Date.now()}.jpg`;
      setter({ name, uri: asset.uri, preview: asset.uri });
    } catch {}
  }, []);

  const pickDocument = useCallback(async (setter: (f: FileItem) => void) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/jpeg", "image/png", "application/pdf"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      setter({ name: file.name, uri: file.uri });
    } catch {}
  }, []);

  const pickFile = useCallback((setter: (f: FileItem) => void) => {
    setActiveFileSetter(() => setter);
    setFilePickerVisible(true);
  }, []);

  const handlePickIdCard = useCallback(() => pickFile(setIdCard), [pickFile]);
  const handlePickTeacherIdCard = useCallback(() => pickFile(setTeacherIdCard), [pickFile]);
  const handlePickCertificate = useCallback(() => pickFile(setCertificate), [pickFile]);

  const validatePhone = (p: string) => /^[6-9]\d{9}$/.test(p);

  const handleSave = async () => {
    setError("");
    if (!gender) return setError("Please select your gender.");
    if (!phone.trim()) return setError("Phone number is required.");
    if (!validatePhone(phone.trim()))
      return setError("Enter a valid 10-digit Indian mobile number.");
    if (role === "student") {
      if (!year) return setError("Please select your year.");
      if (!branch) return setError("Please select your branch.");
    }
    if (role === "teacher" && !department)
      return setError("Please select your department.");
    if (role === "staff") {
      if (!employeeId.trim()) return setError("Employee ID is required.");
      if (!designation) return setError("Please select your designation.");
      if (!experience.trim())
        return setError("Years of experience is required.");
      if (!idCard) return setError("Please upload your ID card.");
      if (!certificate)
        return setError("Please upload your employee certificate.");
    }
if (!uid) return;
    setSaving(true);
    try {
      const updateData: Record<string, any> = {
        phone: phone.trim(),
        gender,
        profileCompleted: true,
      };
      if (role === "student") {
        updateData.year = year;
        updateData.branch = branch;
        if (rollNumber.trim()) updateData.rollNumber = rollNumber.trim();
        if (idCard) {
          setUploadStatus("Uploading Student ID...");
          const url = await uploadToCloudinary(
            idCard.uri,
            idCard.name,
            "student_documents",
          );
          updateData.studentIdCardUrl = url;
          updateData.studentIdCardName = idCard.name;
        }
      }
      if (role === "teacher") {
        updateData.department = department;
        if (teacherId.trim()) updateData.teacherId = teacherId.trim();
        if (teacherIdCard) {
          setUploadStatus("Uploading Teacher ID...");
          const url = await uploadToCloudinary(
            teacherIdCard.uri,
            teacherIdCard.name,
            "teacher_documents",
          );
          updateData.teacherIdCardUrl = url;
          updateData.teacherIdCardName = teacherIdCard.name;
        }
      }
      if (role === "staff") {
        setUploadStatus("Uploading ID card...");
        const idCardUrl = await uploadToCloudinary(
          idCard!.uri,
          idCard!.name,
          "staff_documents",
        );
        setUploadStatus("Uploading certificate...");
        const certificateUrl = await uploadToCloudinary(
          certificate!.uri,
          certificate!.name,
          "staff_documents",
        );
        setUploadStatus("Saving profile...");
        updateData.employeeId = employeeId.trim();
        updateData.designation = designation;
        updateData.experience = experience.trim();
        updateData.idCardUrl = idCardUrl;
        updateData.idCardName = idCard!.name;
        updateData.certificateUrl = certificateUrl;
        updateData.certificateName = certificate!.name;
        updateData.verificationStatus = "pending";
        updateData.rejectionMessage = null;
      }
const token = await getAccessToken();
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/auth/complete-profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(updateData),
      });

const route = role === "staff" ? "/complete-profile" : "/(student)/Home";

      saveUserCache({
        uid,
        role,
        route,
        fullName,
        email,
        phone: phone.trim(),
        gender,
        photoUrl: null,
        profileCompleted: true,
        verificationStatus: role === "staff" ? "pending" : null,
      });

      if (role === "staff") {
        try {
          await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/auth/notify-staff-signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          });
        } catch {}
        setPendingApproval(true);
      } else {
        router.replace("/(student)/Home" as any);
      }
    } catch {
      setError("Failed to save profile. Please try again.");
    } finally {
      setSaving(false);
      setUploadStatus("");
    }
  };

  const roleIconMap: Record<string, AppIconName> = {
    student: "school-outline",
    teacher: "person-outline",
    staff: "construct-outline",
  };

  if (loading)
    return (
      <View style={s.loader}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );

  if (pendingApproval) {
    return (
      <View style={s.pendingRoot}>
        <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
        <View style={[s.pendingHeader, { paddingTop: Math.max(insets.top + 8, 16) }]}>
          <TouchableOpacity
            onPress={() => router.replace("/login" as any)}
            style={s.backBtn}
          >
            <AppIcon name="arrow-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <Text style={s.pendingHeaderTitle}>Staff Verification</Text>
          <View style={{ width: 36 }} />
        </View>
        <ScrollView
          contentContainerStyle={s.pendingScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={s.pendingCard}>
            <View style={s.pendingBadge}>
              <Text style={s.pendingBadgeText}>PENDING APPROVAL</Text>
            </View>
            <Text style={s.pendingTitle}>Verification in{"\n"}Progress</Text>
            <Text style={s.pendingDesc}>
              Your account is under review. Please wait up to 24 hours for admin
              approval.
            </Text>
            <View style={s.pendingIcons}>
              {[
                {
                  iconName:
                    "shield-checkmark-outline" as AppIconName,
                  label: "SECURE",
                },
                {
                  iconName: "time-outline" as AppIconName,
                  label: "24 HOURS",
                },
                {
                  iconName:
                    "checkmark-circle-outline" as AppIconName,
                  label: "VERIFIED",
                },
              ].map((item) => (
                <View key={item.label} style={s.pendingIconItem}>
                  <View style={s.pendingIconCircle}>
                    <AppIcon name={item.iconName} size={24} color={colors.accent} />
                  </View>
                  <Text style={s.pendingIconLabel}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>
          <TouchableOpacity
            style={s.backToLoginBtn}
            onPress={async () => {
           await clearAuthTokens();
             clearUserCache();
              router.replace("/login" as any);
            }}
            activeOpacity={0.85}
          >
            <Text style={s.backToLoginText}>Back to Login</Text>
          </TouchableOpacity>
          <Text style={s.pendingFooter}>UNIFIX • MAINTENANCE PORTAL</Text>
        </ScrollView>
      </View>
    );
  }

  const roleLabel =
    role === "student"
      ? "Student Information"
      : role === "teacher"
        ? "Teacher Information"
        : "Maintenance Staff Information";
  const roleSubtitle =
    role === "student"
      ? "Please fill in your academic details to continue"
      : role === "teacher"
        ? "Please provide your professional details to continue"
        : "Profile Verification Required";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.root}>
        <View style={[s.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
<TouchableOpacity
            onPress={() => fromRoleSelect ? router.replace("/select-role" as any) : router.replace("/login" as any)}
            style={s.backBtn}
          >
            <AppIcon name="arrow-back" size={18} color={colors.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Complete Your Profile</Text>
          <View style={{ width: 36 }} />
        </View>
        <ScrollView
          contentContainerStyle={s.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {rejectionMessage ? (
            <View style={s.rejectionBanner}>
              <Text style={s.rejectionTitle}>Profile Rejected</Text>
              <Text style={s.rejectionMsg}>{rejectionMessage}</Text>
              <Text style={s.rejectionHint}>
                Please update your details and resubmit.
              </Text>
            </View>
          ) : null}
          <View style={s.roleHeader}>
            <View style={s.roleIconCircle}>
              <AppIcon
                name={roleIconMap[role] || "person-outline"}
                size={24}
                color={colors.accent}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.roleLabelSmall}>
                {role === "staff" ? "STAFF ROLE" : ""}
              </Text>
              <Text style={s.roleTitleText}>{roleLabel}</Text>
              <Text style={s.roleSubtitleText}>{roleSubtitle}</Text>
            </View>
          </View>

          <Text style={s.label}>Gender</Text>
          <GenderSelector selected={gender} onSelect={setGender} />

          <Text style={s.label}>Phone Number</Text>
          <View style={s.inputWrap}>
            <AppIcon
              name="call-outline"
              size={16}
              color={colors.textMuted}
              style={s.inputIcon}
            />
            <TextInput
              style={s.input}
              placeholder="+91 9876543210"
              placeholderTextColor={colors.textMuted}
              keyboardAppearance={resolvedScheme}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>

          {role === "student" && (
            <>
              <Text style={s.label}>Branch / Course</Text>
              <DropdownPicker
                label="Branch"
                options={BRANCHES}
                selected={branch}
                onSelect={setBranch}
                iconName="library-outline"
              />
              <Text style={s.label}>Year</Text>
              <DropdownPicker
                label="Select Year"
                options={YEARS}
                selected={year}
                onSelect={setYear}
                iconName="calendar-outline"
              />
              <Text style={s.label}>Roll Number</Text>
              <View style={s.inputWrap}>
                <AppIcon
                  name="id-card-outline"
                  size={16}
                  color={colors.textMuted}
                  style={s.inputIcon}
                />
                <TextInput
                  style={s.input}
                  placeholder="Enter Roll Number"
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={resolvedScheme}
                  value={rollNumber}
                  onChangeText={setRollNumber}
                />
              </View>
              <Text style={s.label}>Student ID Card</Text>
              <FileUploadBox
                label="Upload Student ID Card"
                iconName="cloud-upload-outline"
                file={idCard}
                onPick={handlePickIdCard}
              />
            </>
          )}

          {role === "teacher" && (
            <>
              <Text style={s.label}>Department</Text>
              <DropdownPicker
                label="Department"
                options={DEPARTMENTS}
                selected={department}
                onSelect={setDepartment}
                iconName="business-outline"
              />
              <Text style={s.label}>Teacher ID / Staff ID</Text>
              <View style={s.inputWrap}>
                <AppIcon
                  name="card-outline"
                  size={16}
                  color={colors.textMuted}
                  style={s.inputIcon}
                />
                <TextInput
                  style={s.input}
                  placeholder="Enter ID e.g. T-2024-001"
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={resolvedScheme}
                  value={teacherId}
                  onChangeText={setTeacherId}
                />
              </View>
              <Text style={s.label}>Teacher ID Card</Text>
              <FileUploadBox
                label="Upload Teacher ID Card"
                iconName="id-card-outline"
                file={teacherIdCard}
                onPick={handlePickTeacherIdCard}
              />
            </>
          )}

          {role === "staff" && (
            <>
              <Text style={s.label}>Employee ID</Text>
              <View style={s.inputWrap}>
                <AppIcon
                  name="card-outline"
                  size={16}
                  color={colors.textMuted}
                  style={s.inputIcon}
                />
                <TextInput
                  style={s.input}
                  placeholder="Enter ID number"
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={resolvedScheme}
                  value={employeeId}
                  onChangeText={setEmployeeId}
                  autoCapitalize="characters"
                />
              </View>
              <Text style={s.label}>Designation</Text>
              <DropdownPicker
                label="Select your trade"
                options={DESIGNATIONS}
                selected={designation}
                onSelect={setDesignation}
                iconName="construct-outline"
              />
              <Text style={s.label}>Years of Experience</Text>
              <View style={s.inputWrap}>
                <AppIcon
                  name="briefcase-outline"
                  size={16}
                  color={colors.textMuted}
                  style={s.inputIcon}
                />
                <TextInput
                  style={s.input}
                  placeholder="e.g. 5"
                  placeholderTextColor={colors.textMuted}
                  keyboardAppearance={resolvedScheme}
                  value={experience}
                  onChangeText={setExperience}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={s.uploadRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>National ID Card</Text>
                  <FileUploadBox
                    label="Upload ID Card"
                    iconName="id-card-outline"
                    file={idCard}
                    onPick={handlePickIdCard}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Certificate/License</Text>
                  <FileUploadBox
                    label="Upload Certificate"
                    iconName="document-text-outline"
                    file={certificate}
                    onPick={handlePickCertificate}
                  />
                </View>
              </View>
            </>
          )}

          {error ? (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[s.saveBtn, saving && s.btnDisabled]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <ActivityIndicator color={colors.disabledText} />
                <Text style={[s.saveBtnText, { color: colors.disabledText }]}>{uploadStatus || "Saving..."}</Text>
              </View>
            ) : (
              <Text style={s.saveBtnText}>Save Profile</Text>
            )}
          </TouchableOpacity>
<Text style={s.footer}>UNIFIX PLATFORM</Text>
        </ScrollView>
      </View>
<AttachmentPickerModal
        visible={filePickerVisible}
        title="UPLOAD FROM"
        galleryLabel="Photo Library"
        cameraLabel="Files (PDF / Image)"
        onClose={() => setFilePickerVisible(false)}
        onGallery={() => {
          setFilePickerVisible(false);
          if (activeFileSetter) {
            if (pickerTimerRef.current) clearTimeout(pickerTimerRef.current);
            pickerTimerRef.current = setTimeout(() => pickImage(activeFileSetter), 50);
          }
        }}
        onCamera={() => {
          setFilePickerVisible(false);
          if (activeFileSetter) {
            if (pickerTimerRef.current) clearTimeout(pickerTimerRef.current);
            pickerTimerRef.current = setTimeout(() => pickDocument(activeFileSetter), 50);
          }
        }}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: c.bg,
  },
  root: { flex: 1, backgroundColor: c.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: c.headerBg,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: c.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  container: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 60 },
  rejectionBanner: {
    backgroundColor: c.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: c.danger,
    borderRadius: 10,
    padding: 16,
    marginBottom: 20,
  },
  rejectionTitle: {
    color: c.danger,
    fontWeight: "700",
    fontSize: 14,
    marginBottom: 4,
  },
  rejectionMsg: {
    color: c.dangerText,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 4,
  },
  rejectionHint: { color: c.danger, fontSize: 12 },
  roleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
    backgroundColor: c.accentSoft,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  roleIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  roleLabelSmall: {
    fontSize: 10,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  roleTitleText: { fontSize: 15, fontWeight: "700", color: c.text },
  roleSubtitleText: { fontSize: 12, color: c.textSecondary, marginTop: 2 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: c.text,
    marginBottom: 8,
    marginTop: 16,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.inputBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 14 },
  uploadRow: { flexDirection: "row", gap: 12 },
  errorBox: {
    backgroundColor: c.dangerSoft,
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  errorText: {
    color: c.danger,
    fontSize: 13,
    textAlign: "center",
    fontWeight: "500",
  },
  saveBtn: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "center",
  },
  btnDisabled: { backgroundColor: c.disabledBg },
  saveBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  footer: {
    textAlign: "center",
    fontSize: 11,
    color: c.textMuted,
    fontWeight: "600",
    letterSpacing: 1.5,
    marginTop: 28,
  },
  pendingRoot: { flex: 1, backgroundColor: c.bg },
  pendingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  pendingHeaderTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  pendingScroll: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 60 },
  pendingCard: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
    marginBottom: 24,
  },
  pendingBadge: {
    backgroundColor: c.warningSoft,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: c.warningBorder,
  },
  pendingBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: c.warningText,
    letterSpacing: 0.8,
  },
  pendingTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: c.text,
    textAlign: "center",
    lineHeight: 34,
    marginBottom: 14,
    letterSpacing: -0.3,
  },
  pendingDesc: {
    fontSize: 14,
    color: c.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },
  pendingIcons: { flexDirection: "row", gap: 28 },
  pendingIconItem: { alignItems: "center", gap: 8 },
  pendingIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: c.accentSoft,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  pendingIconLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: c.textSecondary,
    letterSpacing: 0.5,
  },
  backToLoginBtn: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginBottom: 20,
  },
  backToLoginText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  pendingFooter: {
    textAlign: "center",
    fontSize: 11,
    color: c.textMuted,
    fontWeight: "600",
    letterSpacing: 1.5,
  },
});
