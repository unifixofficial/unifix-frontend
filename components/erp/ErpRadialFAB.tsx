import React, { memo, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import * as Haptics from 'expo-haptics';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme';
import {
  getErpFabVisible,
  resetErpFabVisibility,
  subscribeErpFabVisibility,
} from '@/utils/erpFabVisibility';

interface RadialOption {
  key: string;
  label: string;
  icon: AppIconName;
  route: string;
  angleDeg: number;
}

const RADIAL_OPTIONS: RadialOption[] = [
  {
    key: 'assignments',
    label: 'Assessments',
    icon: 'document-text-outline',
    route: '/(student)/erp-assignments',
    angleDeg: -154,
  },
  {
    key: 'results',
    label: 'Results',
    icon: 'ribbon-outline',
    route: '/(student)/erp-results',
    angleDeg: -122,
  },
  {
    key: 'timetable',
    label: 'Timetable',
    icon: 'time-outline',
    route: '/(student)/erp-timetable',
    angleDeg: -90,
  },
  {
    key: 'subjects',
    label: 'Subjects',
    icon: 'book-outline',
    route: '/(student)/erp-subjects',
    angleDeg: -58,
  },
  {
    key: 'fees',
    label: 'Fee Details',
    icon: 'receipt-outline',
    route: '/(student)/erp-fees',
    angleDeg: -26,
  },
];

const REVEAL_SPRING = { damping: 14, stiffness: 180, mass: 0.9 };
const RADIAL_SPRING = { damping: 13, stiffness: 200, mass: 0.85 };

interface RadialOptionItemProps {
  opt: RadialOption;
  arcRadius: number;
  progress: SharedValue<number>;
  open: boolean;
  isActive: boolean;
  isDark: boolean;
  accentColor: string;
  surfaceColor: string;
  borderColor: string;
  textColor: string;
  onSelect: (opt: RadialOption) => void;
}

const RadialOptionItem = memo(function RadialOptionItem({
  opt,
  arcRadius,
  progress,
  open,
  isActive,
  isDark,
  accentColor,
  surfaceColor,
  borderColor,
  textColor,
  onSelect,
}: RadialOptionItemProps) {
  const rad = (opt.angleDeg * Math.PI) / 180;
  const targetX = Math.cos(rad) * arcRadius;
  const targetY = Math.sin(rad) * arcRadius;

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: interpolate(p, [0, 1], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateX: interpolate(p, [0, 1], [0, targetX]) },
        { translateY: interpolate(p, [0, 1], [0, targetY]) },
        { scale: interpolate(p, [0, 0.6, 1], [0.35, 0.9, 1]) },
      ],
    };
  }, [targetX, targetY]);

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={[styles.radialItemAnchor, animatedStyle]}
    >
      <TouchableOpacity
        onPress={() => onSelect(opt)}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={opt.label}
        style={styles.radialItemBtn}
      >
        <View
          style={[
            styles.optionCircle,
            {
              backgroundColor: isActive ? accentColor : surfaceColor,
              borderColor: isActive ? accentColor : borderColor,
            },
          ]}
        >
          <AppIcon
            name={opt.icon}
            size={18}
            color={isActive ? '#FFFFFF' : accentColor}
          />
        </View>
        <View
          style={[
            styles.labelPill,
            {
              backgroundColor: isDark ? 'rgba(20, 24, 30, 0.94)' : 'rgba(255, 255, 255, 0.96)',
              borderColor,
            },
          ]}
        >
          <Text style={[styles.optionLabel, { color: textColor }]} numberOfLines={1}>
            {opt.label}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
});

export const ErpRadialFAB = memo(function ErpRadialFAB() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { colors, isDark } = useAppTheme();

  // Compact, balanced semicircular arc scaled to screen width with comfortable edge margins.
  const arcRadius = Math.min(136, Math.max(115, Math.round(screenWidth * 0.335)));

  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const [revealed, setRevealed] = useState(() => getErpFabVisible());
  const progress = useSharedValue(0);
  const revealAnim = useSharedValue(getErpFabVisible() ? 1 : 0);

  const isErpScreen =
    typeof pathname === 'string' &&
    pathname.startsWith('/erp-') &&
    pathname !== '/erp-login';

  useEffect(() => {
    return subscribeErpFabVisibility((nextVisible) => {
      setRevealed(nextVisible);
    });
  }, []);

  useEffect(() => {
    if (!isErpScreen) {
      resetErpFabVisibility();
      setRevealed(false);
      revealAnim.value = 0;
      return;
    }
    if (revealed) {
      revealAnim.value = withSpring(1, REVEAL_SPRING);
    }
  }, [isErpScreen, revealAnim, revealed]);

  const animateTo = useCallback(
    (nextOpen: boolean) => {
      openRef.current = nextOpen;
      cancelAnimation(progress);
      progress.value = withSpring(nextOpen ? 1 : 0, RADIAL_SPRING);
      startTransition(() => {
        setOpen(nextOpen);
      });
    },
    [progress]
  );

  // Collapse automatically if route changes.
  useEffect(() => {
    if (openRef.current) {
      animateTo(false);
    }
  }, [animateTo, pathname]);

  // Collapse on Android hardware back button when expanded.
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      animateTo(false);
      return true;
    });
    return () => sub.remove();
  }, [animateTo, open]);

  const triggerHaptic = useCallback((style: 'light' | 'select') => {
    if (Platform.OS === 'web') return;
    try {
      if (style === 'select') {
        Haptics.selectionAsync().catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch {
      // Ignore on unsupported devices
    }
  }, []);

  const handleToggle = useCallback(() => {
    triggerHaptic('light');
    animateTo(!openRef.current);
  }, [animateTo, triggerHaptic]);

  const handleSelectOption = useCallback(
    (opt: RadialOption) => {
      triggerHaptic('select');
      animateTo(false);
      const targetSegment = opt.route.replace('/(student)', '');
      if (pathname !== targetSegment) {
        router.push(opt.route as any);
      }
    },
    [animateTo, pathname, router, triggerHaptic]
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const anchorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(revealAnim.value, [0, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(revealAnim.value, [0, 1], [18, 0]) },
    ],
  }));

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` },
    ],
  }));

  if (!isErpScreen) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom, 12) + 12;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={revealed ? 'box-none' : 'none'}>
      {/* Subtle Backdrop Overlay */}
      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          {
            backgroundColor: isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(15, 23, 42, 0.24)',
          },
          backdropStyle,
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => animateTo(false)}
          accessibilityLabel="Close navigation menu"
        />
      </Animated.View>

      {/* Bottom Center Anchor */}
      <Animated.View
        style={[
          styles.anchorWrap,
          { bottom: bottomOffset },
          anchorStyle,
        ]}
        pointerEvents={revealed ? 'box-none' : 'none'}
      >
        {/* Radial Semicircular Options */}
        {RADIAL_OPTIONS.map((opt) => (
          <RadialOptionItem
            key={opt.key}
            opt={opt}
            arcRadius={arcRadius}
            progress={progress}
            open={open}
            isActive={pathname === opt.route.replace('/(student)', '')}
            isDark={isDark}
            accentColor={colors.accent}
            surfaceColor={colors.surface}
            borderColor={colors.border}
            textColor={colors.text}
            onSelect={handleSelectOption}
          />
        ))}

        {/* Central FAB */}
        <TouchableOpacity
          onPress={handleToggle}
          activeOpacity={0.86}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close ERP quick navigation' : 'Open ERP quick navigation'}
          style={[
            styles.mainFab,
            {
              backgroundColor: colors.accent,
              shadowColor: colors.accent,
            },
          ]}
        >
          <Animated.View style={fabIconStyle}>
            <AppIcon name="add" size={28} color="#FFFFFF" />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  anchorWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radialItemAnchor: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radialItemBtn: {
    alignItems: 'center',
    gap: 3,
  },
  optionCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
  },
  labelPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 7,
    borderWidth: 1,
  },
  optionLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  mainFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 7,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
});
