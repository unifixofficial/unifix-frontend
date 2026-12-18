import { Stack } from "expo-router";
import { useAppTheme } from "@/theme";

export default function AuthLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="otp-verification" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="complete-profile" />
      <Stack.Screen name="select-role" />
    </Stack>
  );
}