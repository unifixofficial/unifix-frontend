import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
  icon: keyof typeof Ionicons.glyphMap;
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

export const ErpRadialFAB = memo(function ErpRadialFAB() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { colors, isDark } = useAppTheme();

  // Compact, balanced semicircular arc scaled to screen width with comfortable edge margins.
  const arcRadius = Math.min(136, Math.max(115, Math.round(screenWidth * 0.335)));

  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(() => getErpFabVisible());
  const progress = useRef(new Animated.Value(0)).current;
  const revealAnim = useRef(new Animated.Value(getErpFabVisible() ? 1 : 0)).current;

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
      revealAnim.setValue(0);
      return;
    }
    if (revealed) {
      Animated.spring(revealAnim, {
        toValue: 1,
        tension: 68,
        friction: 10,
        useNativeDriver: true,
      }).start();
    }
  }, [isErpScreen, revealAnim, revealed]);

  const animateTo = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      Animated.spring(progress, {
        toValue: nextOpen ? 1 : 0,
        tension: 72,
        friction: 9,
        useNativeDriver: true,
      }).start();
    },
    [progress]
  );

  // Collapse automatically if route changes.
  useEffect(() => {
    if (open) {
      animateTo(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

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
    animateTo(!open);
  }, [animateTo, open, triggerHaptic]);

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

  if (!isErpScreen) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom, 12) + 12;

  const overlayOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const fabRotation = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const revealTranslateY = revealAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={revealed ? 'box-none' : 'none'}>
      {/* Subtle Backdrop Overlay */}
      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          {
            opacity: overlayOpacity,
            backgroundColor: isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(15, 23, 42, 0.24)',
          },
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
          {
            bottom: bottomOffset,
            opacity: revealAnim,
            transform: [{ translateY: revealTranslateY }],
          },
        ]}
        pointerEvents={revealed ? 'box-none' : 'none'}
      >
        {/* Radial Semicircular Options */}
        {RADIAL_OPTIONS.map((opt) => {
          const rad = (opt.angleDeg * Math.PI) / 180;
          const targetX = Math.cos(rad) * arcRadius;
          const targetY = Math.sin(rad) * arcRadius;

          const translateX = progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, targetX],
          });
          const translateY = progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, targetY],
          });
          const scale = progress.interpolate({
            inputRange: [0, 0.6, 1],
            outputRange: [0.35, 0.9, 1],
          });

          const isActive = pathname === opt.route.replace('/(student)', '');

          return (
            <Animated.View
              key={opt.key}
              pointerEvents={open ? 'auto' : 'none'}
              style={[
                styles.radialItemAnchor,
                {
                  opacity: progress,
                  transform: [{ translateX }, { translateY }, { scale }],
                },
              ]}
            >
              <TouchableOpacity
                onPress={() => handleSelectOption(opt)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                style={styles.radialItemBtn}
              >
                <View
                  style={[
                    styles.optionCircle,
                    {
                      backgroundColor: isActive ? colors.accent : colors.surface,
                      borderColor: isActive ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={18}
                    color={isActive ? '#FFFFFF' : colors.accent}
                  />
                </View>
                <View
                  style={[
                    styles.labelPill,
                    {
                      backgroundColor: isDark ? 'rgba(20, 24, 30, 0.94)' : 'rgba(255, 255, 255, 0.96)',
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.optionLabel, { color: colors.text }]} numberOfLines={1}>
                    {opt.label}
                  </Text>
                </View>
              </TouchableOpacity>
            </Animated.View>
          );
        })}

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
          <Animated.View style={{ transform: [{ rotate: fabRotation }] }}>
            <Ionicons name="add" size={28} color="#FFFFFF" />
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
