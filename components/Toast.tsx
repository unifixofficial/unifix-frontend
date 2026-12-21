import { AppIcon } from "@/components/AppIcon";
import { useEffect, useRef } from "react"
import { Animated, StyleSheet, Text } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useAppTheme } from "@/theme"

type ToastType = "success" | "error" | "warning" | "info"

interface ToastProps {
  visible: boolean
  message: string
  type?: ToastType
  onHide: () => void
  duration?: number
}

export default function Toast({ visible, message, type = "info", onHide, duration = 3000 }: ToastProps) {
  const insets = useSafeAreaInsets()
  const { colors, isDark } = useAppTheme()
  const translateY = useRef(new Animated.Value(-80)).current
  const opacity = useRef(new Animated.Value(0)).current
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onHideRef = useRef(onHide)
  onHideRef.current = onHide
  const paletteMap = {
    success: { icon: "checkmark-circle" as const, bg: isDark ? colors.surfaceElevated : "#f0fdf4", color: colors.success },
    error:   { icon: "alert-circle" as const,     bg: isDark ? colors.surfaceElevated : "#fef2f2", color: colors.danger },
    warning: { icon: "warning" as const,          bg: isDark ? colors.surfaceElevated : "#fffbeb", color: colors.warning },
    info:    { icon: "information-circle" as const, bg: isDark ? colors.surfaceElevated : "#f0f9ff", color: colors.info },
  }
  const config = paletteMap[type]

  useEffect(() => {
    if (visible) {
      if (timer.current) clearTimeout(timer.current)
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 200 }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start()
      timer.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(translateY, { toValue: -80, duration: 220, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]).start(() => onHideRef.current())
      }, duration)
    }
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [visible, message, duration, opacity, translateY])

  if (!visible) return null

  return (
    <Animated.View
      style={[
        styles.container,
        { top: insets.top + 12, backgroundColor: config.bg, borderColor: colors.border, borderWidth: isDark ? 1 : 0, opacity, transform: [{ translateY }] },
      ]}
      pointerEvents="none"
    >
      <AppIcon name={config.icon} size={20} color={config.color} />
      <Text style={[styles.message, { color: config.color }]} numberOfLines={2}>{message}</Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9999,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
})