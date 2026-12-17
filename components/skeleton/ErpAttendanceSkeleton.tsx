import React from 'react';
import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useErpTheme } from '@/constants/erpTheme';

export default function ErpAttendanceSkeleton() {
  const palette = useErpTheme();
  const colorMode = palette.isDark ? 'dark' : 'light';

  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 16 }}>
      {/* Student Profile Card Skeleton */}
      <View
        style={{
          backgroundColor: palette.card,
          borderRadius: 16,
          padding: 18,
          borderWidth: 1,
          borderColor: palette.border,
          gap: 10,
        }}
      >
        <Skeleton colorMode={colorMode} width="55%" height={20} radius={6} />
        <Skeleton colorMode={colorMode} width="40%" height={14} radius={6} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <Skeleton colorMode={colorMode} width={110} height={26} radius={8} />
          <Skeleton colorMode={colorMode} width={90} height={26} radius={8} />
        </View>
      </View>

      {/* Overall Attendance Card Skeleton */}
      <View
        style={{
          backgroundColor: palette.card,
          borderRadius: 16,
          padding: 18,
          borderWidth: 1,
          borderColor: palette.border,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Skeleton colorMode={colorMode} width={140} height={16} radius={6} />
          <Skeleton colorMode={colorMode} width={68} height={28} radius={10} />
        </View>
        <Skeleton colorMode={colorMode} width="100%" height={10} radius={6} />
        <Skeleton colorMode={colorMode} width="60%" height={13} radius={6} />
      </View>

      {/* Subject Cards Skeleton */}
      {[0, 1, 2, 3].map((idx) => (
        <View
          key={idx}
          style={{
            backgroundColor: palette.card,
            borderRadius: 16,
            padding: 16,
            borderWidth: 1,
            borderColor: palette.border,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ gap: 6, flex: 1, paddingRight: 12 }}>
              <Skeleton colorMode={colorMode} width="78%" height={15} radius={6} />
              <Skeleton colorMode={colorMode} width="35%" height={12} radius={6} />
            </View>
            <Skeleton colorMode={colorMode} width={56} height={26} radius={8} />
          </View>
          <Skeleton colorMode={colorMode} width="100%" height={8} radius={4} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Skeleton colorMode={colorMode} width={110} height={12} radius={6} />
            <Skeleton colorMode={colorMode} width={90} height={12} radius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}
