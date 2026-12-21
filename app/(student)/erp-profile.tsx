import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skeleton } from 'moti/skeleton';
import ConfirmModal from '@/components/ConfirmModal';
import { ErpHeader } from '@/components/erp/ErpHeader';
import { ErpStateView } from '@/components/erp/ErpStateView';
import { useErpTheme } from '@/constants/erpTheme';
import { useErpScreenGuard } from '@/hooks/useErpScreenGuard';
import { erpAPI, isErpSessionExpiredError } from '@/services/api';
import { loadUserCache } from '@/utils/cache';
import { clearErpLocalState, isErpCacheFresh, loadErpResourceCache, saveErpResourceCache } from '@/utils/erpCache';
import { clearAllErpAuth } from '@/utils/secureAuth';

type ProfilePayload = {
  name: string | null;
  rollNumber: string | null;
  grNumber: string | null;
  universityPrn: string | null;
  email: string | null;
  mobile: string | null;
  dob: string | null;
  gender: string | null;
  bloodGroup: string | null;
  category: string | null;
  department: string | null;
  courseCode: string | null;
  division: string | null;
  batch: string | null;
  semester: string | null;
  totalSemesters: number | null;
  passingYear: string | null;
  instituteName: string | null;
  universityName: string | null;
};

export default memo(function ErpProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = useErpTheme();
  const { handleBack, handleErpSessionExpired } = useErpScreenGuard();

  const [uid] = useState(() => loadUserCache()?.uid ?? '');
  const [profile, setProfile] = useState<ProfilePayload | null>(() =>
    uid ? loadErpResourceCache<ProfilePayload>(uid, 'profile')?.data ?? null : null
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => {
    const cachedPhoto = uid
      ? loadErpResourceCache<{ hasPhoto: boolean; photoDataUrl: string | null }>(uid, 'profile_photo_v2')?.data
      : null;
    return cachedPhoto?.hasPhoto && cachedPhoto?.photoDataUrl ? cachedPhoto.photoDataUrl : null;
  });
  const photoRef = useRef<string | null>(photoUrl);
  photoRef.current = photoUrl;
  const profileRef = useRef<ProfilePayload | null>(profile);
  profileRef.current = profile;
  const [loading, setLoading] = useState(() => !profile);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoutModal, setLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh && !profileRef.current) setLoading(true);
      setError(null);
      const profileEntry = uid ? loadErpResourceCache<ProfilePayload>(uid, 'profile') : null;
      // Fresh cache: skip the ERP round-trip. Pull-to-refresh (isRefresh) and
      // stale/missing cache still hit the upstream, exactly like the dashboard.
      if (!isRefresh && profileEntry?.data && isErpCacheFresh(profileEntry.savedAt)) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const shouldFetchPhoto = isRefresh || !photoRef.current;
        const [res, photoRes] = await Promise.all([
          erpAPI.getProfile(isRefresh),
          shouldFetchPhoto ? erpAPI.getProfilePhoto(isRefresh).catch(() => null) : Promise.resolve(null),
        ]);
        const nextProfile: ProfilePayload | null = res?.profile ?? null;
        if (nextProfile) {
          setProfile(nextProfile);
          if (uid) saveErpResourceCache(uid, 'profile', nextProfile);
        }
        const photoPayload = photoRes?.photo ?? null;
        if (photoPayload) {
          const nextPhoto = photoPayload.hasPhoto && photoPayload.photoDataUrl ? photoPayload.photoDataUrl : null;
          setPhotoUrl(nextPhoto);
          if (uid) saveErpResourceCache(uid, 'profile_photo_v2', photoPayload);
        }
      } catch (err: any) {
        if (isErpSessionExpiredError(err)) {
          await handleErpSessionExpired(
            err?.code === 'ERP_CREDENTIALS_CHANGED' ? 'credentials_changed' : undefined
          );
          return;
        }
        if (!profileRef.current) {
          setError(err?.message || 'Unable to load ERP profile.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleErpSessionExpired, uid]
  );

  useEffect(() => {
    loadProfile(false);
  }, [loadProfile]);

  const handleDisconnect = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await erpAPI.logout();
    } catch {
      // Best-effort upstream logout; local ERP session is always removed.
    } finally {
      await clearAllErpAuth();
      clearErpLocalState();
      setLoggingOut(false);
      setLogoutModal(false);
      router.replace('/(student)/Home' as any);
    }
  }, [loggingOut, router]);

  const colorMode = palette.isDark ? 'dark' : 'light';

  const enrollmentRows = profile
    ? [
      { label: 'Roll Number', value: profile.rollNumber },
      { label: 'GR / Student ID', value: profile.grNumber },
      { label: 'University PRN', value: profile.universityPrn },
      { label: 'Department', value: profile.department },
      { label: 'Division', value: profile.division },
      { label: 'Academic Batch', value: profile.batch },
      { label: 'Current Semester', value: profile.semester },
      { label: 'Passing Year', value: profile.passingYear },
      { label: 'University', value: profile.universityName },
    ].filter((r) => Boolean(r.value))
    : [];

  const personalRows = profile
    ? [
      { label: 'ERP Email', value: profile.email },
      { label: 'Mobile', value: profile.mobile },
      { label: 'Date of Birth', value: profile.dob },
      { label: 'Gender', value: profile.gender },
      { label: 'Blood Group', value: profile.bloodGroup },
      { label: 'Category', value: profile.category },
    ].filter((r) => Boolean(r.value))
    : [];

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={palette.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.card}
      />

      <ConfirmModal
        visible={logoutModal}
        variant="confirm"
        destructive
        title="Disconnect VCET ERP"
        message="This disconnects your VCET ERP session only. Your UniFiX account stays logged in."
        confirmText="Disconnect"
        cancelText="Cancel"
        loading={loggingOut}
        onCancel={() => setLogoutModal(false)}
        onConfirm={handleDisconnect}
      />

      <ErpHeader
        title="Student Profile"
        subtitle="Enrollment & ERP connection"
        onBack={handleBack}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 28, 32) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadProfile(true);
            }}
            colors={[palette.accent]}
            tintColor={palette.accent}
          />
        }
      >
        <View style={styles.column}>
          {loading ? (
            <View style={{ gap: 12 }}>
              {[0, 1].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border, padding: 16, gap: 10 },
                  ]}
                >
                  <Skeleton colorMode={colorMode} width="60%" height={18} radius={6} />
                  <Skeleton colorMode={colorMode} width="80%" height={13} radius={5} />
                  <Skeleton colorMode={colorMode} width="70%" height={13} radius={5} />
                </View>
              ))}
            </View>
          ) : error ? (
            <ErpStateView
              icon="alert-circle-outline"
              title="Unable to Load Profile"
              message={error}
              tone="error"
              actionLabel="Retry"
              onAction={() => loadProfile(false)}
            />
          ) : !profile ? (
            <ErpStateView
              icon="person-outline"
              title="Profile Unavailable"
              message="No student profile data was returned by VCET ERP."
            />
          ) : (
            <View style={{ gap: 16 }}>
              {/* Name & Connection Status */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border, padding: 16 },
                ]}
              >
                <View style={styles.identityRow}>
                  {photoUrl ? (
                    <Image
                      source={{ uri: photoUrl }}
                      style={[styles.avatar, { borderColor: palette.border }]}
                      resizeMode="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.avatarPlaceholder,
                        { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder },
                      ]}
                    >
                      <AppIcon name="person" size={24} color={palette.accent} />
                    </View>
                  )}
                  <View style={styles.identityText}>
                    <Text style={[styles.name, { color: palette.text }]}>
                      {profile.name || 'VCET Student'}
                    </Text>
                    <Text style={[styles.institute, { color: palette.subtext }]}>
                      {profile.instituteName}
                    </Text>
                  </View>
                </View>

                {/* <View
                  style={[
                    styles.statusRow,
                    {
                      backgroundColor: palette.accentSoft,
                      borderColor: palette.accentBorder,
                    },
                  ]}
                >
                  <AppIcon name="shield-checkmark-outline" size={16} color={palette.accent} />
                  <Text style={[styles.statusText, { color: palette.accent }]}>
                    Connected to erp.vcet.edu.in (Read-only session)
                  </Text>
                </View> */}
              </View>

              {/* Enrollment Details */}
              {enrollmentRows.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                    ENROLLMENT INFORMATION
                  </Text>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    {enrollmentRows.map((row, idx) => (
                      <View
                        key={row.label}
                        style={[
                          styles.infoRow,
                          idx < enrollmentRows.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: palette.border,
                          },
                        ]}
                      >
                        <Text style={[styles.infoLabel, { color: palette.subtext }]}>
                          {row.label}
                        </Text>
                        <Text style={[styles.infoValue, { color: palette.text }]}>
                          {row.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Personal Details */}
              {personalRows.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.sectionLabel, { color: palette.subtext }]}>
                    PERSONAL DETAILS
                  </Text>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    {personalRows.map((row, idx) => (
                      <View
                        key={row.label}
                        style={[
                          styles.infoRow,
                          idx < personalRows.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: palette.border,
                          },
                        ]}
                      >
                        <Text style={[styles.infoLabel, { color: palette.subtext }]}>
                          {row.label}
                        </Text>
                        <Text style={[styles.infoValue, { color: palette.text }]}>
                          {row.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Separate ERP Disconnect Button */}
              <TouchableOpacity
                style={[
                  styles.disconnectBtn,
                  { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
                ]}
                onPress={() => setLogoutModal(true)}
                activeOpacity={0.85}
              >
                <AppIcon name="log-out-outline" size={18} color={palette.danger} />
                <Text style={[styles.disconnectText, { color: palette.danger }]}>
                  Disconnect ERP Account
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  column: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
  },
  avatarPlaceholder: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  institute: {
    fontSize: 12.5,
    marginTop: 3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginLeft: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
    flexShrink: 1,
  },
  disconnectBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  disconnectText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
});
