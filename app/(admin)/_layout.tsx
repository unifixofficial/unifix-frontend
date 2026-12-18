import { Stack } from "expo-router";
import { useAppTheme } from "@/theme";

export default function AdminLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="admin-dashboard" />
      <Stack.Screen name="AdminComplaintsScreen" />
      <Stack.Screen name="AdminHistoryScreen" />
      <Stack.Screen name="AdminHomeScreen" />
      <Stack.Screen name="AdminProfileScreen" />
      <Stack.Screen name="DeletionsScreen" />
      <Stack.Screen name="IdCardsScreen" />
      <Stack.Screen name="MaintenanceScreen" />
      <Stack.Screen name="SecurityScreen" />
      <Stack.Screen name="StaffUsersScreen" />
    </Stack>
  );
}