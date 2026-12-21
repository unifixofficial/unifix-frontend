import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, ThemeColors } from "@/theme";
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
import { authAPI } from "../../services/api";

type Role = "student" | "teacher" | "staff";

const ROLE_OPTIONS: {
  label: string;
  value: Role;
  icon: AppIconName;
}[] = [
  { label: "Student", value: "student", icon: "school-outline" },
  { label: "Teacher", value: "teacher", icon: "person-outline" },
  { label: "Staff", value: "staff", icon: "construct-outline" },
];

export default function SignupScreen() {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);

  const validateEmail = (emailVal: string, selectedRole: Role): boolean => {
    if (selectedRole === "student" || selectedRole === "teacher") {
      return emailVal.trim().toLowerCase().endsWith("@vcet.edu.in");
    }
    return true;
  };

  const handleSignup = async () => {
    setError("");
    if (!name.trim()) return setError("Please enter your full name.");
    if (!email.trim()) return setError("Please enter your email.");
    if (!role) return setError("Please select a role.");
    if (!password) return setError("Please enter a password.");
    if (password.length < 6)
      return setError("Password must be at least 6 characters.");
    if (password !== confirmPassword)
      return setError("Passwords do not match.");
    if (!validateEmail(email, role)) {
      return setError(
        role === "student"
          ? "Students must use a @vcet.edu.in email."
          : "Teachers must use a @vcet.edu.in email.",
      );
    }
    if (!agreedToTerms)
      return setError("Please accept the Terms & Conditions to continue.");
    setLoading(true);
    try {
      await authAPI.signup(
        name.trim(),
        email.trim().toLowerCase(),
        password,
        role,
      );
      router.push({
        pathname: "/otp-verification",
        params: {
          email: email.trim().toLowerCase(),
          fullName: name.trim(),
          password,
          role,
          type: "email-verification",
        },
      });
    } catch (err: any) {
      setError(err.message || "Signup failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={[s.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <TouchableOpacity
          onPress={() => router.replace("/login")}
          style={s.backBtn}
        >
          <AppIcon name="arrow-back" size={18} color={colors.text} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>UniFiX</Text>
        <View style={{ width: 36 }} />
      </View>
      <ScrollView
        contentContainerStyle={[s.outer, { paddingBottom: Math.max(insets.bottom + 24, 48) }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.titleSection}>
          <Text style={s.title}>Create Account</Text>
          <Text style={s.subtitle}>Join the UniFiX community today</Text>
        </View>
        <Text style={s.label}>Full Name</Text>
        <View style={s.inputWrap}>
          <AppIcon
            name="person-outline"
            size={18}
            color={colors.textSecondary}
            style={s.inputIcon}
          />
          <TextInput
            style={s.input}
            placeholder="Enter your full name"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            editable={!loading}
          />
        </View>
        <Text style={s.label}>College Email</Text>
        <View style={s.inputWrap}>
          <AppIcon
            name="mail-outline"
            size={18}
            color={colors.textSecondary}
            style={s.inputIcon}
          />
          <TextInput
            ref={emailRef}
            style={s.input}
            placeholder="email@vcet.edu.in"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!loading}
          />
        </View>
        <Text style={s.label}>Select Role</Text>
        <View style={s.roleRow}>
          {ROLE_OPTIONS.map((r) => {
            const active = role === r.value;
            return (
              <TouchableOpacity
                key={r.value}
                style={[s.roleCard, active && s.roleCardActive]}
                onPress={() => setRole(r.value)}
                disabled={loading}
                activeOpacity={0.85}
              >
                <AppIcon
                  name={r.icon}
                  size={28}
                  color={active ? colors.accent : colors.textSecondary}
                />
                <Text style={[s.roleLabel, active && s.roleLabelActive]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {role ? (
          <View style={s.infoBox}>
            <AppIcon
              name="information-circle-outline"
              size={16}
              color={colors.accent}
              style={{ marginTop: 1 }}
            />
            <Text style={s.infoText}>
              {role === "student"
                ? "Student access allows you to submit campus repair requests and track maintenance updates in real-time."
                : role === "teacher"
                  ? "Teachers must use a @vcet.edu.in email address."
                  : "Maintenance staff can use any valid email address."}
            </Text>
          </View>
        ) : null}
        <Text style={s.label}>Password</Text>
        <View style={s.inputWrap}>
          <AppIcon
            name="lock-closed-outline"
            size={18}
            color={colors.textSecondary}
            style={s.inputIcon}
          />
          <TextInput
            ref={passwordRef}
            style={s.input}
            placeholder="••••••••"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPass}
            returnKeyType="next"
            onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            editable={!loading}
          />
          <TouchableOpacity
            onPress={() => setShowPass(!showPass)}
            style={s.eyeBtn}
          >
            <AppIcon
              name={showPass ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
        <Text style={s.label}>Confirm Password</Text>
        <View style={s.inputWrap}>
          <AppIcon
            name="lock-closed-outline"
            size={18}
            color={colors.textSecondary}
            style={s.inputIcon}
          />
          <TextInput
            ref={confirmPasswordRef}
            style={s.input}
            placeholder="••••••••"
            placeholderTextColor={colors.inputPlaceholder}
            keyboardAppearance={resolvedScheme}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            returnKeyType="done"
            onSubmitEditing={handleSignup}
            editable={!loading}
          />
          <TouchableOpacity
            onPress={() => setShowConfirm(!showConfirm)}
            style={s.eyeBtn}
          >
            <AppIcon
              name={showConfirm ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={s.termsRow}
          onPress={() => setAgreedToTerms(!agreedToTerms)}
          disabled={loading}
          activeOpacity={0.7}
        >
          <View style={[s.checkbox, agreedToTerms && s.checkboxChecked]}>
            {agreedToTerms && (
              <AppIcon name="checkmark" size={13} color={colors.onPrimary} />
            )}
          </View>
          <Text style={s.termsText}>
            I agree to the{" "}
            <Text
              style={s.termsLink}
              onPress={(e) => {
                e.stopPropagation();
                router.push("/legal/terms-and-conditions?type=terms");
              }}
            >
              Terms & Conditions
            </Text>
          </Text>
        </TouchableOpacity>
        {error ? (
          <View style={s.errorBox}>
            <Text style={s.errorText}>{error}</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={[s.signupBtn, (loading || !agreedToTerms) && s.btnDisabled]}
          onPress={handleSignup}
          disabled={loading || !agreedToTerms}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={colors.disabledText} />
          ) : (
            <Text style={[s.signupBtnText, (loading || !agreedToTerms) && { color: colors.disabledText }]}>
              Sign Up
            </Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={s.loginRow}
          onPress={() => router.replace("/login")}
          disabled={loading}
        >
          <Text style={s.loginText}>Already have an account? </Text>
          <Text style={s.loginLink}>Log in</Text>
        </TouchableOpacity>
        <View style={s.footerRow}>
          <TouchableOpacity
            onPress={() => router.push("/legal/terms-and-conditions?type=terms")}
          >
            <Text style={s.footerText}>Terms & Conditions</Text>
          </TouchableOpacity>
          <Text style={s.footerDot}> · </Text>
          <TouchableOpacity
            onPress={() => router.push("/legal/terms-and-conditions?type=privacy")}
          >
            <Text style={s.footerText}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  outer: {
    flexGrow: 1,
    backgroundColor: c.bg,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 10,
    backgroundColor: c.bg,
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
  titleSection: { paddingTop: 12, paddingBottom: 20 },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: c.text,
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  subtitle: { fontSize: 14, color: c.textSecondary },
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
    borderWidth: 1,
    borderColor: c.inputBorder,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 14 },
  eyeBtn: { padding: 6 },
  roleRow: { flexDirection: "row", gap: 10 },
  roleCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
    borderRadius: 12,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.border,
    gap: 8,
  },
  roleCardActive: { backgroundColor: c.accentSoft, borderColor: c.accent },
  roleLabel: { fontSize: 12, fontWeight: "600", color: c.textSecondary },
  roleLabelActive: { color: c.accent, fontWeight: "700" },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: c.accentSoft,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  infoText: {
    fontSize: 13,
    color: c.accent,
    fontWeight: "400",
    flex: 1,
    lineHeight: 20,
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: c.textSecondary,
    backgroundColor: c.inputBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  checkboxChecked: { backgroundColor: c.primary, borderColor: c.primary },
  termsText: { fontSize: 13, color: c.textSecondary, flex: 1, lineHeight: 20 },
  termsLink: {
    color: c.accent,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  errorBox: {
    backgroundColor: c.dangerSoft,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: c.dangerBorder,
  },
  errorText: {
    color: c.danger,
    fontSize: 13,
    textAlign: "center",
    fontWeight: "500",
  },
  signupBtn: {
    backgroundColor: c.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 20,
  },
  btnDisabled: { backgroundColor: c.disabledBg },
  signupBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  loginRow: { flexDirection: "row", justifyContent: "center", marginTop: 20 },
  loginText: { fontSize: 14, color: c.textSecondary },
  loginLink: { fontSize: 14, color: c.accent, fontWeight: "700" },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
  },
  footerText: { fontSize: 12, color: c.textSecondary },
  footerDot: { fontSize: 12, color: c.textSecondary },
});
