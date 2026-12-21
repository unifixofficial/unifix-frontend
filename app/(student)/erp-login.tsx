import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { Image as ExpoImage } from "expo-image";
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isErpFeatureEnabled } from '@/constants/erpConfig';
import { useErpTheme } from '@/constants/erpTheme';
import { erpAPI } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { setErpSessionId, setSavedErpCredentials, getAccessToken, getAccessTokenUid } from '@/utils/secureAuth';
import { resolveUnauthorizedErpRoute } from '@/hooks/useErpScreenGuard';

const VCET_LOGO = require('@/assets/images/vcet.jpeg');

export default function ErpLoginScreen() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const passwordInputRef = useRef<TextInput>(null);
  const inFlightRef = useRef(false);
  const erpEnabled = isErpFeatureEnabled();

  useEffect(() => {
    let active = true;
    const enforceRole = async () => {
      const cached = loadUserCache();
      if (cached?.role) {
        const redirectTarget = resolveUnauthorizedErpRoute(cached.role);
        if (redirectTarget) {
          router.replace(redirectTarget as any);
        }
        return;
      }

      const token = await getAccessToken();
      if (!active) return;
      if (!token) {
        router.replace('/(auth)/login' as any);
      } else {
        const postTokenCache = loadUserCache();
        const target = resolveUnauthorizedErpRoute(postTokenCache?.role);
        if (target) {
          router.replace(target as any);
        }
      }
    };

    void enforceRole();
    return () => {
      active = false;
    };
  }, [router]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(student)/Home' as any);
    }
    return true;
  }, [router]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => sub.remove();
  }, [handleBack]);

  const handleLogin = useCallback(async () => {
    if (inFlightRef.current || loading) return;
    setError('');

    if (!erpEnabled) {
      setError('VCET ERP integration is currently disabled pending verification.');
      return;
    }

    const trimmedId = loginId.trim();
    if (!trimmedId) {
      setError('Please enter your VCET ERP Login ID.');
      return;
    }
    if (!password) {
      setError('Please enter your VCET ERP Password.');
      return;
    }

    inFlightRef.current = true;
    setLoading(true);
    try {
      const res = await erpAPI.login(trimmedId, password);
      const sessionId = res?.erpSessionId ?? res?.data?.erpSessionId;
      if (!sessionId) {
        setError('Unable to start ERP session. Please try again.');
        return;
      }
      await setErpSessionId(sessionId);
      const cachedUid = loadUserCache()?.uid ?? (await getAccessTokenUid());
      if (cachedUid) {
        await setSavedErpCredentials(cachedUid, trimmedId, password);
      }
      setPassword('');
      router.replace('/(student)/erp-dashboard' as any);
    } catch (err: any) {
      if (err?.code === 'ERP_INTEGRATION_DISABLED' || err?.code === 'ERP_CLIENT_NOT_CONFIGURED') {
        setError('VCET ERP integration is not active yet. Official portal verification is pending.');
      } else {
        setError(err?.message || 'ERP login failed. Please check your credentials and try again.');
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [erpEnabled, loading, loginId, password, router]);

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.bg}
      />

      {/* Top Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 10,
            borderBottomColor: palette.border,
            backgroundColor: palette.card,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <AppIcon name="arrow-back" size={20} color={palette.text} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.headerTitle, { color: palette.text }]}>VCET ERP Login</Text>
          <Text style={[styles.headerSub, { color: palette.subtext }]}>erp.vcet.edu.in</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentColumn}>
            {/* Hero Logo & Title */}
            <View style={styles.heroWrap}>
              <View
                style={[
                  styles.heroIconWrap,
                  {
                    backgroundColor: '#FFFFFF',
                    borderColor: palette.isDark ? palette.border : palette.accentBorder,
                  },
                ]}
              >
                <ExpoImage
                  source={VCET_LOGO}
                  style={styles.heroLogo}
                  contentFit="contain"
                  accessibilityLabel="VCET College Logo"
                />
              </View>
              <Text style={[styles.title, { color: palette.text }]}>
                Sign in with VCET ERP
              </Text>
              <Text style={[styles.subtitle, { color: palette.subtext }]}>
                Use your official VCET ERP credentials to view your attendance and academic details.
              </Text>
            </View>

            {!erpEnabled && (
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: palette.warningSoft, borderColor: palette.warning },
                ]}
              >
                <AppIcon name="information-circle-outline" size={18} color={palette.warning} />
                <Text style={[styles.noticeText, { color: palette.text }]}>
                  VCET ERP integration is currently disabled until official portal verification is completed.
                </Text>
              </View>
            )}

            {erpEnabled && reason === 'credentials_changed' && (
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: palette.warningSoft, borderColor: palette.warning },
                ]}
              >
                <AppIcon name="key-outline" size={18} color={palette.warning} />
                <Text style={[styles.noticeText, { color: palette.text }]}>
                  Your VCET ERP credentials were rejected by the portal (your password may have changed). Saved credentials were cleared — please sign in with your updated password.
                </Text>
              </View>
            )}

            {/* Form Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              {!!error && (
                <View
                  style={[
                    styles.errorBox,
                    { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                  ]}
                >
                  <AppIcon name="alert-circle-outline" size={18} color={palette.danger} />
                  <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                </View>
              )}

              <Text style={[styles.label, { color: palette.text }]}>VCET ERP Login ID</Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: palette.inputBg, borderColor: palette.inputBorder },
                ]}
              >
                <AppIcon
                  name="person-outline"
                  size={18}
                  color={palette.muted}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, { color: palette.text }]}
                  placeholder="Enter your ERP Login ID"
                  placeholderTextColor={palette.inputPlaceholder}
                  keyboardAppearance={palette.isDark ? 'dark' : 'light'}
                  value={loginId}
                  onChangeText={(val) => {
                    setLoginId(val);
                    if (error) setError('');
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading && erpEnabled}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                />
              </View>

              <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>
                VCET ERP Password
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: palette.inputBg, borderColor: palette.inputBorder },
                ]}
              >
                <AppIcon
                  name="lock-closed-outline"
                  size={18}
                  color={palette.muted}
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={passwordInputRef}
                  style={[styles.input, { color: palette.text }]}
                  placeholder="Enter your ERP password"
                  placeholderTextColor={palette.inputPlaceholder}
                  keyboardAppearance={palette.isDark ? 'dark' : 'light'}
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (error) setError('');
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading && erpEnabled}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeBtn}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <AppIcon
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={palette.subtext}
                  />
                </TouchableOpacity>
              </View>

              <Text style={[styles.consentNote, { color: palette.textSecondary }]}>
                By signing in, your VCET ERP credentials are encrypted on this device (Expo SecureStore) to keep you connected automatically.
              </Text>

              <TouchableOpacity
                style={[
                  styles.loginBtn,
                  { backgroundColor: (loading || !erpEnabled) ? palette.disabledBg : palette.primary },
                ]}
                onPress={handleLogin}
                disabled={loading || !erpEnabled}
                activeOpacity={0.85}
              >
                {loading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={palette.disabledText} />
                    <Text style={[styles.loginBtnText, { color: palette.disabledText }]}>Connecting to VCET ERP...</Text>
                  </View>
                ) : (
                  <Text style={[styles.loginBtnText, { color: !erpEnabled ? palette.disabledText : palette.onPrimary }]}>Login to ERP</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Privacy Assurance */}
            <View
              style={[
                styles.privacyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <AppIcon name="shield-checkmark-outline" size={18} color={palette.accent} />
              <Text style={[styles.privacyText, { color: palette.subtext }]}>
                Read-only access. Credentials stay encrypted on this device (Expo SecureStore) solely for automatic ERP session renewal and are never saved on UniFiX servers, databases, or logs. Disconnecting ERP clears saved credentials immediately while keeping UniFiX active.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 11,
    marginTop: 1,
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  contentColumn: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  heroWrap: {
    alignItems: 'center',
    marginBottom: 22,
  },
  heroIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    overflow: 'hidden',
    marginBottom: 14,
  },
  heroLogo: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
    paddingHorizontal: 8,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 48,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
  },
  consentNote: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 12,
  },
  loginBtn: {
    marginTop: 20,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnDisabled: {
    opacity: 0.55,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loginBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  privacyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginTop: 16,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
});
