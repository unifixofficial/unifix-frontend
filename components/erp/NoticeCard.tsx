import React, { memo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { AppIcon } from "@/components/AppIcon";
import { useAppTheme } from '@/theme';

export function decodeSafeText(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface BulletinAttachment {
  id: string;
  name: string;
  ext: string;
  isPdf: boolean;
  downloadable: boolean;
}

export interface BulletinLink {
  label: string;
  url: string;
}

export interface NoticeItem {
  id: string;
  author: string;
  authorPhotoUrl?: string | null;
  date: string | null;
  title: string;
  body: string | null;
  isNew?: boolean;
  attachmentName?: string | null;
  attachments?: BulletinAttachment[];
  links?: BulletinLink[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const NoticeCard = memo(function NoticeCard({
  notice,
  onPress,
}: {
  notice: NoticeItem;
  onPress: (notice: NoticeItem) => void;
}) {
  const { colors, theme } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const titleText = decodeSafeText(notice.title) || 'Bulletin Post';
  const bodyText = notice.body ? notice.body.trim() : '';
  const hasLongBody = bodyText.length > 140;
  const attachmentCount = notice.attachments?.length ?? (notice.attachmentName ? 1 : 0);

  return (
    <TouchableOpacity
      onPress={() => onPress(notice)}
      activeOpacity={0.78}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: theme.radii.md,
        },
        notice.isNew && {
          borderLeftWidth: 3,
          borderLeftColor: colors.accent,
        },
      ]}
      accessibilityRole="button"
    >
      <View style={styles.headerRow}>
        <View style={styles.authorRow}>
          {notice.authorPhotoUrl ? (
            <ExpoImage
              source={{ uri: notice.authorPhotoUrl }}
              style={[styles.avatarImg, { borderColor: colors.border }]}
              contentFit="cover"
              cachePolicy="memory-disk"
            />
          ) : (
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.text }]}>
                {getInitials(notice.author || 'VCET ERP')}
              </Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
              {notice.author || 'VCET Administration'}
            </Text>
            {!!notice.date && (
              <Text style={[styles.dateText, { color: colors.textSecondary }]} numberOfLines={1}>
                {notice.date}
              </Text>
            )}
          </View>
        </View>
        {notice.isNew && (
          <View style={[styles.newBadge, { backgroundColor: colors.accentSoftBg }]}>
            <Text style={[styles.newText, { color: colors.accent }]}>NEW</Text>
          </View>
        )}
      </View>

      <Text style={[styles.title, { color: colors.text }]} numberOfLines={expanded ? undefined : 2}>
        {titleText}
      </Text>
      {!!bodyText && (
        <Text
          style={[styles.preview, { color: colors.textSecondary }]}
          numberOfLines={expanded ? undefined : 3}
        >
          {bodyText}
        </Text>
      )}

      <View style={styles.footer}>
        {attachmentCount > 0 ? (
          <View style={styles.attachChip}>
            <AppIcon name="attach-outline" size={13} color={colors.textSecondary} />
            <Text style={[styles.attachText, { color: colors.textSecondary }]} numberOfLines={1}>
              {attachmentCount === 1 ? '1 attachment' : `${attachmentCount} attachments`}
            </Text>
          </View>
        ) : (
          <View />
        )}
        <TouchableOpacity
          onPress={(e) => {
            if (hasLongBody) {
              e.stopPropagation();
              setExpanded((prev) => !prev);
            } else {
              onPress(notice);
            }
          }}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Text style={[styles.readMore, { color: colors.accent }]}>
            {hasLongBody ? (expanded ? 'Show less' : 'Read more') : 'View post'}
          </Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
  },
  avatarText: {
    fontSize: 11,
    fontWeight: '700',
  },
  authorName: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateText: {
    fontSize: 10.5,
  },
  newBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  newText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
    marginBottom: 4,
  },
  preview: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  attachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  attachText: {
    fontSize: 11,
    fontWeight: '500',
  },
  readMore: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
