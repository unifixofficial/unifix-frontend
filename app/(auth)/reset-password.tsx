import { AppIcon } from "@/components/AppIcon";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, ThemeColors } from "@/theme";
import {
  ActivityIndicator,
  KeyboardAvoidingView, Platform,
  ScrollView, StatusBar,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View,
} from "react-native";
import { authAPI } from "../../services/api";

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams();
  const email = (params.email as string) || "";
  const otp = (params.otp as string) || "";
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const confirmPasswordRef = useRef<TextInput>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const handleResetPassword = async () => {
    setError("");
    setSuccess("");
    if (!newPassword.trim()) return setError("Please enter new password.");
    if (newPassword.length < 6) return setError("Password must be at least 6 characters.");
    if (newPassword !== confirmPassword) return setError("Passwords do not match.");
    if (!email || !otp) return setError("Invalid reset session. Please start over.");
    setLoading(true);
    try {
      await authAPI.verifyResetOtp(email, otp, newPassword);
      setSuccess("Password reset successfully!");
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = setTimeout(() => router.replace("/login"), 1500);
    } catch (err: any) {
      setError(err.message || "Password reset failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const rules = [
    { label: "At least 6 characters", ok: newPassword.length >= 6 },
    { label: "Passwords match",       ok: newPassword === confirmPassword && confirmPassword.length > 0 },
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={[s.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity onPress={() => router.replace("/login")} style={s.backBtn}>
          <AppIcon name="arrow-back" size={18} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>UniFiX</Text>
        <View style={{ width: 36 }} />
      </View>
      <ScrollView contentContainerStyle={[s.outer, { paddingBottom: Math.max(insets.bottom + 24, 48) }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>

        <View style={s.heroSection}>
          <View style={s.iconWrap}>
            <AppIcon name="lock-open-outline" size={28} color={colors.accent} />
          </View>
          <Text style={s.title}>Create New Password</Text>
          <Text style={s.subtitle}>Enter a new password for your account</Text>
          <Text style={s.emailText}>{email}</Text>
        </View>

        <Text style={s.label}>New Password</Text>
        <View style={s.inputWrap}>
          <AppIcon name="lock-closed-outline" size={17} color={colors.textSecondary} style={s.inputIcon} />
          <TextInput
            style={s.input}
            placeholder="Enter new password"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry={!showNew}
            returnKeyType="next"
            onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            editable={!loading}
          />
          <TouchableOpacity onPress={() => setShowNew(!showNew)} style={s.eyeBtn}>
            <AppIcon name={showNew ? "eye-off-outline" : "eye-outline"} size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={s.label}>Confirm Password</Text>
        <View style={s.inputWrap}>
          <AppIcon name="lock-closed-outline" size={17} color={colors.textSecondary} style={s.inputIcon} />
          <TextInput
            ref={confirmPasswordRef}
            style={s.input}
            placeholder="Confirm new password"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            returnKeyType="done"
            onSubmitEditing={handleResetPassword}
            editable={!loading}
          />
          <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)} style={s.eyeBtn}>
            <AppIcon name={showConfirm ? "eye-off-outline" : "eye-outline"} size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={s.rulesBox}>
          {rules.map((r) => (
            <View key={r.label} style={s.ruleRow}>
              <AppIcon name={r.ok ? "checkmark-circle" : "ellipse-outline"} size={14} color={r.ok ? colors.accent : colors.textSecondary} />
              <Text style={[s.ruleText, { color: r.ok ? colors.accent : colors.textSecondary }]}>{r.label}</Text>
            </View>
          ))}
        </View>

        {error ? (
          <View style={s.errorBox}>
            <AppIcon name="alert-circle-outline" size={15} color={colors.danger} style={{ marginRight: 6 }} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View style={s.successBox}>
            <AppIcon name="checkmark-circle-outline" size={15} color={colors.accent} style={{ marginRight: 6 }} />
            <Text style={s.successText}>{success}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[s.resetBtn, loading && s.btnDisabled]}
          onPress={handleResetPassword}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={colors.disabledText} />
            : <Text style={[s.resetBtnText, loading && { color: colors.disabledText }]}>Reset Password</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={s.backRow} onPress={() => router.replace("/login")}>
          <AppIcon name="arrow-back-outline" size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
          <Text style={s.backText}>Back to login</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  outer: { flexGrow: 1, backgroundColor: c.bg, paddingHorizontal: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 8, backgroundColor: c.bg },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  heroSection: { alignItems: "center", paddingTop: 24, paddingBottom: 32 },
  iconWrap: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.accentSoft, borderWidth: 1, borderColor: c.accentBorder, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  title: { fontSize: 26, fontWeight: "800", color: c.text, marginBottom: 8, letterSpacing: -0.3 },
  subtitle: { fontSize: 14, color: c.textSecondary, textAlign: "center", marginBottom: 4 },
  emailText: { fontSize: 14, fontWeight: "700", color: c.text, textAlign: "center" },
  label: { fontSize: 13, fontWeight: "600", color: c.text, marginBottom: 8, marginTop: 16 },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: c.inputBg, borderRadius: 12, borderWidth: 1, borderColor: c.inputBorder, paddingHorizontal: 14 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 14 },
  eyeBtn: { padding: 6 },
  rulesBox: { backgroundColor: c.card, borderRadius: 10, padding: 14, marginTop: 14, gap: 8, borderWidth: 1, borderColor: c.borderSubtle },
  ruleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ruleText: { fontSize: 13, fontWeight: "500" },
  errorBox: { flexDirection: "row", alignItems: "center", backgroundColor: c.dangerSoft, borderRadius: 10, padding: 12, marginTop: 14, borderWidth: 1, borderColor: c.dangerBorder },
  errorText: { color: c.danger, fontSize: 13, fontWeight: "500", flex: 1 },
  successBox: { flexDirection: "row", alignItems: "center", backgroundColor: c.accentSoft, borderRadius: 10, padding: 12, marginTop: 14, borderWidth: 1, borderColor: c.accentBorder },
  successText: { color: c.accent, fontSize: 13, fontWeight: "500", flex: 1 },
  resetBtn: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 15, alignItems: "center", marginTop: 24 },
  btnDisabled: { backgroundColor: c.disabledBg },
  resetBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  backRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 18 },
  backText: { fontSize: 13, color: c.textSecondary, fontWeight: "500" },
});