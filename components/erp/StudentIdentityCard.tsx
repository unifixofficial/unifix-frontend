import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { AppIcon } from "@/components/AppIcon";
import { useAppTheme } from '@/theme';

export interface StudentIdentityCardProps {
  name: string | null;
  rollNumber: string | null;
  department: string | null;
  division: string | null;
  semester: string | null;
  batch: string | null;
  email?: string | null;
  photoUrl?: string | null;
  onCopyEmail?: (email: string) => void;
}

function getInitials(fullName: string | null): string {
  if (!fullName) return 'VC';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StudentIdentityCard = memo(function StudentIdentityCard({
  name,
  rollNumber,
  department,
  division,
  semester,
  batch,
  email,
  photoUrl,
  onCopyEmail,
}: StudentIdentityCardProps) {
  const { colors, theme } = useAppTheme();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const showPhoto = Boolean(photoUrl) && !imgError;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        theme.cardShadow,
      ]}
    >
      <View style={[styles.topAccentBar, { backgroundColor: colors.accent }]} />

      <View style={styles.topRow}>
        <View
          style={[
            styles.avatarWrap,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: showPhoto ? colors.accentBorder : colors.border,
            },
          ]}
        >
          {showPhoto ? (
            <ExpoImage
              source={{ uri: photoUrl as string }}
              style={styles.avatarImg}
              contentFit="cover"
              cachePolicy="memory-disk"
              onError={() => setImgError(true)}
            />
          ) : (
            <Text style={[styles.initials, { color: colors.textSecondary }]}>
              {getInitials(name)}
            </Text>
          )}
        </View>

        <View style={styles.nameBlock}>
          <View style={styles.brandRow}>
            <Text style={[styles.idLabel, { color: colors.accent }]}>
              UNIFIX DIGITAL ID
            </Text>
            {!!rollNumber && (
              <Text style={[styles.rollText, { color: colors.textSecondary }]}>
                {rollNumber}
              </Text>
            )}
          </View>
          <Text style={[styles.fullName, { color: colors.text }]} numberOfLines={2}>
            {name || 'VCET Student'}
          </Text>
          {!!department && (
            <Text style={[styles.program, { color: colors.textSecondary }]} numberOfLines={1}>
              {department}
            </Text>
          )}
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: colors.divider }]}>
        <View style={styles.gridCell}>
          <Text style={[styles.cellLabel, { color: colors.textSecondary }]}>DEPT</Text>
          <Text style={[styles.cellValue, { color: colors.text }]} numberOfLines={1}>
            {department ? department.split(' ')[0] : '—'}
          </Text>
        </View>
        <View style={styles.gridCell}>
          <Text style={[styles.cellLabel, { color: colors.textSecondary }]}>DIVISION</Text>
          <Text style={[styles.cellValue, { color: colors.text }]} numberOfLines={1}>
            {division || '—'}
          </Text>
        </View>
        <View style={styles.gridCell}>
          <Text style={[styles.cellLabel, { color: colors.textSecondary }]}>SEMESTER</Text>
          <Text style={[styles.cellValue, { color: colors.text }]} numberOfLines={1}>
            {semester || '—'}
          </Text>
        </View>
      </View>

      {!!batch && (
        <View style={styles.batchRow}>
          <Text style={[styles.cellLabel, { color: colors.textSecondary }]}>BATCH</Text>
          <Text style={[styles.batchValue, { color: colors.text }]}>{batch}</Text>
        </View>
      )}

      {!!email && (
        <View style={[styles.footer, { borderTopColor: colors.divider }]}>
          <View style={styles.emailRow}>
            <AppIcon name="mail-outline" size={13} color={colors.accent} />
            <Text style={[styles.emailText, { color: colors.textSecondary }]} numberOfLines={1}>
              {email}
            </Text>
          </View>
          {onCopyEmail && (
            <TouchableOpacity
              onPress={() => onCopyEmail(email)}
              style={[
                styles.copyBtn,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accentBorder,
                },
              ]}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Copy email"
            >
              <Text style={[styles.copyBtnText, { color: colors.accent }]}>Copy</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  topAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontSize: 17,
    fontWeight: '700',
  },
  nameBlock: {
    flex: 1,
    minWidth: 0,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  idLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  rollText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  fullName: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 19,
  },
  program: {
    fontSize: 12,
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  gridCell: {
    flex: 1,
    minWidth: 0,
  },
  cellLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  cellValue: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  batchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  batchValue: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  footer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  emailText: {
    fontSize: 11,
    flex: 1,
  },
  copyBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  copyBtnText: {
    fontSize: 10,
    fontWeight: '600',
  },
});
