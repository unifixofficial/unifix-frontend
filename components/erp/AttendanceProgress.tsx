import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';

export function computeAttendanceRecovery(attended: number, conducted: number): {
  statusLabel: string;
  tier: 'ok' | 'warn' | 'bad';
  message: string;
} {
  if (conducted <= 0) {
    return {
      statusLabel: 'No data',
      tier: 'ok',
      message: 'No lectures conducted yet',
    };
  }
  const pct = (attended / conducted) * 100;
  const tier = pct >= 75 ? 'ok' : pct >= 65 ? 'warn' : 'bad';

  if (pct < 75) {
    const needed = Math.max(1, Math.ceil((0.75 * conducted - attended) / 0.25));
    return {
      statusLabel: pct < 65 ? 'Critical' : 'Below 75% target',
      tier,
      message: `Need ${needed} consecutive lecture${needed === 1 ? '' : 's'} to reach 75%`,
    };
  }
  const canSkip = Math.floor((attended - 0.75 * conducted) / 0.75);
  return {
    statusLabel: 'On track',
    tier,
    message:
      canSkip <= 0
        ? 'Right at 75% — attend the next lecture'
        : `Safe to miss ${canSkip} upcoming lecture${canSkip === 1 ? '' : 's'}`,
  };
}

export interface AttendanceProgressProps {
  percentage: number;
  attended: number;
  conducted: number;
  showTargetLabel?: boolean;
}

export const AttendanceProgress = memo(function AttendanceProgress({
  percentage,
  attended,
  conducted,
  showTargetLabel = true,
}: AttendanceProgressProps) {
  const { colors } = useAppTheme();
  const clamped = Math.max(0, Math.min(100, percentage));
  const recovery = computeAttendanceRecovery(attended, conducted);

  const fillColor =
    recovery.tier === 'ok'
      ? colors.success
      : recovery.tier === 'warn'
      ? colors.warning
      : colors.danger;

  return (
    <View style={styles.wrap}>
      <View style={[styles.track, { backgroundColor: colors.surfaceSubtle }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${clamped}%`,
              backgroundColor: fillColor,
            },
          ]}
        />
        <View style={[styles.marker, { backgroundColor: colors.text }]} />
      </View>

      <View style={styles.metaRow}>
        <Text style={[styles.deltaText, { color: colors.textSecondary }]} numberOfLines={1}>
          {recovery.message}
        </Text>
        {showTargetLabel && (
          <Text style={[styles.reqText, { color: colors.textSecondary }]}>
            <Text style={{ fontWeight: '700', color: colors.text }}>75%</Text> req.
          </Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
  },
  track: {
    height: 8,
    borderRadius: 99,
    position: 'relative',
    justifyContent: 'center',
  },
  fill: {
    height: '100%',
    borderRadius: 99,
  },
  marker: {
    position: 'absolute',
    left: '75%',
    top: -3,
    width: 2,
    height: 14,
    borderRadius: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
  },
  deltaText: {
    fontSize: 11.5,
    flex: 1,
  },
  reqText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
});
