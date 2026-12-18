import { Skeleton } from 'moti/skeleton';
import React from 'react';
import { View } from 'react-native';
import { useAppTheme } from '@/theme';

export default function StaffFoundSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 56,
          paddingHorizontal: 20,
          paddingBottom: 14,
          backgroundColor: colors.headerBg,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Skeleton colorMode={resolvedScheme} width={36} height={36} radius={10} />
        <Skeleton colorMode={resolvedScheme} width={100} height={18} radius={6} />
        <Skeleton colorMode={resolvedScheme} width={36} height={36} radius={10} />
      </View>

      {/* Segment Tabs */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.headerBg,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          gap: 12,
        }}
      >
        <Skeleton colorMode={resolvedScheme} width={100} height={34} radius={8} />
        <Skeleton colorMode={resolvedScheme} width={100} height={34} radius={8} />
        <Skeleton colorMode={resolvedScheme} width={100} height={34} radius={8} />
      </View>

      {/* Cards */}
      <View style={{ padding: 14, gap: 14 }}>
        {[1, 2, 3].map((_, i) => (
          <View
            key={i}
            style={{
              backgroundColor: colors.card,
              borderRadius: 16,
              overflow: 'hidden',
              borderWidth: 1.5,
              borderColor: colors.border,
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.05,
              shadowRadius: 8,
              elevation: 2,
            }}
          >
            {/* Card Header */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 14,
                gap: 10,
              }}
            >
              <Skeleton colorMode={resolvedScheme} width={38} height={38} radius={10} />
              <View style={{ flex: 1 }}>
                <Skeleton colorMode={resolvedScheme} width={120} height={14} radius={4} />
                <View style={{ marginTop: 6 }}>
                  <Skeleton colorMode={resolvedScheme} width={80} height={10} radius={4} />
                </View>
              </View>
              <Skeleton colorMode={resolvedScheme} width={60} height={20} radius={6} />
            </View>

            {/* Image */}
            <Skeleton colorMode={resolvedScheme} width="100%" height={220} radius={0} />

            {/* Card Body */}
            <View style={{ padding: 14, gap: 8 }}>
              <Skeleton colorMode={resolvedScheme} width="70%" height={18} radius={4} />
              <Skeleton colorMode={resolvedScheme} width="90%" height={14} radius={4} />
              <Skeleton colorMode={resolvedScheme} width="50%" height={14} radius={4} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 8,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.dividerLight,
                }}
              >
                <Skeleton colorMode={resolvedScheme} width={100} height={14} radius={4} />
                <Skeleton colorMode={resolvedScheme} width={80} height={32} radius={8} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
