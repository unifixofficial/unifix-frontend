import React, { memo } from 'react';
import { Skeleton } from 'moti/skeleton';
import { useAppTheme } from '@/theme';

export const SkeletonLoader = memo(function SkeletonLoader({
  width = '100%',
  height = 16,
  radius = 8,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
}) {
  const { isDark } = useAppTheme();
  return <Skeleton colorMode={isDark ? 'dark' : 'light'} width={width} height={height} radius={radius} />;
});
