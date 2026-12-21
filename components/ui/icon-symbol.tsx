import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { type StyleProp, type ViewStyle } from 'react-native';

type SymbolWeight = 'ultraLight' | 'thin' | 'light' | 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy' | 'black';
type IconSymbolName = keyof typeof MAPPING;

const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send-outline',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-forward',
} as const satisfies Record<string, AppIconName>;

/**
 * An icon component that uses native SF Symbols on iOS, and custom SVG icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
}) {
  return <AppIcon color={color} size={size} name={MAPPING[name]} style={style} />;
}
