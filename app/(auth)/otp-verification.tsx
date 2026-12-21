import { AppIcon } from "@/components/AppIcon";
import { router, useLocalSearchParams } from "expo-router";
import { setAccessToken, setRefreshToken } from '@/utils/secureAuth';
import { clearUserSession } from '@/utils/session';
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

export default function OTPVerificationScreen() {
  const params = useLocalSearchParams();
  const email = (params.email as string) || "";
  const fullName = (params.fullName as string) || "";
  const password = (params.password as string) || "";
  const role = (params.role as string) || "";
  const type = (params.type as string) || "email-verification";

  const insets = useSafeAreaInsets();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [error, setError] = useState("");
  const inputs = useRef<any[]>([]);

  useEffect(() => {
    if (canResend) return;
    const interval = setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          setCanResend(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [canResend]);

  const handleOtpChange = (val: string, idx: number) => {
    const cleaned = val.replace(/[^0-9]/g, "").slice(0, 1);
    const newOtp = [...otp];
    newOtp[idx] = cleaned;
    setOtp(newOtp);
    if (cleaned && idx < 5) inputs.current[idx + 1]?.focus();
  };

  const handleKeyPress = (e: any, idx: number) => {
    if (e.nativeEvent.key === "Backspace" && !otp[idx] && idx > 0) {
      inputs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyOTP = async () => {
    setError("");
    const code = otp.join("");
    if (code.length !== 6) return setError("Please enter the complete 6-digit OTP.");
    setLoading(true);
    try {
      if (type === "email-verification") {
   const data = await authAPI.verifyOtp(email, code, fullName, password, role);
        await clearUserSession();
        await setAccessToken(data.token);
        await setRefreshToken(data.refreshToken);
        router.replace("/complete-profile");
      } else if (type === "password-reset") {
        await authAPI.validateResetOtp(email, code);
        router.push({ pathname: "/reset-password", params: { email, otp: code } });
      }
    } catch (err: any) {
      setError(err.message || "Verification failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    setResending(true);
    setError("");
    try {
      await authAPI.resendOtp(email, fullName || "User", type === "email-verification" ? "email-verification" : "password-reset");
      setTimer(60);
      setCanResend(false);
      setOtp(["", "", "", "", "", ""]);
      inputs.current[0]?.focus();
    } catch (err: any) {
      setError(err.message || "Failed to resend OTP");
    } finally {
      setResending(false);
    }
  };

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
            <AppIcon name="mail-unread-outline" size={28} color={colors.accent} />
          </View>
          <Text style={s.title}>Verify Email</Text>
          <Text style={s.subtitle}>{"We've sent a 6-digit code to"}</Text>
          <Text style={s.emailText}>{email}</Text>
        </View>

        <View style={s.otpRow}>
          {otp.map((digit, idx) => (
            <TextInput
              key={idx}
              ref={(ref) => { inputs.current[idx] = ref; }}
              style={[s.otpBox, digit ? s.otpBoxFilled : null]}
              value={digit}
              onChangeText={(val) => handleOtpChange(val, idx)}
              onKeyPress={(e) => handleKeyPress(e, idx)}
              keyboardType="number-pad"
              keyboardAppearance={resolvedScheme}
              returnKeyType={idx === 5 ? "done" : "next"}
              onSubmitEditing={idx === 5 ? handleVerifyOTP : undefined}
              maxLength={1}
              selectTextOnFocus
            />
          ))}
        </View>

        {error ? (
          <View style={s.errorBox}>
            <AppIcon name="alert-circle-outline" size={15} color={colors.danger} style={{ marginRight: 6 }} />
            <Text style={s.errorText}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity style={[s.verifyBtn, loading && s.btnDisabled]} onPress={handleVerifyOTP} disabled={loading} activeOpacity={0.85}>
          {loading ? <ActivityIndicator color={colors.disabledText} /> : <Text style={[s.verifyBtnText, loading && { color: colors.disabledText }]}>Verify Code</Text>}
        </TouchableOpacity>

        <View style={s.resendRow}>
          <Text style={s.resendLabel}>{"Didn't receive the code? "}</Text>
          {!canResend ? (
            <View style={s.timerWrap}>
              <AppIcon name="time-outline" size={13} color={colors.accent} style={{ marginRight: 3 }} />
              <Text style={s.timerText}>Resend in {timer}s</Text>
            </View>
          ) : (
            <TouchableOpacity onPress={handleResendOTP} disabled={resending}>
              <Text style={s.resendLink}>{resending ? "Resending..." : "Resend OTP"}</Text>
            </TouchableOpacity>
          )}
        </View>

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
  otpRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginBottom: 24 },
  otpBox: { flex: 1, height: 52, borderRadius: 10, borderWidth: 1, borderColor: c.inputBorder, backgroundColor: c.inputBg, textAlign: "center", fontSize: 22, fontWeight: "700", color: c.text },
  otpBoxFilled: { borderColor: c.accent, backgroundColor: c.accentSoft, color: c.accent },
  errorBox: { flexDirection: "row", alignItems: "center", backgroundColor: c.dangerSoft, borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: c.dangerBorder },
  errorText: { color: c.danger, fontSize: 13, fontWeight: "500", flex: 1 },
  verifyBtn: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 15, alignItems: "center", marginBottom: 24 },
  btnDisabled: { backgroundColor: c.disabledBg },
  verifyBtnText: { color: c.onPrimary, fontSize: 15, fontWeight: "700" },
  resendRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", flexWrap: "wrap", marginBottom: 16 },
  resendLabel: { fontSize: 13, color: c.textSecondary },
  timerWrap: { flexDirection: "row", alignItems: "center" },
  timerText: { fontSize: 13, color: c.accent, fontWeight: "600" },
  resendLink: { fontSize: 13, color: c.accent, fontWeight: "700" },
  backRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingTop: 4 },
  backText: { fontSize: 13, color: c.textSecondary, fontWeight: "500" },
});