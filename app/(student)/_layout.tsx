import { Stack } from "expo-router";
import { View } from "react-native";
import { ErpRadialFAB } from "@/components/erp/ErpRadialFAB";
import { useAppTheme } from "@/theme";

export default function StudentLayout() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="Home" />
        <Stack.Screen name="submit-complaint" />
        <Stack.Screen name="complaint-success" />
        <Stack.Screen name="my-complaints" />
        <Stack.Screen name="report-ragging" />
        <Stack.Screen name="erp-login" />
        <Stack.Screen name="erp-dashboard" />
        <Stack.Screen name="erp-attendance" />
        <Stack.Screen name="erp-subjects" />
        <Stack.Screen name="erp-syllabus" />
        <Stack.Screen name="erp-results" />
        <Stack.Screen name="erp-assignments" />
        <Stack.Screen name="erp-quizzes" />
        <Stack.Screen name="erp-timetable" />
        <Stack.Screen name="erp-fees" />
        <Stack.Screen name="erp-updates" />
        <Stack.Screen name="erp-profile" />
        <Stack.Screen name="modal" options={{ presentation: "modal" }} />
      </Stack>
      <ErpRadialFAB />
    </View>
  );
}