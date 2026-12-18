import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAppTheme, ThemeColors } from "@/theme";
import { useLoadingStore } from "../../store/loadingStore";

export default function ComplaintSuccessScreen() {
  const { ticketId } = useLocalSearchParams();
  const { colors, resolvedScheme } = useAppTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={s.container}>
      <StatusBar barStyle={resolvedScheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.bg} />
      <View style={s.card}>
        <View style={s.iconCircle}>
          <Ionicons name="checkmark" size={36} color={colors.accent} />
        </View>
       <Text style={s.title}>Complaint Submitted!</Text>
        <Text style={s.sub}>Your complaint has been submitted successfully.</Text>
        <View style={s.ticketBox}>
          <Text style={s.ticketLabel}>Your Ticket ID</Text>
          <Text style={s.ticketId}>{ticketId}</Text>
          <Text style={s.ticketHint}>Save this ID to track your complaint</Text>
        </View>
    <TouchableOpacity
          style={s.trackBtn}
    onPress={() => router.replace({ pathname: "/(student)/Home", params: { openTab: "complaints" } } as any)}
          activeOpacity={0.85}
        >
          <Ionicons
            name="search-outline"
            size={16}
            color={colors.white}
            style={s.btnIcon}
          />
          <Text style={s.trackBtnText}>Track My Complaint</Text>
        </TouchableOpacity>
   <TouchableOpacity
          style={s.homeBtn}
     onPress={() => {
            useLoadingStore.getState().setActiveTab("student", "home");
            router.replace({
              pathname: "/(student)/Home",
              params: { refreshComplaints: "1" },
            } as any);
          }}
          activeOpacity={0.85}
        >
          <Ionicons
            name="home-outline"
            size={16}
            color={colors.text}
            style={s.btnIcon}
          />
          <Text style={s.homeBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.bg,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    backgroundColor: c.card,
    borderRadius: 24,
    padding: 32,
    alignItems: "center",
    width: "100%",
    maxWidth: 380,
    borderWidth: 1,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: c.accentSoft,
    borderWidth: 2,
    borderColor: c.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: c.text,
    marginBottom: 8,
    textAlign: "center",
  },
  sub: {
    fontSize: 14,
    color: c.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  ticketBox: {
    backgroundColor: c.accentSoft,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    width: "100%",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  ticketLabel: {
    fontSize: 12,
    color: c.accent,
    fontWeight: "600",
    marginBottom: 6,
  },
  ticketId: {
    fontSize: 20,
    fontWeight: "800",
    color: c.accent,
    letterSpacing: 1.5,
    marginBottom: 6,
    textAlign: "center",
  },
  ticketHint: { fontSize: 11, color: c.textSecondary, textAlign: "center" },
  progressTrack: {
    width: "100%",
    height: 8,
    backgroundColor: c.border,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 8,
    marginTop: 4,
  },
  progressBar: {
    width: "50%",
    height: "100%",
    backgroundColor: c.accent,
    borderRadius: 4,
  },
  searchingText: {
    fontSize: 12,
    color: c.accent,
    fontWeight: "600",
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  assignedBox: {
    alignItems: "center",
    backgroundColor: c.accentSoft,
    borderRadius: 14,
    padding: 20,
    width: "100%",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: c.accentBorder,
  },
  assignedTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: c.accent,
    marginBottom: 4,
  },
  assignedName: {
    fontSize: 20,
    fontWeight: "800",
    color: c.text,
    marginBottom: 4,
  },
  assignedSub: { fontSize: 13, color: c.textSecondary, textAlign: "center" },
  queuedBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: c.purpleSoft,
    borderRadius: 12,
    padding: 14,
    width: "100%",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.purple,
  },
  queuedText: {
    fontSize: 13,
    color: c.purple,
    fontWeight: "600",
    flex: 1,
    lineHeight: 20,
  },
  trackBtn: {
    backgroundColor: c.accent,
    borderRadius: 14,
    paddingVertical: 14,
    width: "100%",
    alignItems: "center",
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "center",
  },
  trackBtnText: { color: c.white, fontSize: 15, fontWeight: "700" },
  homeBtn: {
    backgroundColor: c.surfaceAlt,
    borderRadius: 14,
    paddingVertical: 14,
    width: "100%",
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: c.border,
  },
  homeBtnText: { color: c.text, fontSize: 15, fontWeight: "600" },
  btnIcon: { marginRight: 8 },
});