import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { useAppTheme } from "@/theme";

export default function TermsAndConditionsScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const canGoBack = router.canGoBack?.() ?? false;

  const url =
    type === "privacy"
      ? "https://unifix-app.onrender.com/privacy"
      : type === "copyright"
      ? "https://unifix-app.onrender.com/copyright"
      : "https://unifix-app.onrender.com/terms";

  const injectScript = `
    const style = document.createElement('style');
    style.textContent = \`
      .tnc-navbar { display: none !important; }
      .tnc-footer { display: none !important; }
      .tnc-container { padding-top: 20px !important; }
      body { padding-top: 0 !important; margin-top: 0 !important; }
    \`;
    document.head.appendChild(style);
  `;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + 12,
            backgroundColor: colors.headerBg,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.surfaceAlt }]}
          onPress={() => (canGoBack ? router.back() : router.replace("/(auth)/login" as any))}
        >
          <Ionicons name="arrow-back" size={18} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarBrand, { color: colors.text }]}>UniFiX</Text>
        <View style={{ width: 36 }} />
      </View>
      <WebView
        source={{ uri: url }}
        style={styles.webview}
        startInLoadingState={true}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        injectedJavaScript={injectScript}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarBrand: { fontSize: 16, fontWeight: "800" },
  webview: { flex: 1 },
});