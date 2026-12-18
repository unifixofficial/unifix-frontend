import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useAppTheme } from '@/theme';

export default function TaskSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', marginBottom: 14, borderWidth: 1.5, borderColor: colors.border }}>
      <Skeleton colorMode={resolvedScheme} width="100%" height={180} radius={0} />
      <View style={{ padding: 14, gap: 10 }}>
        <Skeleton colorMode={resolvedScheme} width="80%" height={16} radius={6} />
        <Skeleton colorMode={resolvedScheme} width={80} height={24} radius={6} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Skeleton colorMode={resolvedScheme} width={16} height={16} radius={8} />
          <Skeleton colorMode={resolvedScheme} width={120} height={13} radius={6} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <Skeleton colorMode={resolvedScheme} width="48%" height={42} radius={10} />
          <Skeleton colorMode={resolvedScheme} width="48%" height={42} radius={10} />
        </View>
      </View>
    </View>
  );
}
