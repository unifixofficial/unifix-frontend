import { Stack } from "expo-router";
import { useAppTheme } from "@/theme";

export default function StaffLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="staff-dashboard" />
      <Stack.Screen name="staff-found" />
      <Stack.Screen name="staff-history" />
      <Stack.Screen name="staff-profile" />
    </Stack>
  );
}