import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useAppTheme } from '@/theme';

export default function ProfileSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 24, gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
        <Skeleton colorMode={resolvedScheme} width={90} height={90} radius={45} />
        <Skeleton colorMode={resolvedScheme} width={140} height={20} radius={6} />
        <Skeleton colorMode={resolvedScheme} width={90} height={28} radius={20} />
        <Skeleton colorMode={resolvedScheme} width={110} height={11} radius={6} />
      </View>

      {Array(4).fill(0).map((_, i) => (
        <View key={i} style={{ backgroundColor: colors.card, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1.5, borderColor: colors.border }}>
          <Skeleton colorMode={resolvedScheme} width={38} height={38} radius={10} />
          <Skeleton colorMode={resolvedScheme} width={140} height={14} radius={6} />
        </View>
      ))}
    </View>
  );
}
