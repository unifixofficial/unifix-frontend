import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAppTheme } from "@/theme";

type ModalVariant = "confirm" | "success" | "error" | "info";

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  variant?: ModalVariant;
  showIcon?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

const VARIANT_CONFIG: Record<ModalVariant, { icon: AppIconName; colorKey: "accent" | "success" | "danger" | "info" }> = {
  confirm: { icon: "help-circle-outline", colorKey: "accent" },
  success: { icon: "checkmark-circle-outline", colorKey: "success" },
  error: { icon: "alert-circle-outline", colorKey: "danger" },
  info: { icon: "information-circle-outline", colorKey: "info" },
};

export default function ConfirmModal({
  visible,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  destructive = false,
  variant = "confirm",
  showIcon = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { colors } = useAppTheme();
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  const isSingleButton = !onCancel;
  const shouldShowIcon = showIcon && (isSingleButton || variant !== "confirm");
  const config = VARIANT_CONFIG[variant];
  const iconColor = colors[config.colorKey];

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(cardOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.92, duration: 150, useNativeDriver: true }),
        Animated.timing(cardOpacity, { toValue: 0, duration: 150, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, backdropOpacity, cardOpacity, scale]);

  const handleBackdropPress = () => {
    if (loading) return;
    if (onCancel) onCancel();
    else onConfirm();
  };

  const confirmColor =
    variant === "error" || destructive
      ? colors.danger
      : variant === "success"
      ? colors.success
      : variant === "info"
      ? colors.info
      : colors.accent;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleBackdropPress}
      accessible
      accessibilityViewIsModal
    >
      <Pressable style={styles.backdrop} onPress={handleBackdropPress}>
        <Animated.View style={[styles.backdropFill, { opacity: backdropOpacity, backgroundColor: colors.backdrop }]} />
      </Pressable>

      <View style={styles.centeredView} pointerEvents="box-none">
        <Animated.View style={[styles.card, { opacity: cardOpacity, transform: [{ scale }], backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}>
          {shouldShowIcon && (
            <View style={styles.iconWrap}>
              <View style={[styles.iconCircle, { backgroundColor: colors[`${config.colorKey}Soft` as "accentSoft" | "successSoft" | "dangerSoft" | "infoSoft"] }]}>
                <AppIcon name={config.icon} size={28} color={iconColor} />
              </View>
            </View>
          )}

          <Text style={[styles.title, { color: colors.text }, !shouldShowIcon && { paddingTop: 28 }]} accessibilityRole="header">
            {title}
          </Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

          <View style={[styles.divider, { backgroundColor: colors.dividerLight }]} />

          <View style={styles.actions}>
            {!isSingleButton && (
              <>
                <TouchableOpacity
                  style={[styles.cancelBtn, loading && { opacity: 0.4 }]}
                  onPress={loading ? undefined : onCancel}
                  activeOpacity={0.7}
                  accessibilityLabel={cancelText}
                  accessibilityRole="button"
                  disabled={loading}
                >
                  <Text style={[styles.cancelText, { color: colors.textSecondary }]}>{cancelText}</Text>
                </TouchableOpacity>
                <View style={[styles.actionDivider, { backgroundColor: colors.dividerLight }]} />
              </>
            )}
            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={loading ? undefined : onConfirm}
              activeOpacity={0.7}
              accessibilityLabel={confirmText}
              accessibilityRole="button"
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={confirmColor} />
              ) : (
                <Text style={[styles.confirmText, { color: confirmColor }]}>
                  {confirmText}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  backdropFill: {
    ...StyleSheet.absoluteFillObject,
  },
  centeredView: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  card: {
    width: "100%",
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
  },
  iconWrap: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 12,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  divider: {
    height: 1,
  },
  actions: {
    flexDirection: "row",
    height: 52,
  },
  cancelBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 15,
    fontWeight: "600",
  },
  actionDivider: {
    width: 1,
  },
  confirmBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
