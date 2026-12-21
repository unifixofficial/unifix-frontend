import { AppIcon } from "@/components/AppIcon";
import { setAccessToken, setRefreshToken } from '@/utils/secureAuth';
import { saveUserCache } from '@/utils/cache';
import { clearUserSession } from '@/utils/session';
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { getAuth, GoogleAuthProvider, signInWithCredential } from "@react-native-firebase/auth";
import Svg, { Path } from "react-native-svg";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, ThemeColors } from "@/theme";
import { UniFiXLogo } from "@/components/ui/UniFiXLogo";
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

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID!;

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const authInFlightRef = useRef(false);
  const passwordInputRef = useRef<TextInput>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, offlineAccess: false });
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

const navigateByUser = async (userData: any, token: string, refreshToken: string) => {
    // Start from a clean slate: clear anything left behind by a previous
    // session (caches, sync cursors, throttle maps, local DB) so home data
    // always reloads for the newly authenticated user.
    await clearUserSession();
    await setAccessToken(token);
    await setRefreshToken(refreshToken);

    let route = "/(student)/Home";
    if (userData.role === "admin") {
      route = "/(admin)/admin-dashboard";
    } else if (userData.role === "staff" && userData.verificationStatus === "approved") {
      route = "/(staff)/staff-dashboard";
    } else if (!userData.profileCompleted) {
      route = "/(auth)/complete-profile";
    }

saveUserCache({
      uid: userData.uid,
      role: userData.role,
      route,
      fullName: userData.fullName || "",
      email: userData.email || "",
      phone: userData.phone || null,
      gender: userData.gender || null,
      photoUrl: userData.photoUrl || null,
      profileCompleted: userData.profileCompleted || false,
      verificationStatus: userData.verificationStatus || null,
      authProvider: userData.authProvider || "email",
    });
    if ((global as any).__unifixShowRoleOverlay) {
      (global as any).__unifixShowRoleOverlay(userData.role);
    }
    router.replace(route as any);
  };
const handleLogin = async () => {
    if (authInFlightRef.current) return;
    setError("");
    setResetMessage("");
    if (!email.trim()) return setError("Please enter your email.");
    if (!password) return setError("Please enter your password.");
    authInFlightRef.current = true;
    setLoading(true);
    try {
      const data = await authAPI.login(email.trim(), password);
      await navigateByUser(data.user, data.token, data.refreshToken);
    } catch (err: any) {
      if (err.code === "GOOGLE_ACCOUNT") {
        setError("Your email is verified with Google. Please continue with Google.");
      } else {
        setError(err.message || "Login failed. Please try again.");
      }
    } finally {
      authInFlightRef.current = false;
      setLoading(false);
    }
  };
  const handleGoogleSignIn = async () => {
    if (authInFlightRef.current) return;
    setError("");
    authInFlightRef.current = true;
    setGoogleLoading(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      await GoogleSignin.signOut();
      const userInfo = await GoogleSignin.signIn();
    const googleIdToken = userInfo.data?.idToken;

      if (!googleIdToken) {
        setError("Google sign-in failed. Please try again.");
        return;
      }

      const googleEmail = userInfo.data?.user?.email ?? "";
      if (!googleEmail.endsWith("@vcet.edu.in")) {
        setError("Only VCET email accounts (@vcet.edu.in) are allowed.");
        await GoogleSignin.signOut();
        return;
      }

   const googleCredential = GoogleAuthProvider.credential(googleIdToken);
      const firebaseResult = await signInWithCredential(getAuth(), googleCredential);
      const firebaseIdToken = await firebaseResult.user.getIdToken();

      const data = await authAPI.googleSignIn(firebaseIdToken);
      const userData = data.user ?? data.data?.user;
      const token = data.token ?? data.data?.token;
      const refreshToken = data.refreshToken ?? data.data?.refreshToken;

if (!userData.role) {
        await clearUserSession();
        await setAccessToken(token);
        await setRefreshToken(refreshToken);
        saveUserCache({
          uid: userData.uid,
          role: userData.role || "",
          fullName: userData.fullName || "",
          email: userData.email || "",
          phone: userData.phone || null,
          gender: userData.gender || null,
          photoUrl: userData.photoUrl || null,
          profileCompleted: false,
          verificationStatus: userData.verificationStatus || null,
          authProvider: userData.authProvider || "google",
        });
        router.replace("/select-role" as any);
        return;
      }

if (!userData.profileCompleted) {
        await clearUserSession();
        await setAccessToken(token);
        await setRefreshToken(refreshToken);
        saveUserCache({
          uid: userData.uid,
          role: userData.role || "",
          fullName: userData.fullName || "",
          email: userData.email || "",
          phone: userData.phone || null,
          gender: userData.gender || null,
          photoUrl: userData.photoUrl || null,
          profileCompleted: false,
          verificationStatus: userData.verificationStatus || null,
          authProvider: userData.authProvider || "google",
        });
        router.replace("/complete-profile" as any);
        return;
      }
      await navigateByUser(userData, token, refreshToken);
    } catch (err: any) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS) {
      } else if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setError("Google Play Services not available on this device.");
      } else if (err.code === "EXISTING_PASSWORD_ACCOUNT") {
        setError("This email already has an existing UniFiX account. Please log in using your email and password below.");
      } else {
        setError(err.message || "Sign-in failed. Please try again.");
      }
    } finally {
      authInFlightRef.current = false;
      setGoogleLoading(false);
    }
  };

const handleForgotPassword = async () => {
    setError("");
    setResetMessage("");
    if (!email.trim()) return setError("Enter your email above, then tap Forgot Password.");
    setForgotLoading(true);
    try {
      await authAPI.forgotPassword(email.trim());
      setResetMessage("OTP sent to your email!");
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        router.push({
          pathname: "/otp-verification",
          params: { email: email.trim(), fullName: "User", password: "", role: "", type: "password-reset" },
        });
      }, 1500);
    } catch (err: any) {
      if (err.code === "GOOGLE_ACCOUNT") {
        setError("Your email is verified with Google. Please continue with Google.");
      } else {
        setError(err.message || "Could not send OTP.");
      }
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <ScrollView
        contentContainerStyle={[
          s.outer,
          { paddingTop: Math.max(insets.top + 28, 52), paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={s.heroSection}>
          <View style={s.logoWrap}>
            <UniFiXLogo size={84} />
          </View>
        </View>

        <View style={s.divider} />

        <View style={s.formSection}>
          <Text style={s.formTitle}>Welcome to UniFiX</Text>
          <Text style={s.formSubtitle}>Sign in to your account</Text>

          <Text style={s.label}>Email Address</Text>
          <View style={s.inputWrap}>
            <AppIcon name="mail-outline" size={17} color={colors.textSecondary} style={s.inputIcon} />
            <TextInput
              style={s.input}
              placeholder="email@vcet.edu.in"
              placeholderTextColor={colors.inputPlaceholder}
              keyboardAppearance={resolvedScheme}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              returnKeyType="next"
              onSubmitEditing={() => passwordInputRef.current?.focus()}
            />
          </View>

          <View style={s.passwordLabelRow}>
            <Text style={s.label}>Password</Text>
            <TouchableOpacity onPress={handleForgotPassword} disabled={forgotLoading}>
              {forgotLoading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Text style={s.forgotText}>Forgot password?</Text>
              )}
            </TouchableOpacity>
          </View>
          <View style={s.inputWrap}>
            <AppIcon name="lock-closed-outline" size={17} color={colors.textSecondary} style={s.inputIcon} />
            <TextInput
              ref={passwordInputRef}
              style={s.input}
              placeholder="Enter your password"
              placeholderTextColor={colors.inputPlaceholder}
              keyboardAppearance={resolvedScheme}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={s.eyeBtn}>
              <AppIcon name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}
          {resetMessage ? (
            <View style={s.successBox}>
              <Text style={s.successText}>{resetMessage}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[s.loginBtn, (loading || googleLoading) && s.btnDisabled]}
            onPress={handleLogin}
            disabled={loading || googleLoading}
            activeOpacity={0.85}
          >
            {loading ? <ActivityIndicator color={(loading || googleLoading) ? colors.disabledText : colors.onPrimary} /> : <Text style={[s.loginBtnText, (loading || googleLoading) && { color: colors.disabledText }]}>Log In</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={s.signupRow}
            onPress={() => router.replace("/signup")}
          >
            <Text style={s.signupText}>{"Don't have an account? "}</Text>
            <Text style={s.signupLink}>Sign Up</Text>
          </TouchableOpacity>

          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerLabel}>or continue with</Text>
            <View style={s.dividerLine} />
          </View>

          <TouchableOpacity
            style={[s.googleBtn, (googleLoading || loading) && s.btnDisabled]}
            onPress={handleGoogleSignIn}
            disabled={googleLoading || loading}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <>
            <Svg width={20} height={20} viewBox="0 0 48 48">
                  <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </Svg>
                <Text style={s.googleBtnText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={s.footerWrap}>
          <Text style={s.footerLabel}>By continuing, you agree to our</Text>
          <TouchableOpacity onPress={() => router.push("/legal/terms-and-conditions" as any)}>
            <Text style={s.footerLink}>Terms & Conditions</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  outer: { flexGrow: 1, backgroundColor: c.bg, paddingHorizontal: 24 },
  heroSection: { alignItems: "center", paddingBottom: 24 },
  logoWrap: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: "#FFFFFF",
    borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center",
    overflow: "hidden",
  },
  divider: { height: 1, backgroundColor: c.dividerLight, marginBottom: 24 },
  formSection: { width: "100%", marginBottom: 20 },
  formTitle: { fontSize: 22, fontWeight: "800", color: c.text, marginBottom: 4, letterSpacing: -0.3 },
  formSubtitle: { fontSize: 14, color: c.textSecondary, marginBottom: 24 },
  label: { fontSize: 13, fontWeight: "600", color: c.text, marginBottom: 8, marginTop: 14 },
  passwordLabelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14, marginBottom: 8 },
  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: c.inputBg, borderRadius: 12, borderWidth: 1, borderColor: c.inputBorder, paddingHorizontal: 14 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 14 },
  eyeBtn: { padding: 6 },
  forgotText: { color: c.accent, fontSize: 13, fontWeight: "600" },
  errorBox: { backgroundColor: c.dangerSoft, borderRadius: 10, padding: 12, marginTop: 14, borderWidth: 1, borderColor: c.dangerBorder },
  errorText: { color: c.danger, fontSize: 13, textAlign: "center", fontWeight: "500" },
  successBox: { backgroundColor: c.accentSoft, borderRadius: 10, padding: 12, marginTop: 14, borderWidth: 1, borderColor: c.accentBorder },
  successText: { color: c.accent, fontSize: 13, textAlign: "center", fontWeight: "500" },
  loginBtn: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 15, alignItems: "center", marginTop: 22 },
  btnDisabled: { backgroundColor: c.disabledBg },
  loginBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700", letterSpacing: 0.2 },
  signupRow: { flexDirection: "row", justifyContent: "center", marginTop: 18 },
  signupText: { fontSize: 14, color: c.textSecondary },
  signupLink: { fontSize: 14, color: c.accent, fontWeight: "700" },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: c.divider },
  dividerLabel: { fontSize: 12, color: c.textSecondary, fontWeight: "500" },
  googleBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: c.card, borderRadius: 12, paddingVertical: 14,
    borderWidth: 1, borderColor: c.border, gap: 12,
  },

  googleBtnText: { fontSize: 15, fontWeight: "600", color: c.text },
  footerWrap: { alignItems: "center", gap: 4, paddingTop: 8 },
  footerLabel: { fontSize: 12, color: c.textSecondary },
  footerLink: { fontSize: 12, color: c.accent, fontWeight: "700", textDecorationLine: "underline" },
});