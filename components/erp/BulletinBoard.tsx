import React, { memo } from 'react';
import { View } from 'react-native';
import { EmptyState, SectionHeader } from '@/components/ui';
import { NoticeCard, type NoticeItem } from './NoticeCard';

export const BulletinBoard = memo(function BulletinBoard({
  notices,
  onSelectNotice,
  onViewAll,
}: {
  notices: NoticeItem[];
  onSelectNotice: (notice: NoticeItem) => void;
  onViewAll: () => void;
}) {
  return (
    <View>
      <SectionHeader
        title="Bulletin Board"
        actionLabel="View all notices"
        onActionPress={onViewAll}
      />
      {notices.length === 0 ? (
        <EmptyState
          icon="file-tray-outline"
          title="No announcements yet"
          message="New faculty circulars and exam notices will appear here when posted."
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
