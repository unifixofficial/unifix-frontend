import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from "@/components/AppIcon";
import { useAppTheme } from '@/theme';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

export interface SyncStatusIndicatorProps {
  state: SyncState;
  lastSyncedLabel: string;
  onRetry?: () => void;
}

export const SyncStatusIndicator = memo(function SyncStatusIndicator({
  state,
  lastSyncedLabel,
  onRetry,
}: SyncStatusIndicatorProps) {
  const { colors } = useAppTheme();

  const dotColor =
    state === 'syncing'
      ? colors.info
      : state === 'offline'
        ? colors.warning
        : state === 'error'
          ? colors.danger
          : colors.accent;

  const statusText =
    state === 'syncing'
      ? 'Syncing in background...'
      : state === 'offline'
        ? 'Offline · Cached copy'
        : state === 'error'
          ? 'Sync failed · Showing cache'
          : 'Up to date';

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>{statusText}</Text>
        </View>
        <Text style={[styles.timeText, { color: colors.textSecondary }]}>{lastSyncedLabel}</Text>
      </View>

      {(state === 'offline' || state === 'error') && (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: state === 'offline' ? colors.warningSoft : colors.dangerSoft,
              borderColor: state === 'offline' ? colors.warning : colors.danger,
            },
          ]}
        >
          <View style={styles.bannerLeft}>
            <AppIcon
              name={state === 'offline' ? 'cloud-offline-outline' : 'alert-circle-outline'}
              size={15}
              color={state === 'offline' ? colors.warning : colors.danger}
            />
            <Text
              style={[
                styles.bannerText,
                { color: state === 'offline' ? colors.warning : colors.danger },
              ]}
              numberOfLines={2}
            >
              {state === 'offline'
                ? 'Offline mode — showing saved ERP data'
                : 'ERP server temporarily unavailable'}
            </Text>
          </View>
          {onRetry && (
            <TouchableOpacity
              onPress={onRetry}
              style={[
                styles.retryBtn,
                { borderColor: state === 'offline' ? colors.warning : colors.danger },
              ]}
            >
              <Text
                style={[
                  styles.retryText,
                  { color: state === 'offline' ? colors.warning : colors.danger },
                ]}
              >
                Retry
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  timeText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  banner: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  retryBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  retryText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
