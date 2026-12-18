import React from 'react';
import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useErpTheme } from '@/constants/erpTheme';

export default function ErpDashboardSkeleton() {
  const palette = useErpTheme();
  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 16 }}>
      {/* Student identity strip */}
      <View
        style={{
          backgroundColor: palette.card,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: palette.border,
          padding: 16,
          gap: 8,
        }}
      >
        <Skeleton colorMode={colorMode} width="65%" height={18} radius={6} />
        <Skeleton colorMode={colorMode} width="45%" height={13} radius={6} />
      </View>

      {/* 2x2 overview metrics */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              width: '48%',
              backgroundColor: palette.card,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: palette.border,
              padding: 14,
              gap: 8,
            }}
          >
            <Skeleton colorMode={colorMode} width="55%" height={12} radius={5} />
            <Skeleton colorMode={colorMode} width="40%" height={22} radius={6} />
          </View>
        ))}
      </View>

      {/* Grouped section skeleton */}
      {[0, 1].map((group) => (
        <View key={group} style={{ gap: 8 }}>
          <Skeleton colorMode={colorMode} width={110} height={13} radius={5} />
          <View
            style={{
              backgroundColor: palette.card,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: palette.border,
              paddingHorizontal: 14,
              paddingVertical: 12,
              gap: 14,
            }}
          >
            {[0, 1].map((row) => (
              <View key={row} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Skeleton colorMode={colorMode} width={36} height={36} radius={9} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton colorMode={colorMode} width="55%" height={14} radius={5} />
                  <Skeleton colorMode={colorMode} width="75%" height={11} radius={5} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
