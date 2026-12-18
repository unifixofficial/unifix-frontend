import { Skeleton } from 'moti/skeleton';
import { View } from 'react-native';
import { useAppTheme } from '@/theme';

export default function ComplaintSkeleton() {
  const { colors, resolvedScheme } = useAppTheme();

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1.5,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
        <Skeleton colorMode={resolvedScheme} width={40} height={40} radius={10} />

        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton colorMode={resolvedScheme} width="80%" height={15} radius={6} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Skeleton colorMode={resolvedScheme} width={12} height={12} radius={6} />
            <Skeleton colorMode={resolvedScheme} width={130} height={12} radius={6} />
          </View>
          <Skeleton colorMode={resolvedScheme} width={110} height={12} radius={6} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Skeleton colorMode={resolvedScheme} width={12} height={12} radius={6} />
            <Skeleton colorMode={resolvedScheme} width={90} height={12} radius={6} />
          </View>
          <Skeleton colorMode={resolvedScheme} width="90%" height={32} radius={6} />
        </View>

        <Skeleton colorMode={resolvedScheme} width={72} height={72} radius={10} />
      </View>

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.dividerLight,
          paddingTop: 12,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Skeleton colorMode={resolvedScheme} width={90} height={28} radius={8} />
        <Skeleton colorMode={resolvedScheme} width={100} height={13} radius={6} />
      </View>
    </View>
  );
}
