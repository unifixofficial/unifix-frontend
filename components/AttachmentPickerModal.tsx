import { AppIcon } from "@/components/AppIcon";
import { useEffect, useRef } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme";

interface AttachmentPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onGallery: () => void;
  onCamera: () => void;
  title?: string;
  galleryLabel?: string;
  cameraLabel?: string;
}

export default function AttachmentPickerModal({
  visible,
  onClose,
  onGallery,
  onCamera,
  title = "Add Photo",
  galleryLabel = "Choose from Gallery",
  cameraLabel = "Take a Photo",
}: AttachmentPickerModalProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(300)).current;
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 300,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, backdropOpacity, sheetTranslateY]);

  const handleGallery = () => {
    onClose();
    if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    actionTimerRef.current = setTimeout(onGallery, 50);
  };

  const handleCamera = () => {
    onClose();
    if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    actionTimerRef.current = setTimeout(onCamera, 50);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View
          style={[styles.backdropFill, { opacity: backdropOpacity, backgroundColor: colors.backdrop }]}
        />
      </Pressable>

      <View style={styles.sheetContainer} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.sheetBg,
              borderColor: colors.border,
              borderWidth: 1,
              paddingBottom: insets.bottom + 16,
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>

          <TouchableOpacity
            style={styles.row}
            onPress={handleGallery}
            activeOpacity={0.7}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.accentSoft }]}>
              <AppIcon name="image-outline" size={22} color={colors.accent} />
            </View>
      <Text style={[styles.rowLabel, { color: colors.text }]}>{galleryLabel}</Text>
            <AppIcon name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.dividerLight }]} />

          <TouchableOpacity
            style={styles.row}
            onPress={handleCamera}
            activeOpacity={0.7}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.accentSoft }]}>
              <AppIcon name="camera-outline" size={22} color={colors.accent} />
            </View>
         <Text style={[styles.rowLabel, { color: colors.text }]}>{cameraLabel}</Text>
            <AppIcon name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.cancelRow, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={[styles.cancelLabel, { color: colors.textSecondary }]}>Cancel</Text>
          </TouchableOpacity>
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
  sheetContainer: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 4,
    gap: 16,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginHorizontal: 4,
  },
  cancelRow: {
    marginTop: 12,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    borderWidth: 1,
  },
  cancelLabel: {
    fontSize: 15,
    fontWeight: "700",
  },
});
