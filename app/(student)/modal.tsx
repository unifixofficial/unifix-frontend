import { useMemo } from "react";
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from "react-native";
import { router } from "expo-router";
import { useAppTheme, ThemeColors } from "@/theme";

export default function ModalScreen() {
  const { colors, resolvedScheme } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <Text style={styles.title}>Information</Text>
      <Text style={styles.body}>UNIFIX is your campus maintenance and complaint management portal.</Text>
      <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()}>
        <Text style={styles.closeBtnText}>Close</Text>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", padding: 32 },
    title: { fontSize: 24, fontWeight: "800", color: c.accent, marginBottom: 16 },
    body: { fontSize: 15, color: c.textSecondary, textAlign: "center", lineHeight: 24, marginBottom: 32 },
    closeBtn: { backgroundColor: c.accent, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 40 },
    closeBtnText: { color: c.white, fontSize: 16, fontWeight: "700" },
  });
