import { Ionicons } from "@expo/vector-icons";
import ConfirmModal from "@/components/ConfirmModal";
import Toast from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import { getValidAccessToken } from '@/utils/secureAuth';
import { uploadPhotoViaBackend } from '@/services/photoUpload';
import { logoutSession } from '@/utils/session';
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { ThemeColors, useAppTheme } from "@/theme";
import { SettingsRow } from "@/components/ui";

import React, { memo, useCallback, useMemo, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface ProfileScreenProps {
  adminData: any;
  allComplaints: any[];
}

export default memo(function AdminProfileScreen({ adminData, allComplaints }: ProfileScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode, colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const appearanceLabel = mode === "light" ? "Light" : mode === "dark" ? "Dark" : "System Default";
const [pwModalVisible, setPwModalVisible] = useState(false);
const [logoutModalVisible, setLogoutModalVisible] = useState(false);
const [isLoggingOut, setIsLoggingOut] = useState(false);  
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
 const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState("");
 const [pwSuccess, setPwSuccess] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
const { toast, toastProps } = useToast();
 
const [profileScreen, setProfileScreen] = useState<"main" | "legal" | "settings" | "changePassword">("main");

  const resolvedCount = useMemo(() => allComplaints.filter((c) => c.status === "completed").length, [allComplaints]);
  const totalCount = useMemo(() => allComplaints.length, [allComplaints]);
  const efficiency = useMemo(() => totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0, [resolvedCount, totalCount]);
  const flaggedCount = useMemo(() => allComplaints.filter((c) => c.flagged && !c.flagResolved).length, [allComplaints]);

const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      // Centralized logout: server revocation (best effort) + full local
      // session cleanup + sync throttle reset.
      await logoutSession();
      router.replace("/(auth)/login" as any);
    } catch {
      setIsLoggingOut(false);
    }
  }, [router, isLoggingOut]);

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
      const uri = result.assets[0].uri;
      const name = uri.split("/").pop() || `upload_${Date.now()}.jpg`;
      const url = await uploadPhotoViaBackend(uri, 'profile', name);
const token = await getValidAccessToken();
      await fetch(`${process.env.EXPO_PUBLIC_BASE_URL}/auth/update-profile`,{
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ photoUrl: url }),
      });
toast("Profile photo updated!", "success");
    } catch (e: any) {
      toast(e.message || "Failed to upload photo.", "error");
    }
  }, []);

const MENU_ITEMS = useMemo(() => [
    { icon: "settings-outline", label: "Settings", color: "#8b5cf6", onPress: () => setProfileScreen("settings") },
    { icon: "information-circle-outline", label: "Legal", color: "#0ea5e9", onPress: () => setProfileScreen("legal") },
  ], []);

const renderLegal = () => (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => setProfileScreen("main")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
          <Text style={styles.headerTitle}>Legal</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}>
        <View style={styles.menuSection}>
      {[
           { label: "Terms & Conditions", icon: "document-text-outline", type: "terms" },
        { label: "Privacy Policy", icon: "shield-checkmark-outline", type: "privacy" },
     { label: "Copyright", icon: "ribbon-outline", type: "copyright" },

          ].map((item, index) => (
            <TouchableOpacity
              key={index}
              style={styles.menuRow}
              activeOpacity={0.7}
            onPress={() => router.push({ pathname: "/legal/terms-and-conditions", params: { type: item.type } } as any)}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.infoSoft }]}>
                <Ionicons name={item.icon as any} size={18} color={colors.info} />
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );

const renderSettings = () => (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingTop: insets.top + 12, backgroundColor: colors.headerBg, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => setProfileScreen("main")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
          <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}>
        <View style={[styles.menuSection, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SettingsRow
            icon="color-palette-outline"
            iconColor={colors.accent}
            label="Appearance"
            subtitle="Applies across all UniFiX screens"
            valueText={appearanceLabel}
            onPress={() => router.push("/settings/appearance" as any)}
            showDivider
          />
          <TouchableOpacity
            style={styles.menuRow}
            activeOpacity={0.7}
            onPress={() => setProfileScreen("changePassword")}
          >
            <View style={[styles.menuIcon, { backgroundColor: `${colors.accent}18` }]}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.menuLabel, { color: colors.text }]}>Change Password</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );

if (profileScreen === "legal") return renderLegal();
  if (profileScreen === "settings") return renderSettings();
if (profileScreen === "changePassword") return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => setProfileScreen("settings")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
          <Text style={styles.headerTitle}>Change Password</Text>
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}>
        <View style={[styles.menuSection, { padding: 20 }]}>
          <Text style={{ fontSize: 14, color: colors.textSecondary, lineHeight: 22 }}>
            To change your password, please contact the system administrator or use the forgot password option on the login screen.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
return (
<View style={styles.root}>
      <Toast {...toastProps} />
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
          await handleLogout();
        }}
      />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.headerTitle}>Profile</Text>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>

        <View style={styles.profileCard}>
          <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.85} style={styles.avatarWrap}>
            {adminData?.photoUrl ? (
              <Image source={{ uri: adminData.photoUrl }} style={[styles.avatar, { borderWidth: 2, borderColor: colors.accent }]} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{adminData?.fullName?.[0]?.toUpperCase() ?? "A"}</Text>
              </View>
            )}
            <View style={[styles.onlineDot, { backgroundColor: colors.accent, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name="camera" size={11} color={colors.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.profileName}>{adminData?.fullName ?? "Admin"}</Text>
          <Text style={styles.profileEmail}>{adminData?.email ?? "admin@unifix.com"}</Text>
          <View style={styles.roleBadge}>
            <Ionicons name="shield-checkmark" size={13} color={colors.accent} />
            <Text style={styles.roleBadgeText}>Administrator</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{resolvedCount}</Text>
            <Text style={styles.statLabel}>Resolved</Text>
          </View>
          <View style={[styles.statCard, styles.statCardCenter]}>
            <Text style={[styles.statValue, { color: efficiency >= 70 ? colors.accent : colors.warning }]}>{efficiency}%</Text>
            <Text style={styles.statLabel}>Efficiency</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: flaggedCount > 0 ? colors.danger : colors.text }]}>{flaggedCount}</Text>
            <Text style={styles.statLabel}>Flagged</Text>
          </View>
        </View>

        <View style={styles.menuSection}>
          {MENU_ITEMS.map((item, index) => (
            <TouchableOpacity key={index} style={styles.menuRow} onPress={item.onPress} activeOpacity={0.7}>
              <View style={[styles.menuIcon, { backgroundColor: item.color + "18" }]}>
                <Ionicons name={item.icon as any} size={18} color={item.color} />
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>

<TouchableOpacity
          style={[styles.logoutBtn, isLoggingOut && { opacity: 0.6 }]}
          onPress={() => { if (!isLoggingOut) setLogoutModalVisible(true); }}
          activeOpacity={0.85}
          disabled={isLoggingOut}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <Text style={styles.logoutBtnText}>{isLoggingOut ? "Logging out..." : "Log Out"}</Text>
        </TouchableOpacity>

      </ScrollView>

      <Modal visible={pwModalVisible} animationType="slide" transparent onRequestClose={() => setPwModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.pwModalOverlay}>
          <View style={styles.pwModalSheet}>
            <View style={styles.pwModalHandle} />
            <Text style={styles.pwModalTitle}>Change Password</Text>

            <View style={styles.pwInputWrap}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} style={{ marginLeft: 4 }} />
              <TextInput style={styles.pwInput} placeholder="Current password" placeholderTextColor={colors.textMuted} secureTextEntry={!showCurrentPw} value={currentPassword} onChangeText={setCurrentPassword} />
              <TouchableOpacity activeOpacity={0.7} onPress={() => setShowCurrentPw(!showCurrentPw)}>
                <Ionicons name={showCurrentPw ? "eye-off-outline" : "eye-outline"} size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

         

            {pwError ? <Text style={styles.pwError}>{pwError}</Text> : null}
            {pwSuccess ? <Text style={styles.pwSuccess}>{pwSuccess}</Text> : null}

          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
});

const createStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
header: { paddingHorizontal: 20, paddingBottom: 16, backgroundColor: c.bg },
  headerTitle: { fontSize: 26, fontWeight: "800", color: c.text },
  scroll: { flex: 1 },
  profileCard: {
    marginHorizontal: 20,
    backgroundColor: c.card,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  avatarWrap: { position: "relative", marginBottom: 14 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 30, fontWeight: "800", color: c.accent },
  onlineDot: { position: "absolute", bottom: 2, right: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: c.accent, borderWidth: 2, borderColor: c.card },
  profileName: { fontSize: 20, fontWeight: "800", color: c.text, marginBottom: 4 },
  profileEmail: { fontSize: 13, color: c.textSecondary, marginBottom: 12 },
  roleBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.accentSoft, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1.5, borderColor: c.accentBorder },
  roleBadgeText: { fontSize: 12, fontWeight: "700", color: c.accent },
  statsRow: { flexDirection: "row", marginHorizontal: 20, gap: 12, marginBottom: 20 },
  statCard: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  statCardCenter: { borderTopWidth: 2, borderTopColor: c.accent },
  statValue: { fontSize: 24, fontWeight: "800", color: c.text, marginBottom: 4 },
  statLabel: { fontSize: 11, fontWeight: "600", color: c.textSecondary },
  menuSection: { marginHorizontal: 20, backgroundColor: c.card, borderRadius: 18, overflow: "hidden", marginBottom: 14, borderWidth: 1, borderColor: c.border, shadowColor: c.shadow, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  menuRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: c.dividerLight, gap: 12 },
  menuIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: "600", color: c.text },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 20,
    backgroundColor: c.card,
    borderRadius: 16,
    paddingVertical: 16,
    borderWidth: 1.5,
    borderColor: c.dangerBorder,
    marginBottom: 16,
  },
  logoutBtnText: { fontSize: 15, fontWeight: "700", color: c.danger },
  version: { textAlign: "center", fontSize: 12, color: c.textMuted, marginBottom: 8 },
  pwModalOverlay: { flex: 1, backgroundColor: c.modalBackdrop, justifyContent: "flex-end" },
  pwModalSheet: { backgroundColor: c.modalBg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, borderTopWidth: 1, borderColor: c.border },
  pwModalHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: c.border, alignSelf: "center", marginBottom: 20 },
  pwModalTitle: { fontSize: 18, fontWeight: "800", color: c.text, marginBottom: 20, textAlign: "center" },
  pwInputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: c.inputBg, borderRadius: 12, borderWidth: 1.5, borderColor: c.inputBorder, paddingRight: 14, marginBottom: 12, gap: 8 },
  pwInput: { flex: 1, padding: 13, fontSize: 14, color: c.text },
  pwError: { fontSize: 13, color: c.danger, fontWeight: "600", textAlign: "center", marginBottom: 10 },
  pwSuccess: { fontSize: 13, color: c.accent, fontWeight: "600", textAlign: "center", marginBottom: 10 },
  pwBtnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  pwCancelBtn: { flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 12, paddingVertical: 14, alignItems: "center", borderWidth: 1.5, borderColor: c.border },
  pwCancelText: { fontSize: 14, fontWeight: "600", color: c.textSecondary },
  pwSaveBtn: { flex: 1, backgroundColor: c.accent, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  pwSaveText: { fontSize: 14, fontWeight: "700", color: c.white },
});