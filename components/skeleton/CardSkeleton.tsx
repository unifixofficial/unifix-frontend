import { View } from 'react-native';
import { Skeleton } from 'moti/skeleton';
import { useAppTheme } from '@/theme';

export default function CardSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', marginBottom: 14, borderWidth: 1.5, borderColor: colors.border, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Skeleton colorMode={resolvedScheme} width={38} height={38} radius={10} />
        <View style={{ gap: 6 }}>
          <Skeleton colorMode={resolvedScheme} width={120} height={14} radius={6} />
          <Skeleton colorMode={resolvedScheme} width={80} height={11} radius={6} />
        </View>
      </View>
      <Skeleton colorMode={resolvedScheme} width="100%" height={180} radius={10} />
      <Skeleton colorMode={resolvedScheme} width="60%" height={18} radius={6} />
      <Skeleton colorMode={resolvedScheme} width="90%" height={13} radius={6} />
      <Skeleton colorMode={resolvedScheme} width="75%" height={13} radius={6} />
    </View>
  );
}
