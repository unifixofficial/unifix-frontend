import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { router } from "expo-router";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ConfirmModal from "@/components/ConfirmModal";
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

import { AppIcon, type AppIconName } from "@/components/AppIcon";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getValidAccessToken } from '@/utils/secureAuth';
import { loadUserCache } from '@/utils/cache';
import { logoutSession } from '@/utils/session';

import { ThemeColors, useAppTheme } from '@/theme';
import { SettingsRow } from '@/components/ui';
import { authAPI } from "../../services/api";
import { getStaffComplaintsFromDb, syncStaffComplaints } from "../../sync/syncManager";



async function uploadToCloudinary(
  uri: string,
  folder: string,
): Promise<string> {
  const kind = folder.includes('complaint') ? 'complaint' : (folder.includes('lost') || folder.includes('Found')) ? 'lostfound' : folder.includes('idcard') || folder.includes('IdCard') ? 'idcard' : (folder.includes('profile') || folder.includes('avatar')) ? 'profile' : 'general';
  return uploadPhotoViaBackend(uri, kind);
}

const SECURITY_ISSUE_TYPES = [
  "Unauthorized Access",
  "Account Compromise",
  "Data Privacy Concern",
  "Suspicious Activity",
  "Password Issue",
  "Other",
];

const MONTHLY_TARGET = 50;

type StaffData = {
  fullName: string;
  email: string;
  designation: string;
  employeeId: string;
  experience: string;
  phone?: string;
  photoUrl?: string;
  gender?: string;
  nationalIdCardUrl?: string;
  avgRating?: number | null;
  ratingCount?: number;
};

type ProfileScreen =
  | "main"
  | "personalInfo"
  | "changePassword"
  | "reportSecurity"
  | "settings"
  | "legal";
export default function StaffProfileScreen({
  onProfileUpdate,
  staffData: staffDataProp,
  allComplaints,
  staffUid,
}: {
  onProfileUpdate?: () => void;
  /** Already-fetched dashboard profile — when provided the screen must not
   *  issue its own `/auth/my-profile` request. */
  staffData?: StaffData | null;
  /** Already-synced complaints list — when provided the screen must not run
   *  its own `syncStaffComplaints()` round trip. */
  allComplaints?: any[];
  staffUid?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const { mode, colors } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const appearanceLabel = mode === "light" ? "Light" : mode === "dark" ? "Dark" : "System Default";

  const [staffData, setStaffData] = useState<StaffData | null>(staffDataProp ?? null);
  const [completedCount, setCompletedCount] = useState(0);
  const [profileScreen, setProfileScreen] = useState<ProfileScreen>("main");
  // Sub-screen navigation history is never rendered: keeping it in a ref
  // avoids a full re-render of this screen on every push/back.
  const screenHistoryRef = useRef<ProfileScreen[]>([]);

  const navigateTo = (screen: ProfileScreen) => {
    screenHistoryRef.current = [...screenHistoryRef.current, profileScreen];
    setProfileScreen(screen);
  };

  const goBack = () => {
    const history = screenHistoryRef.current;
    const lastScreen = history[history.length - 1];
    screenHistoryRef.current = lastScreen ? history.slice(0, -1) : [];
    setProfileScreen(lastScreen || "main");
  };
  const [photoUploading, setPhotoUploading] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [securityIssueType, setSecurityIssueType] = useState("");
  const [securityDescription, setSecurityDescription] = useState("");
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityError, setSecurityError] = useState("");
  const [securitySuccess, setSecuritySuccess] = useState("");

const [logoutModalVisible, setLogoutModalVisible] = useState(false);
const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutAllModalVisible, setLogoutAllModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<any>(null);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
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
    },
    [toastAnim],
  );

const computeMonthlyCompleted = useCallback((complaints: any[], uid: string) => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
    return complaints.filter((c) => {
      if (c.status !== 'completed' || c.assignedTo !== uid) return false;
      const completedSeconds = c.completedAt?._seconds ?? null;
      return completedSeconds !== null && completedSeconds >= monthStart;
    }).length;
  }, []);

  // Adopt the dashboard-owned profile whenever it changes so this screen
  // never has to issue its own duplicate `/auth/my-profile` request.
  useEffect(() => {
    if (staffDataProp) setStaffData(staffDataProp);
  }, [staffDataProp]);

  const bootstrappedRef = useRef(false);
  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    if (!staffDataProp) {
      authAPI.myProfile().then((res) => {
        if (res?.profile) setStaffData(res.profile as any);
      }).catch(() => {});
    }

    const uid = staffUid ?? loadUserCache()?.uid;
    if (!uid) return;

    // The dashboard already keeps a synced complaints list: reuse it instead
    // of running a second syncStaffComplaints() round trip here.
    if (allComplaints) return;

    (async () => {
      const local = await getStaffComplaintsFromDb(uid);
      if (local.length > 0) {
        setCompletedCount(computeMonthlyCompleted(local, uid));
      }

      try {
        await syncStaffComplaints();
        const updated = await getStaffComplaintsFromDb(uid);
        setCompletedCount(computeMonthlyCompleted(updated, uid));
      } catch {}
    })();
  }, [allComplaints, computeMonthlyCompleted, staffDataProp, staffUid]);

  // Recompute the monthly performance score whenever the shared list updates.
  useEffect(() => {
    if (!allComplaints) return;
    const uid = staffUid ?? loadUserCache()?.uid;
    if (!uid) return;
    setCompletedCount(computeMonthlyCompleted(allComplaints, uid));
  }, [allComplaints, computeMonthlyCompleted, staffUid]);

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
      const url = await uploadToCloudinary(result.assets[0].uri, "unifix/profiles");
      const token = await getValidAccessToken();
      const res = await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/auth/complete-profile`,{
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ photoUrl: url }),
      });
 const resJson = await res.json().catch(() => null);
      if (!res.ok) throw new Error(resJson?.error || `Upload save failed (${res.status})`);
      setStaffData((prev) => (prev ? { ...prev, photoUrl: url } : prev));
      onProfileUpdate?.();
    } catch {
    } finally {
      setPhotoUploading(false);
    }
  }, [onProfileUpdate]);

  const handleSaveProfile = useCallback(async () => {
    setProfileError("");
    setProfileSuccess("");
    if (!editName.trim()) {
      setProfileError("Full name is required.");
      return;
    }
    if (editPhone && !/^[6-9]\d{9}$/.test(editPhone.trim())) {
      setProfileError("Enter a valid 10-digit phone number.");
      return;
    }
    setProfileSaving(true);
    try {
await authAPI.updateProfile(editName.trim(), editPhone.trim());
      setStaffData((prev) =>
        prev ? { ...prev, fullName: editName.trim(), phone: editPhone.trim() } : prev,
      );
setProfileSuccess("Profile updated successfully.");
      onProfileUpdate?.();
    } catch (err: any) {
      setProfileError(err.message || "Failed.");
    } finally {
      setProfileSaving(false);
    }
  }, [editName, editPhone, onProfileUpdate]);

  const handleChangePassword = useCallback(async () => {
    setPwError("");
    setPwSuccess("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwError("All fields are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPwError("Must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(newPassword)) {
      setPwError("Must contain at least one uppercase letter.");
      return;
    }
    if (!/[0-9]/.test(newPassword)) {
      setPwError("Must contain at least one number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("Passwords do not match.");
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
      setPwError(err.message || "Failed.");
    } finally {
      setPwLoading(false);
    }
  }, [currentPassword, newPassword, confirmPassword]);

const handleLogoutAllDevices = useCallback(() => {
    setLogoutAllModalVisible(true);
  }, []);

  const executeLogoutAllDevices = useCallback(async () => {
    setLogoutAllModalVisible(false);
    try {
      await logoutSession();
    } catch {}
    router.replace("/login" as any);
  }, []);

  const handleDeleteAccount = useCallback(() => {
    setDeleteModalVisible(true);
  }, []);

  const executeDeleteAccount = useCallback(async () => {
    setDeleteModalVisible(false);
    try {
      const data = await authAPI.deleteAccount();
      if (data.requiresApproval)
        showToast("Your account deletion request has been submitted and is currently under review.", "info");
    } catch (err: any) {
      showToast(err.message || "Failed to submit request.", "error");
    }
  }, [showToast]);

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
      await authAPI.reportSecurityIssue(securityIssueType, securityDescription.trim());
      setSecuritySuccess("Security issue reported successfully.");
      setSecurityIssueType("");
      setSecurityDescription("");
    } catch (err: any) {
      setSecurityError(err.message || "Failed.");
    } finally {
      setSecurityLoading(false);
    }
  }, [securityIssueType, securityDescription]);

const renderProfileMain = () => (
    <ScrollView
      style={s.tabScroll}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        s.tabContainer,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 80 },
      ]}
    >
      <View style={s.subHeader}>
        <Text style={s.subHeaderTitle}>My Profile</Text>
      </View>
      <View style={s.profileCard}>
        <TouchableOpacity
          onPress={handlePickPhoto}
          activeOpacity={0.85}
          style={s.profileAvatarBtn}
        >
          {staffData?.photoUrl ? (
            <Image source={{ uri: staffData.photoUrl }} style={s.profileAvatarImg} />
          ) : (
            <View style={s.profileAvatar}>
              <Text style={s.profileAvatarText}>
                {staffData?.fullName?.[0]?.toUpperCase() || "S"}
              </Text>
            </View>
          )}
          <View style={s.profileCameraBtn}>
            {photoUploading ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <AppIcon name="camera" size={13} color={colors.onPrimary} />
            )}
          </View>
        </TouchableOpacity>
        <Text style={s.profileName}>{staffData?.fullName || "Staff Member"}</Text>
        <View style={s.profileRoleBadge}>
          <Text style={s.profileRoleBadgeText}>MAINTENANCE STAFF</Text>
        </View>
        <Text style={s.profileHint}>
          {photoUploading ? "Uploading..." : "Tap photo to change"}
        </Text>
        <View style={s.idBadge}>
          <Text style={s.idBadgeText}>Staff ID: {staffData?.employeeId || "—"}</Text>
        </View>
<View style={s.profilePerfBox}>
          <Text style={s.profilePerfLabel}>MONTHLY PERFORMANCE</Text>
          <Text style={s.profilePerfScore}>{completedCount} / {MONTHLY_TARGET}</Text>
          <Text style={s.profilePerfSub}>Completed Tasks</Text>
          <Text style={s.profilePerfDesc}>
            Total: {completedCount} tasks completed this month
          </Text>
          <View style={s.progressBarWrap}>
            <View
              style={[
                s.progressBarFill,
                { width: `${Math.min((completedCount / MONTHLY_TARGET) * 100, 100)}%` as any },
              ]}
            />
          </View>
        </View>
      </View>
     <View style={s.settingsList}>
        {[
          {
            icon: "person-outline" as AppIconName,
            bg: colors.surfaceMuted,
            label: "Personal Information",
            color: colors.text,
            onPress: () => {
              setEditName(staffData?.fullName || "");
              setEditPhone(staffData?.phone || "");
              setProfileError("");
              setProfileSuccess("");
              setProfileScreen("personalInfo");
            },
          },
      {
            icon: "settings-outline" as AppIconName,
            bg: colors.surfaceMuted,
            label: "Settings",
            color: colors.text,
            onPress: () => navigateTo("settings"),
          },
          {
            icon: "information-circle-outline" as AppIconName,
            bg: colors.infoSoft,
            label: "Legal",
            color: colors.text,
            onPress: () => navigateTo("legal"),
          },
{
            icon: "log-out-outline" as AppIconName,
            bg: colors.dangerSoft,
            label: isLoggingOut ? "Logging out..." : "Log Out",
            color: colors.danger,
            onPress: () => { if (!isLoggingOut) setLogoutModalVisible(true); },
          },
        ].map((item, index, arr) => (
          <TouchableOpacity
            key={item.label}
            style={[s.settingRow, index === arr.length - 1 && { borderBottomWidth: 0 }]}
            onPress={item.onPress}
          >
            <View style={[s.settingIcon, { backgroundColor: item.bg }]}>
              <AppIcon
                name={item.icon}
                size={18}
                color={item.color === colors.danger ? colors.danger : colors.textSecondary}
              />
            </View>
            <Text style={[s.settingLabel, { color: item.color }]}>{item.label}</Text>
            <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );

  const renderPersonalInfo = () => (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
<ScrollView
        style={s.tabScroll}
        contentContainerStyle={[s.tabContainer, { paddingTop: insets.top + 16, paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.subPageHeader}>
         <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <AppIcon name="arrow-back" size={18} color={colors.text} />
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
              placeholder="Full name"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
            />
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Phone Number</Text>
            <TextInput
              style={s.formInput}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="10-digit phone"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Email</Text>
            <View style={s.formInputReadOnly}>
              <Text style={s.formInputReadOnlyText} numberOfLines={1} ellipsizeMode="tail">
                {staffData?.email || "—"}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Gender</Text>
            <View style={s.formInputReadOnly}>
              <Text style={s.formInputReadOnlyText} numberOfLines={1} ellipsizeMode="tail">
                {staffData?.gender || "Not set"}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Role</Text>
            <View style={s.formInputReadOnly}>
              <Text style={s.formInputReadOnlyText} numberOfLines={1} ellipsizeMode="tail">
                Maintenance Staff
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Designation</Text>
            <View style={s.formInputReadOnly}>
              <Text style={s.formInputReadOnlyText} numberOfLines={1} ellipsizeMode="tail">
                {staffData?.designation || "—"}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
          <View style={s.formField}>
            <Text style={s.formLabel}>Staff ID</Text>
            <View style={s.formInputReadOnly}>
              <Text style={s.formInputReadOnlyText} numberOfLines={1} ellipsizeMode="tail">
                {staffData?.employeeId || "—"}
              </Text>
              <Text style={s.readOnlyTag}>Read only</Text>
            </View>
          </View>
          {profileError ? <Text style={s.formError}>{profileError}</Text> : null}
          {profileSuccess ? <Text style={s.formSuccess}>{profileSuccess}</Text> : null}
          <TouchableOpacity
            style={[s.saveBtn, profileSaving && { opacity: 0.6 }]}
            onPress={handleSaveProfile}
            disabled={profileSaving}
          >
            {profileSaving ? (
              <ActivityIndicator color={colors.textOnAccent} />
            ) : (
              <Text style={s.saveBtnText}>Save Changes</Text>
            )}
          </TouchableOpacity>
        </View>
        {staffData?.nationalIdCardUrl && (
          <View style={s.formCard}>
            <Text style={s.formSectionLabel}>ID CARD</Text>
            <Image
              source={{ uri: staffData.nationalIdCardUrl }}
              style={s.idCardPreview}
              resizeMode="contain"
            />
            <View style={s.privacyNote}>
              <AppIcon name="lock-closed-outline" size={16} color={colors.textSecondary} />
              <Text style={s.privacyNoteText}>
                Your ID card is only visible to you and Admin.
              </Text>
            </View>
          </View>
        )}
        <View style={s.formCard}>
          <Text style={s.formSectionLabel}>ACCOUNT PRIVACY</Text>
          <View style={s.privacyNote}>
            <AppIcon name="shield-checkmark-outline" size={16} color={colors.textSecondary} />
            <Text style={s.privacyNoteText}>
              Your personal data is securely stored and accessible only to Admin.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderChangePassword = () => (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
  <ScrollView
        style={s.tabScroll}
        contentContainerStyle={[s.tabContainer, { paddingTop: insets.top + 16, paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.subPageHeader}>
        <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <AppIcon name="arrow-back" size={18} color={colors.text} />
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
                placeholder="Current password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showCurrentPw}
              />
              <TouchableOpacity onPress={() => setShowCurrentPw(!showCurrentPw)}>
                <AppIcon
                  name={showCurrentPw ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.textMuted}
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
                placeholder="New password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showNewPw}
              />
              <TouchableOpacity onPress={() => setShowNewPw(!showNewPw)}>
                <AppIcon
                  name={showNewPw ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.textMuted}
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
                placeholder="Confirm password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showConfirmPw}
              />
              <TouchableOpacity onPress={() => setShowConfirmPw(!showConfirmPw)}>
                <AppIcon
                  name={showConfirmPw ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.pwRules}>
            {[
              { rule: "At least 8 characters", ok: newPassword.length >= 8 },
              { rule: "One uppercase letter", ok: /[A-Z]/.test(newPassword) },
              { rule: "One number", ok: /[0-9]/.test(newPassword) },
              {
                rule: "Passwords match",
                ok: newPassword === confirmPassword && confirmPassword.length > 0,
              },
            ].map((r) => (
              <View key={r.rule} style={s.pwRuleRow}>
                <AppIcon
                  name={r.ok ? "checkmark-circle" : "ellipse-outline"}
                  size={14}
                  color={r.ok ? colors.accent : colors.textMuted}
                />
                <Text style={[s.pwRuleText, { color: r.ok ? colors.accent : colors.textMuted }]}>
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
              (pwLoading || !currentPassword || !newPassword || !confirmPassword) && {
                opacity: 0.6,
              },
            ]}
            onPress={handleChangePassword}
            disabled={pwLoading || !currentPassword || !newPassword || !confirmPassword}
          >
            {pwLoading ? (
              <ActivityIndicator color={colors.textOnAccent} />
            ) : (
              <Text style={s.saveBtnText}>Change Password</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderReportSecurity = () => (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
<ScrollView
        style={s.tabScroll}
        contentContainerStyle={[s.tabContainer, { paddingTop: insets.top + 16, paddingBottom: 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.subPageHeader}>
          <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <AppIcon name="arrow-back" size={18} color={colors.text} />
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
              placeholder="Describe the security issue..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={5}
            />
          </View>
          {securityError ? <Text style={s.formError}>{securityError}</Text> : null}
          {securitySuccess ? <Text style={s.formSuccess}>{securitySuccess}</Text> : null}
          <TouchableOpacity
            style={[
              s.saveBtn,
              (securityLoading || !securityIssueType || !securityDescription.trim()) && {
                opacity: 0.6,
              },
            ]}
            onPress={handleSubmitSecurityIssue}
            disabled={
              securityLoading || !securityIssueType || !securityDescription.trim()
            }
          >
            {securityLoading ? (
              <ActivityIndicator color={colors.textOnAccent} />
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
      style={s.tabScroll}
      contentContainerStyle={[s.tabContainer, { paddingTop: insets.top + 16, paddingBottom: 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.subPageHeader}>
        <TouchableOpacity style={[s.backBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} onPress={goBack}>
          <AppIcon name="arrow-back" size={18} color={colors.text} />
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
          <View style={[s.settingIcon, { backgroundColor: colors.accentSoft }]}>
            <AppIcon name="lock-closed-outline" size={18} color={colors.accent} />
          </View>
          <Text style={s.securityRowLabel}>Change Password</Text>
          <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={s.securityDivider} />
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={handleLogoutAllDevices}
        >
          <View style={[s.settingIcon, { backgroundColor: colors.accentSoft }]}>
            <AppIcon name="phone-portrait-outline" size={18} color={colors.accent} />
          </View>
          <Text style={s.securityRowLabel}>Logout from All Devices</Text>
          <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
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
          <View style={[s.settingIcon, { backgroundColor: colors.warningSoft }]}>
            <AppIcon name="shield-outline" size={18} color={colors.warning} />
          </View>
          <Text style={s.securityRowLabel}>Report Security Issue</Text>
          <AppIcon name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={s.securityDivider} />
        <TouchableOpacity
          style={s.securityRow}
          activeOpacity={0.85}
          onPress={handleDeleteAccount}
        >
          <View style={[s.settingIcon, { backgroundColor: colors.dangerSoft }]}>
            <AppIcon name="trash-outline" size={18} color={colors.danger} />
          </View>
          <Text style={[s.securityRowLabel, { color: colors.danger }]}>Delete Account</Text>
          <AppIcon name="chevron-forward" size={16} color={colors.danger} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

const renderLegal = () => (
    <ScrollView
      style={s.tabScroll}
      contentContainerStyle={[s.tabContainer, { paddingTop: insets.top + 20, paddingBottom: 40 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.subPageHeader}>
        <TouchableOpacity style={s.backBtn} onPress={goBack}>
          <AppIcon name="arrow-back" size={20} color={colors.text} />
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
          style={s.legalRow}
          activeOpacity={0.85}
          onPress={() => router.push({ pathname: "/legal/terms-and-conditions", params: { type: item.type } } as any)}
        >
          <View style={s.menuCardLeft}>
            <View style={[s.legalIconWrap, { backgroundColor: colors.infoSoft }]}>
              <AppIcon name={item.icon as any} size={18} color={colors.info} />
            </View>
            <Text style={s.legalLabel}>{item.label}</Text>
          </View>
          <AppIcon name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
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
          if (isLoggingOut) return;
          setIsLoggingOut(true);
          try {
            // Centralized logout: server revocation (best effort) + full
            // local session cleanup + sync throttle reset.
            await logoutSession();
            router.replace("/(auth)/login" as any);
          } catch {
            setIsLoggingOut(false);
          }
        }}
      />
<ConfirmModal
        visible={logoutAllModalVisible}
        variant="confirm"
        destructive
        showIcon={false}
        title="Logout All Devices"
        message="This will end all active sessions."
        confirmText="Confirm"
        cancelText="Cancel"
        onCancel={() => setLogoutAllModalVisible(false)}
        onConfirm={executeLogoutAllDevices}
      />
      <ConfirmModal
        visible={deleteModalVisible}
        variant="confirm"
        destructive
        title="Delete Account"
        message="Your deletion request will be sent to admin for approval."
        confirmText="Submit Request"
        cancelText="Cancel"
        onCancel={() => setDeleteModalVisible(false)}
        onConfirm={executeDeleteAccount}
      />
      {profileScreen === "main" && renderProfileMain()}
      {profileScreen === "personalInfo" && renderPersonalInfo()}
      {profileScreen === "changePassword" && renderChangePassword()}
      {profileScreen === "reportSecurity" && renderReportSecurity()}
      {profileScreen === "settings" && renderSettings()}
      {profileScreen === "legal" && renderLegal()}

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
          <AppIcon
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
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  tabScroll: { flex: 1 },
  tabContainer: { paddingHorizontal: 16 },
subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 16,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
    marginBottom: 16,
  },
  subHeaderTitle: { fontSize: 18, fontWeight: "800", color: c.text },
  profileCard: {
    backgroundColor: c.card,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    marginBottom: 14,
    borderWidth: c.isDark ? 0 : 1.5,
    borderColor: c.isDark ? "transparent" : c.border,
  },
  profileAvatarBtn: { position: "relative", marginBottom: 12 },
  profileAvatar: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: c.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: c.accent,
  },
  profileAvatarImg: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 2,
    borderColor: c.accent,
  },
  profileAvatarText: { fontSize: 34, fontWeight: "800", color: c.accent },
  profileCameraBtn: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: c.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: c.card,
  },
  profileName: {
    fontSize: 20,
    fontWeight: "800",
    color: c.text,
    marginBottom: 6,
  },
  profileRoleBadge: {
    backgroundColor: c.accentSoft,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderWidth: 1.5,
    borderColor: c.accentBorder,
    marginBottom: 4,
  },
  profileRoleBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: c.accent,
    letterSpacing: 0.5,
  },
  profileHint: { fontSize: 12, color: c.textMuted, marginBottom: 10 },
  idBadge: {
    backgroundColor: c.isDark ? c.surfaceElevated : c.surfaceMuted,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderWidth: c.isDark ? 0 : 1.5,
    borderColor: c.isDark ? "transparent" : c.border,
    marginBottom: 14,
  },
  idBadgeText: { fontSize: 12, fontWeight: "600", color: c.textSecondary },
  profilePerfBox: {
    width: "100%",
    backgroundColor: c.isDark ? c.surfaceElevated : c.surfaceMuted,
    borderRadius: c.isDark ? 16 : 12,
    padding: 14,
    borderWidth: c.isDark ? 0 : 1,
    borderColor: c.isDark ? "transparent" : c.border,
  },
  profilePerfLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: c.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  profilePerfScore: {
    fontSize: 20,
    fontWeight: "800",
    color: c.text,
    marginBottom: 2,
  },
  profilePerfSub: {
    fontSize: 14,
    fontWeight: "700",
    color: c.text,
    marginBottom: 2,
  },
  profilePerfDesc: { fontSize: 12, color: c.textSecondary, marginBottom: 8 },
progressBarWrap: { height: 5, backgroundColor: c.border, borderRadius: 3 },
  progressBarFill: {
    height: "100%",
    backgroundColor: c.accent,
    borderRadius: 3,
  },
  settingsList: {
    backgroundColor: c.card,
    borderRadius: c.isDark ? 16 : 14,
    overflow: "hidden",
    borderWidth: c.isDark ? 0 : 1.5,
    borderColor: c.isDark ? "transparent" : c.border,
    marginBottom: 20,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.isDark ? c.dividerLight : c.divider,
    gap: 14,
  },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  settingLabel: { fontSize: 14, fontWeight: "600", color: c.text, flex: 1 },
subPageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: c.surfaceMuted,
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
    borderColor: c.border,
  },
  formInputReadOnly: {
    backgroundColor: c.surfaceMuted,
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
    backgroundColor: c.card,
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
  saveBtnText: { color: c.textOnAccent, fontSize: 15, fontWeight: "700" },
  idCardPreview: {
    width: "100%",
    height: 200,
    borderRadius: 10,
    backgroundColor: c.surfaceMuted,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: c.border,
  },
  privacyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: c.surfaceMuted,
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
    borderColor: c.border,
    paddingRight: 12,
  },
  pwInput: { flex: 1, padding: 13, fontSize: 14, color: c.text },
  pwRules: {
    backgroundColor: c.surfaceMuted,
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  pwRuleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pwRuleText: { fontSize: 13, fontWeight: "500" },
  issueTypeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  issueTypeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: c.surfaceMuted,
    borderWidth: 1.5,
    borderColor: c.border,
  },
  issueTypeChipActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  issueTypeChipText: { fontSize: 13, fontWeight: "600", color: c.textSecondary },
  issueTypeChipTextActive: { color: c.accent, fontWeight: "700" },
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
  sectionBlock: {
    backgroundColor: c.card,
    borderRadius: 14,
    padding: 8,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: c.border,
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
    backgroundColor: c.divider,
    marginHorizontal: 8,
  },
  legalRow: {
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
  legalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  legalLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: c.text,
  },
  menuCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
});