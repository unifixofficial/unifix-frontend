import React, { memo } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { EmptyState, SectionHeader } from '@/components/ui';
import { useAppTheme } from '@/theme';
import { NoticeCard, type NoticeItem } from './NoticeCard';

export const BulletinBoard = memo(function BulletinBoard({
  notices,
  loading = false,
  error = null,
  onRetry,
  onSelectNotice,
  onViewAll,
}: {
  notices: NoticeItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectNotice: (notice: NoticeItem) => void;
  onViewAll: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View>
      <SectionHeader
        title="Bulletin Board"
        actionLabel="View All"
        onActionPress={onViewAll}
      />
      {loading && notices.length === 0 ? (
        <View style={{ paddingVertical: 20, alignItems: 'center', gap: 8 }}>
          <ActivityIndicator size="small" color={colors.accent} />
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>
            Loading Bulletin Board posts...
          </Text>
        </View>
      ) : error && notices.length === 0 ? (
        <View style={{ paddingVertical: 16, alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center' }}>
            {error}
          </Text>
          {onRetry && (
            <TouchableOpacity
              onPress={onRetry}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: colors.accentSoftBg,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accent }}>
                Retry
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : notices.length === 0 ? (
        <EmptyState
          icon="file-tray-outline"
          title="No bulletin posts yet"
          message="Faculty circulars and campus notices from the ERP Bulletin Board will appear here."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {notices.slice(0, 3).map((item) => (
            <NoticeCard key={item.id} notice={item} onPress={onSelectNotice} />
          ))}
        </View>
      )}
    </View>
  );
});
