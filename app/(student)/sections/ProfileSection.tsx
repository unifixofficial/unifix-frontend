import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { getValidAccessToken } from '@/utils/secureAuth';
import React, { memo, useCallback, useMemo, useState } from "react";
import ConfirmModal from "@/components/ConfirmModal";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemeColors, useAppTheme } from '@/theme';
import { SettingsRow } from '@/components/ui';
import { authAPI } from "../../../services/api";


type UserData = {
  fullName: string;
  email: string;
  role: string;
  phone?: string;
  year?: string;
  branch?: string;
  department?: string;
  employeeId?: string;
  designation?: string;
  experience?: string;
  photoUrl?: string;
  gender?: string;
  studentIdCardUrl?: string;
  teacherIdCardUrl?: string;
  rollNumber?: string;
  teacherId?: string;
  authProvider?: string;
};

type ProfileScreen =
  | "main"
  | "personalInfo"
  | "changePassword"
  | "reportSecurity"
  | "legal"
  | "settings";

type ProfileScreenHistory = ProfileScreen[];

interface ProfileSectionProps {
  userData: UserData | null;
  onLogout: () => Promise<void>;
  onRefresh?: () => Promise<void>;
  hasPendingIdCard?: boolean;
  onIdCardUpdate?: () => void;
  isLoggingOut?: boolean;
}
const SECURITY_ISSUE_TYPES = [
  "Unauthorized Access",
  "Account Compromise",
  "Data Privacy Concern",
  "Suspicious Activity",
  "Password Issue",
  "Other",
];

async function uploadToCloudinary(
  uri: string,
  folder: string,
): Promise<string> {
  const kind = folder.includes('complaint') ? 'complaint' : (folder.includes('lost') || folder.includes('Found')) ? 'lostfound' : folder.includes('idcard') || folder.includes('IdCard') ? 'idcard' : (folder.includes('profile') || folder.includes('avatar')) ? 'profile' : 'general';
  return uploadPhotoViaBackend(uri, kind);
}

export default memo(function ProfileSection({
  userData,
  onLogout,
  hasPendingIdCard = false,
  onIdCardUpdate,
  isLoggingOut = false,
}: ProfileSectionProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { mode, colors } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const appearanceLabel = mode === "light" ? "Light" : mode === "dark" ? "Dark" : "System Default";
 const [profileScreen, setProfileScreen] = useState<ProfileScreen>("main");
  const [screenHistory, setScreenHistory] = useState<ProfileScreenHistory>([]);

  const navigateTo = useCallback((screen: ProfileScreen) => {
    setScreenHistory((prev) => [...prev, profileScreen]);
    setProfileScreen(screen);
  }, [profileScreen]);

  const goBack = useCallback(() => {
    setScreenHistory((prev) => {
      const newHistory = [...prev];
      const lastScreen = newHistory.pop();
      setProfileScreen(lastScreen || "main");
      return newHistory;
    });
  }, []);

  // Personal Info state
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Security Issue state
  const [securityIssueType, setSecurityIssueType] = useState("");
  const [securityDescription, setSecurityDescription] = useState("");
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityError, setSecurityError] = useState("");
  const [securitySuccess, setSecuritySuccess] = useState("");

const [idCardUploading, setIdCardUploading] = useState(false);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const [idCardError, setIdCardError] = useState("");
  const [idCardSuccess, setIdCardSuccess] = useState("");
  const [profileAlertVisible, setProfileAlertVisible] = useState(false);
  const [profileAlertConfig, setProfileAlertConfig] = useState<{
    variant: "success" | "error" | "confirm";
    title: string;
    message: string;
    destructive?: boolean;
    confirmText?: string;
    onConfirm?: () => void;
  }>({ variant: "info" as any, title: "", message: "" });

  const showAlert = (config: typeof profileAlertConfig) => {
    setProfileAlertConfig(config);
    setProfileAlertVisible(true);
  };

  const bottomNavHeight = 60 + insets.bottom;
  const firstName = useMemo(() => userData?.fullName?.split(" ")[0] ?? "User", [userData?.fullName]);
  const idCardUrl = useMemo(
    () => userData?.studentIdCardUrl || userData?.teacherIdCardUrl || null,
    [userData?.studentIdCardUrl, userData?.teacherIdCardUrl]
  );
const uniqueId = useMemo(
    () => userData?.role === "student" ? userData?.rollNumber : userData?.teacherId,
    [userData?.role, userData?.rollNumber, userData?.teacherId]
  );
  const isGoogleUser = useMemo(() => userData?.authProvider === "google", [userData?.authProvider]);

   const handlePickPhoto = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled) return;
      setPhotoUploading(true);
      const url = await uploadToCloudinary(
        result.assets[0].uri,
        "unifix/profiles",
      );
const token = await getValidAccessToken();
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/auth/complete-profile`,{
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ photoUrl: url }),
      });
      if (onIdCardUpdate) onIdCardUpdate();
    } catch {
    } finally {
      setPhotoUploading(false);
    }
  }, [onIdCardUpdate]);

  const handleSaveProfile = useCallback(async () => {
    setProfileError("");
    setProfileSuccess("");
    if (!editName.trim()) {
      setProfileError("Full name is required.");
      return;
    }
    if (editPhone && !/^[6-9]\d{9}$/.test(editPhone.trim())) {
      setProfileError("Enter a valid 10-digit Indian phone number.");
      return;
    }
    setProfileSaving(true);
    try {
await authAPI.updateProfile(editName.trim(), editPhone.trim());
      if (onIdCardUpdate) onIdCardUpdate();
      setProfileSuccess("Profile updated successfully.");
    } catch (err: any) {
      setProfileError(err.message || "Failed to update profile.");
    } finally {
      setProfileSaving(false);
    }
  }, [editName, editPhone, onIdCardUpdate]);

  const handleChangePassword = useCallback(async () => {
    setPwError("");
    setPwSuccess("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError("All fields are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setPwError("Password must contain at least one uppercase letter.");
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      setPwError("Password must contain at least one number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }
    setPwLoading(true);
    try {
      await authAPI.changePassword(currentPassword, newPassword);
      setPwSuccess("Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPwError(err.message || "Failed to change password.");
    } finally {
      setPwLoading(false);
    }
  }, [currentPassword, newPassword, confirmPassword]);

const handleLogoutAllDevices = useCallback(() => {
    showAlert({
      variant: "confirm",
      title: "Logout All Devices",
      message: "This will end all active sessions on all devices.",
      confirmText: "Confirm",
      destructive: true,
      onConfirm: async () => {
        setProfileAlertVisible(false);
        try {
          await authAPI.logoutAllDevices();
          await onLogout();
        } catch {}
      },
    });
  }, [onLogout]);

const handleDeleteAccount = useCallback(() => {
    const isStaff = userData?.role === "staff";
    showAlert({
      variant: "confirm",
      title: "Delete Account",
      message: isStaff
        ? "Your deletion request will be sent to admin for approval."
        : "This will permanently delete your account. This action cannot be undone.",
      confirmText: isStaff ? "Submit Request" : "Delete",
      destructive: true,
      onConfirm: async () => {
        setProfileAlertVisible(false);
        try {
          const data = await authAPI.deleteAccount();
          if (data.requiresApproval) {
            showAlert({
              variant: "success",
              title: "Request Submitted",
              message: "Your account deletion request has been submitted and is currently under review.",
              confirmText: "OK",
              onConfirm: () => setProfileAlertVisible(false),
            });
          } else {
            await onLogout();
          }
        } catch (err: any) {
          showAlert({
            variant: "error",
            title: "Error",
            message: err.message || "Failed to process request.",
            confirmText: "OK",
            onConfirm: () => setProfileAlertVisible(false),
          });
        }
      },
    });
  }, [userData?.role, onLogout]);
   const handleSubmitSecurityIssue = useCallback(async () => {
    setSecurityError("");
    setSecuritySuccess("");
    if (!securityIssueType) {
      setSecurityError("Please select an issue type.");
      return;
    }
    if (!securityDescription.trim()) {
      setSecurityError("Please describe the issue.");
      return;
    }
    setSecurityLoading(true);
    try {
      await authAPI.reportSecurityIssue(
        securityIssueType,
        securityDescription.trim(),
      );
      setSecuritySuccess(
        "Security issue reported. Our team will review it shortly.",
      );
      setSecurityIssueType("");
      setSecurityDescription("");
    } catch (err: any) {
      setSecurityError(err.message || "Failed to report issue.");
    } finally {
      setSecurityLoading(false);
    }
  }, [securityIssueType, securityDescription]);

  const handleIdCardReUpload = useCallback(async () => {
    setIdCardError("");
    setIdCardSuccess("");
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled) return;
      setIdCardUploading(true);
      const folder =
        userData?.role === "student"
          ? "unifix/student_documents"
          : "unifix/teacher_documents";
      const url = await uploadToCloudinary(result.assets[0].uri, folder);
      const fileName =
        result.assets[0].uri.split("/").pop() || `idcard_${Date.now()}.jpg`;
      await authAPI.requestIdCardUpdate(url, fileName);
      setIdCardSuccess(
        "ID card update request submitted. Admin will review it shortly.",
      );
      if (onIdCardUpdate) onIdCardUpdate();
    } catch (err: any) {
      setIdCardError(err.message || "Upload failed. Please try again.");
    } finally {
      setIdCardUploading(false);
    }
  }, [userData?.role, onIdCardUpdate]);

  const renderStars = useCallback((count: number, size: number = 28) => (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Ionicons
          key={star}
          name={star <= count ? "star" : "star-outline"}
          size={size}
          color={star <= count ? colors.warning : colors.border}
        />
      ))}
    </View>
  ), []);
const renderProfileMain = () => (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={[
        s.container,
        { paddingTop: insets.top + 20, paddingBottom: bottomNavHeight + 20 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.profileHero}>
        <TouchableOpacity
          onPress={handlePickPhoto}
          activeOpacity={0.85}
          style={s.profileAvatarBtn}
        >
          {userData?.photoUrl ? (
            <Image
              source={{ uri: userData.photoUrl }}
              style={s.profileAvatarImg}
            />
          ) : (
            <View style={s.profileAvatar}>
              <Text style={s.profileAvatarText}>
                {userData?.fullName
                  ?.split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase() ?? "U"}
              </Text>
            </View>
          )}  
          <View style={s.profileCameraBtn}>
            {photoUploading ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <Ionicons name="camera-outline" size={14} color={colors.white} />
            )}
          </View>
        </TouchableOpacity>
        <Text style={s.profileName}>{userData?.fullName ?? "—"}</Text>
        <View style={s.profileRoleBadge}>
          <Ionicons
            name={
              userData?.role === "student" ? "school-outline" : "person-outline"
            }
            size={13}
            color={colors.accent}
            style={{ marginRight: 5 }}
          />
          <Text style={s.profileRoleBadgeText}>
            {userData?.role === "student" ? "Student" : "Teacher"}
          </Text>
        </View>
        <Text style={s.profileHint}>
          {photoUploading ? "Uploading..." : "TAP PHOTO TO CHANGE"}
        </Text>
      </View>

      <TouchableOpacity
        style={s.menuCard}
        activeOpacity={0.85}
        onPress={() => {
          setEditName(userData?.fullName || "");
          setEditPhone(userData?.phone || "");
          setProfileError("");
          setProfileSuccess("");
          navigateTo("personalInfo");
        }}
      >
        <View style={s.menuCardLeft}>
          <View style={s.menuIconWrap}>
            <Ionicons name="person-outline" size={18} color={colors.accent} />
          </View>
          <Text style={s.menuLabel}>Personal Information</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>

      {userData?.role === "student" && (
        <TouchableOpacity
          style={[s.menuCard, { borderColor: colors.dangerBorder }]}
          activeOpacity={0.85}
          onPress={() => router.push("/report-ragging" as any)}
        >
          <View style={s.menuCardLeft}>
            <View style={[s.menuIconWrap, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons name="warning-outline" size={18} color={colors.danger} />
            </View>
            <View>
              <Text style={[s.menuLabel, { color: colors.danger }]}>
                Report Ragging
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                Confidential · Goes directly to HOD
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.danger} />
        </TouchableOpacity>
      )}

    <TouchableOpacity
        style={s.menuCard}
        activeOpacity={0.85}
       onPress={() => navigateTo("settings")}
      >
        <View style={s.menuCardLeft}>
          <View style={[s.menuIconWrap, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="settings-outline" size={18} color={colors.textSecondary} />
          </View>
          <Text style={s.menuLabel}>Settings</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>
   <TouchableOpacity
        style={s.menuCard}
        activeOpacity={0.85}
       onPress={() => navigateTo("legal")}
      >
        <View style={s.menuCardLeft}>
          <View style={[s.menuIconWrap, { backgroundColor: colors.infoSoft }]}>
            <Ionicons name="information-circle-outline" size={18} color={colors.info} />
          </View>
          <Text style={s.menuLabel}>Legal</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>

<TouchableOpacity
        style={[s.logoutBtn, isLoggingOut && { opacity: 0.6 }]}
        onPress={() => { if (!isLoggingOut) setLogoutModalVisible(true); }}
        activeOpacity={0.85}
        disabled={isLoggingOut}
      >
        {isLoggingOut ? (
          <ActivityIndicator size="small" color={colors.danger} style={{ marginRight: 8 }} />
        ) : (
          <Ionicons
            name="log-out-outline"
            size={18}
            color={colors.danger}
            style={{ marginRight: 8 }}
          />
        )}
        <Text style={s.logoutBtnText}>{isLoggingOut ? "Logging out..." : "Log Out"}</Text>
      </TouchableOpacity>
      <Text style={s.platformLabel}>UNIFIX PLATFORM</Text>
    </ScrollView>
  );

const renderPersonalInfo = () => (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.subPageHeader}>
       <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.subPageTitle}>Personal Information</Text>
      </View>
      <View style={s.formCard}>
        <Text style={s.formSectionLabel}>BASIC INFO</Text>
        <View style={s.formField}>
          <Text style={s.formLabel}>Full Name</Text>
          <TextInput
            style={s.formInput}
            value={editName}
            onChangeText={setEditName}
            placeholder="Enter your full name"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
          />
        </View>
        <View style={s.formField}>
          <Text style={s.formLabel}>Email</Text>
          <View style={s.formInputReadOnly}>
            <Text
              style={s.formInputReadOnlyText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {userData?.email || "—"}
            </Text>
            <Text style={s.readOnlyTag}>Read only</Text>
          </View>
        </View>
        <View style={s.formField}>
          <Text style={s.formLabel}>Phone Number</Text>
          <TextInput
            style={s.formInput}
            value={editPhone}
            onChangeText={setEditPhone}
            placeholder="Enter 10-digit phone number"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
            maxLength={10}
          />
        </View>
        <View style={s.formField}>
          <Text style={s.formLabel}>Gender</Text>
          <View style={s.formInputReadOnly}>
            <Text
              style={s.formInputReadOnlyText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {userData?.gender || "Not set"}
            </Text>
            <Text style={s.readOnlyTag}>Read only</Text>
          </View>
        </View>
        <View style={s.formField}>
          <Text style={s.formLabel}>Role</Text>
          <View style={s.formInputReadOnly}>
            <Text
              style={s.formInputReadOnlyText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {userData?.role
                ? userData.role.charAt(0).toUpperCase() + userData.role.slice(1)
                : "—"}
            </Text>
            <Text style={s.readOnlyTag}>Read only</Text>
          </View>
        </View>
        {uniqueId && (
          <View style={s.formField}>
            <Text style={s.formLabel}>
              {userData?.role === "student" ? "Roll Number" : "Teacher ID"}
            </Text>
            <View style={s.formInputReadOnly}>
              <Text
                style={s.formInputReadOnlyText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {uniqueId}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
        )}
        {userData?.role === "student" && userData.branch && (
          <View style={s.formField}>
            <Text style={s.formLabel}>Branch</Text>
            <View style={s.formInputReadOnly}>
              <Text
                style={s.formInputReadOnlyText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {userData.branch}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
        )}
        {userData?.role === "student" && userData.year && (
          <View style={s.formField}>
            <Text style={s.formLabel}>Year</Text>
            <View style={s.formInputReadOnly}>
              <Text
                style={s.formInputReadOnlyText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {userData.year}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
        )}
        {userData?.role === "teacher" && userData.department && (
          <View style={s.formField}>
            <Text style={s.formLabel}>Department</Text>
            <View style={s.formInputReadOnly}>
              <Text
                style={s.formInputReadOnlyText}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {userData.department}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
        )}
        {profileError ? <Text style={s.formError}>{profileError}</Text> : null}
        {profileSuccess ? (
          <Text style={s.formSuccess}>{profileSuccess}</Text>
        ) : null}
        <TouchableOpacity
          style={[s.saveBtn, profileSaving && { opacity: 0.6 }]}
          onPress={handleSaveProfile}
          disabled={profileSaving}
        >
          {profileSaving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={s.saveBtnText}>Save Changes</Text>
          )}
        </TouchableOpacity>
      </View>
      {(userData?.role === "student" || userData?.role === "teacher") && (
        <View style={s.formCard}>
          <Text style={s.formSectionLabel}>ID CARD MANAGEMENT</Text>
          {idCardUrl ? (
            <Image
              source={{ uri: idCardUrl }}
              style={s.idCardPreview}
              resizeMode="contain"
            />
          ) : (
            <View style={s.idCardEmpty}>
              <Ionicons
                name="id-card-outline"
                size={36}
                color={colors.textMuted}
                style={{ marginBottom: 8 }}
              />
              <Text style={s.idCardEmptyText}>No ID card uploaded</Text>
            </View>
          )}
          <View style={s.privacyNote}>
            <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} />
            <Text style={s.privacyNoteText}>
              Your ID card is only visible to you and the Admin.
            </Text>
          </View>
          {hasPendingIdCard ? (
            <View style={s.pendingBadge}>
              <Ionicons
                name="time-outline"
                size={14}
                color={colors.warningText}
                style={{ marginRight: 6 }}
              />
              <Text style={s.pendingBadgeText}>
                ID card update request is pending admin review
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={[s.idCardUploadBtn, idCardUploading && { opacity: 0.6 }]}
              onPress={handleIdCardReUpload}
              disabled={idCardUploading}
            >
              {idCardUploading ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <>
                  <Ionicons
                    name="cloud-upload-outline"
                    size={16}
                    color={colors.accent}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={s.idCardUploadBtnText}>
                    Request ID Card Update
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
          {idCardError ? <Text style={s.formError}>{idCardError}</Text> : null}
          {idCardSuccess ? (
            <Text style={s.formSuccess}>{idCardSuccess}</Text>
          ) : null}
        </View>
      )}
      <View style={s.formCard}>
        <Text style={s.formSectionLabel}>ACCOUNT PRIVACY</Text>
        <View style={s.privacyNote}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.textSecondary} />
          <Text style={s.privacyNoteText}>
            Your personal data is securely stored and accessible only to Admin.
          </Text>
        </View>
      </View>
    </ScrollView>
  );

const renderChangePassword = () => {
    if (isGoogleUser) {
      return (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={s.subPageHeader}>
            <TouchableOpacity style={s.backBtn} onPress={goBack}>
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </TouchableOpacity>
            <Text style={s.subPageTitle}>Change Password</Text>
          </View>
          <View style={s.formCard}>
            <Text style={s.formSectionLabel}>ACCOUNT SECURITY</Text>
            <View style={s.googleInfoIconWrap}>
              <Ionicons name="logo-google" size={32} color={colors.accent} />
            </View>
            <Text style={s.googleInfoTitle}>Your account uses Google Sign-In</Text>
            <Text style={s.googleInfoText}>
              This account does not have a separate UniFiX password. Password changes are managed through your Google Account.
            </Text>
            <TouchableOpacity style={s.saveBtn} onPress={goBack}>
              <Text style={s.saveBtnText}>Back to Settings</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }
    return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
<ScrollView
        style={s.scroll}
        contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.subPageHeader}>
          <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.subPageTitle}>Change Password</Text>
        </View>
        <View style={s.formCard}>
          <Text style={s.formSectionLabel}>UPDATE PASSWORD</Text>
          <View style={s.formField}>
            <Text style={s.formLabel}>Current Password</Text>
            <View style={s.pwInputWrap}>
              <TextInput
                style={s.pwInput}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Enter current password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showCurrentPw}
              />
              <TouchableOpacity
                onPress={() => setShowCurrentPw(!showCurrentPw)}
              >
                <Ionicons
                  name={showCurrentPw ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>New Password</Text>
            <View style={s.pwInputWrap}>
              <TextInput
                style={s.pwInput}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Enter new password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showNewPw}
              />
              <TouchableOpacity onPress={() => setShowNewPw(!showNewPw)}>
                <Ionicons
                  name={showNewPw ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Confirm New Password</Text>
            <View style={s.pwInputWrap}>
              <TextInput
                style={s.pwInput}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showConfirmPw}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPw(!showConfirmPw)}
              >
                <Ionicons
                  name={showConfirmPw ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.pwRules}>
            {[
              { rule: "At least 8 characters", ok: newPassword.length >= 8 },
              {
                rule: "At least one uppercase letter",
                ok: /[A-Z]/.test(newPassword),
              },
              { rule: "At least one number", ok: /[0-9]/.test(newPassword) },
              {
                rule: "Passwords match",
                ok:
                  newPassword === confirmPassword && confirmPassword.length > 0,
              },
            ].map((r) => (
              <View key={r.rule} style={s.pwRuleRow}>
                <Ionicons
                  name={r.ok ? "checkmark-circle" : "ellipse-outline"}
                  size={16}
                  color={r.ok ? colors.accent : colors.textMuted}
                />
                <Text
                  style={[
                    s.pwRuleText,
                    { color: r.ok ? colors.accent : colors.textMuted },
                  ]}
                >
                  {r.rule}
                </Text>
              </View>
            ))}
          </View>
          {pwError ? <Text style={s.formError}>{pwError}</Text> : null}
          {pwSuccess ? <Text style={s.formSuccess}>{pwSuccess}</Text> : null}
          <TouchableOpacity
            style={[
              s.saveBtn,
              (pwLoading ||
                !currentPassword ||
                !newPassword ||
                !confirmPassword) && { opacity: 0.6 },
            ]}
            onPress={handleChangePassword}
            disabled={
              pwLoading || !currentPassword || !newPassword || !confirmPassword
            }
          >
        {pwLoading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={s.saveBtnText}>Change Password</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    );
  };

  const renderReportSecurity = () => (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
<ScrollView
        style={s.scroll}
        contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.subPageHeader}>
         <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.subPageTitle}>Report Security Issue</Text>
        </View>
        <View style={s.formCard}>
          <Text style={s.formSectionLabel}>ISSUE DETAILS</Text>
          <View style={s.formField}>
            <Text style={s.formLabel}>Issue Type</Text>
            <View style={s.issueTypeGrid}>
              {SECURITY_ISSUE_TYPES.map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    s.issueTypeChip,
                    securityIssueType === type && s.issueTypeChipActive,
                  ]}
                  onPress={() => setSecurityIssueType(type)}
                >
                  <Text
                    style={[
                      s.issueTypeChipText,
                      securityIssueType === type && s.issueTypeChipTextActive,
                    ]}
                  >
                    {type}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Description</Text>
            <TextInput
              style={[
                s.formInput,
                { minHeight: 120, textAlignVertical: "top", paddingTop: 12 },
              ]}
              value={securityDescription}
              onChangeText={setSecurityDescription}
              placeholder="Describe the security issue in detail..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={5}
            />
          </View>
          {securityError ? (
            <Text style={s.formError}>{securityError}</Text>
          ) : null}
          {securitySuccess ? (
            <Text style={s.formSuccess}>{securitySuccess}</Text>
          ) : null}
          <TouchableOpacity
            style={[
              s.saveBtn,
              (securityLoading ||
                !securityIssueType ||
                !securityDescription.trim()) && { opacity: 0.6 },
            ]}
            onPress={handleSubmitSecurityIssue}
            disabled={
              securityLoading ||
              !securityIssueType ||
              !securityDescription.trim()
            }
          >
            {securityLoading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={s.saveBtnText}>Submit Report</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
const renderSettings = () => (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.subPageHeader}>
       <TouchableOpacity style={[s.backBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} onPress={goBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[s.subPageTitle, { color: colors.text }]}>Settings</Text>
      </View>

      <View style={s.sectionBlock}>
        <Text style={[s.sectionBlockTitle, { color: colors.textSecondary }]}>APPEARANCE</Text>
        <View style={{ backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, overflow: "hidden" }}>
          <SettingsRow
            icon="color-palette-outline"
            iconColor={colors.accent}
            label="Appearance"
            subtitle="Applies across all UniFiX screens"
            valueText={appearanceLabel}
            onPress={() => router.push("/settings/appearance" as any)}
            showDivider={false}
          />
        </View>
      </View>

      <View style={s.sectionBlock}>
        <Text style={[s.sectionBlockTitle, { color: colors.textSecondary }]}>ACCOUNT</Text>
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={() => {
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPwError("");
            setPwSuccess("");
            navigateTo("changePassword");
          }}
        >
          <View style={[s.menuIconWrap, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.accent} />
          </View>
          <Text style={s.securityRowLabel}>Change Password</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={s.securityDivider} />
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={handleLogoutAllDevices}
        >
          <View style={[s.menuIconWrap, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="phone-portrait-outline" size={18} color={colors.accent} />
          </View>
          <Text style={s.securityRowLabel}>Logout from All Devices</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={s.securityDivider} />
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={() => {
            setSecurityIssueType("");
            setSecurityDescription("");
            setSecurityError("");
            setSecuritySuccess("");
           navigateTo("reportSecurity");
          }}
        >
          <View style={[s.menuIconWrap, { backgroundColor: colors.warningSoft }]}>
            <Ionicons name="shield-outline" size={18} color={colors.warningText} />
          </View>
          <Text style={s.securityRowLabel}>Report Security Issue</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={s.securityDivider} />
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={handleDeleteAccount}
        >
          <View style={[s.menuIconWrap, { backgroundColor: colors.dangerSoft }]}>
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          </View>
          <Text style={[s.securityRowLabel, { color: colors.danger }]}>
            Delete Account
          </Text>
          <Ionicons name="chevron-forward" size={20} color={colors.danger} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

const renderLegal = () => (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={[s.container, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.subPageHeader}>
       <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.subPageTitle}>Legal</Text>
      </View>

{[
        { label: "Terms & Conditions", icon: "document-text-outline", type: "terms" },
        { label: "Privacy Policy", icon: "shield-checkmark-outline", type: "privacy" },
    { label: "Copyright", icon: "ribbon-outline", type: "copyright" },
      ].map((item, index) => (
        <TouchableOpacity
          key={index}
          style={s.menuCard}
          activeOpacity={0.85}
          onPress={() => router.push({ pathname: "/legal/terms-and-conditions", params: { type: item.type } } as any)}
        >
          <View style={s.menuCardLeft}>
            <View style={[s.menuIconWrap, { backgroundColor: colors.infoSoft }]}>
              <Ionicons name={item.icon as any} size={18} color={colors.info} />
            </View>
            <Text style={s.menuLabel}>{item.label}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}

     
    </ScrollView>
  );

return (
    <>
      <ConfirmModal
        visible={profileAlertVisible}
        variant={profileAlertConfig.variant}
        title={profileAlertConfig.title}
        message={profileAlertConfig.message}
        confirmText={profileAlertConfig.confirmText ?? "OK"}
        cancelText="Cancel"
        destructive={profileAlertConfig.destructive}
        onConfirm={profileAlertConfig.onConfirm ?? (() => setProfileAlertVisible(false))}
        onCancel={profileAlertConfig.variant === "confirm" ? () => setProfileAlertVisible(false) : undefined}
      />
<ConfirmModal
        visible={logoutModalVisible}
        title="Log Out"
        message="Are you sure you want to log out?"
        confirmText="Log Out"
        cancelText="Cancel"
        destructive
        showIcon={false}
        loading={isLoggingOut}
        onCancel={() => setLogoutModalVisible(false)}
        onConfirm={async () => {
          await onLogout();
        }}
      />
      {profileScreen === "main" && renderProfileMain()}
      {profileScreen === "personalInfo" && renderPersonalInfo()}
      {profileScreen === "changePassword" && renderChangePassword()}
  {profileScreen === "reportSecurity" && renderReportSecurity()}
      {profileScreen === "legal" && renderLegal()}
      {profileScreen === "settings" && renderSettings()}
    </>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  scroll: { flex: 1, backgroundColor: c.bg },
container: { paddingHorizontal: 20 },
  profileHero: { alignItems: "center", paddingTop: 20, paddingBottom: 28 },
  profileAvatarBtn: { position: "relative", marginBottom: 14 },
  profileAvatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: c.accent,
  },
  profileAvatarImg: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: c.accent,
  },
  profileAvatarText: { fontSize: 32, fontWeight: "800", color: c.accent },
  profileCameraBtn: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: c.card,
  },
  profileName: {
    fontSize: 22,
    fontWeight: "800",
    color: c.text,
    marginBottom: 8,
  },
  profileRoleBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.accentSoft,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    marginBottom: 8,
  },
  profileRoleBadgeText: { fontSize: 13, fontWeight: "700", color: c.accent },
  profileHint: { fontSize: 11, color: c.textMuted, letterSpacing: 0.5 },
  menuCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  menuCardLeft: { flexDirection: "row", alignItems: "center", gap: 14 },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: { fontSize: 15, fontWeight: "600", color: c.text },
  sectionBlock: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 8,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionBlockTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.8,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 10,
  },
  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  securityRowLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: c.text,
  },
  securityDivider: {
    height: 1,
    backgroundColor: c.dividerLight,
    marginHorizontal: 8,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.card,
    borderRadius: 14,
    paddingVertical: 16,
    borderWidth: 1.5,
    borderColor: c.dangerBorder,
    marginBottom: 16,
  },
  logoutBtnText: { color: c.danger, fontSize: 15, fontWeight: "700" },
  platformLabel: {
    fontSize: 11,
    color: c.textTertiary,
    fontWeight: "600",
    letterSpacing: 1,
    textAlign: "center",
    marginBottom: 8,
  },
  subPageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
    paddingTop: 4,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: c.surfaceAlt,
    borderWidth: 1.5,
    borderColor: c.border,
    alignItems: "center",
    justifyContent: "center",
  },
  subPageTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  formCard: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  formSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.8,
    marginBottom: 16,
  },
  formField: { marginBottom: 16 },
  formLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: c.textSecondary,
    marginBottom: 7,
  },
  formInput: {
    backgroundColor: c.inputBg,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
    color: c.text,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
  },
  formInputReadOnly: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 10,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: c.border,
    gap: 8,
  },
  formInputReadOnlyText: { fontSize: 14, color: c.textSecondary, flex: 1 },
  readOnlyTag: {
    fontSize: 10,
    fontWeight: "700",
    color: c.textMuted,
    backgroundColor: c.surfaceAlt,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexShrink: 0,
  },
  formError: {
    fontSize: 13,
    color: c.danger,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  formSuccess: {
    fontSize: 13,
    color: c.accent,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  saveBtn: {
    backgroundColor: c.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  saveBtnText: { color: c.white, fontSize: 15, fontWeight: "700" },
  idCardPreview: {
    width: "100%",
    height: 200,
    borderRadius: 10,
    backgroundColor: c.surfaceAlt,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: c.border,
  },
  idCardEmpty: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 10,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: c.border,
    borderStyle: "dashed",
  },
  idCardEmptyText: { fontSize: 13, color: c.textMuted, fontWeight: "500" },
  idCardUploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.accentSoft,
    borderRadius: 10,
    paddingVertical: 13,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    marginTop: 4,
  },
  idCardUploadBtnText: { fontSize: 14, fontWeight: "700", color: c.accent },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.warningSoft,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: c.warningBorder,
    marginTop: 8,
  },
  pendingBadgeText: { fontSize: 13, fontWeight: "600", color: c.warningText },
  privacyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: c.surfaceAlt,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: c.border,
    marginTop: 4,
  },
  privacyNoteText: { flex: 1, fontSize: 13, color: c.textSecondary, lineHeight: 20 },
  pwInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.inputBg,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: c.inputBorder,
    paddingRight: 12,
  },
  pwInput: { flex: 1, padding: 13, fontSize: 14, color: c.text },
  pwRules: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  pwRuleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  pwRuleText: { fontSize: 13, fontWeight: "500" },
  issueTypeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  issueTypeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: c.surfaceAlt,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  issueTypeChipActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  issueTypeChipText: { fontSize: 13, fontWeight: "600", color: c.textSecondary },
issueTypeChipTextActive: { color: c.accent, fontWeight: "700" },
  googleInfoIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
  },
  googleInfoTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: c.text,
    textAlign: "center",
    marginBottom: 8,
  },
  googleInfoText: {
    fontSize: 13,
    color: c.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
});