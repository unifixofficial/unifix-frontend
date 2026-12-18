import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useAppTheme } from '@/theme';

export default function StaffDashboardSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 24, gap: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Skeleton colorMode={resolvedScheme} width={36} height={36} radius={18} />
          <Skeleton colorMode={resolvedScheme} width={80} height={18} radius={6} />
        </View>
        <Skeleton colorMode={resolvedScheme} width={36} height={36} radius={18} />
      </View>

      <View style={{ backgroundColor: colors.accentSoft, borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: colors.accentBorder }}>
        <Skeleton colorMode={resolvedScheme} width={100} height={11} radius={6} />
        <Skeleton colorMode={resolvedScheme} width={180} height={22} radius={6} />
        <Skeleton colorMode={resolvedScheme} width={140} height={13} radius={6} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {Array(4).fill(0).map((_, i) => (
          <View key={i} style={{ width: '47%', backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1.5, borderColor: colors.border }}>
            <Skeleton colorMode={resolvedScheme} width={36} height={36} radius={10} />
            <Skeleton colorMode={resolvedScheme} width={60} height={11} radius={6} />
            <Skeleton colorMode={resolvedScheme} width={40} height={26} radius={6} />
            <Skeleton colorMode={resolvedScheme} width={80} height={11} radius={6} />
          </View>
        ))}
      </View>

      <Skeleton colorMode={resolvedScheme} width={120} height={18} radius={6} />

      {Array(2).fill(0).map((_, i) => (
        <View key={i} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: colors.border }}>
          <Skeleton colorMode={resolvedScheme} width="100%" height={160} radius={0} />
          <View style={{ padding: 14, gap: 10 }}>
            <Skeleton colorMode={resolvedScheme} width="80%" height={16} radius={6} />
            <Skeleton colorMode={resolvedScheme} width={80} height={24} radius={6} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Skeleton colorMode={resolvedScheme} width="48%" height={42} radius={10} />
              <Skeleton colorMode={resolvedScheme} width="48%" height={42} radius={10} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
