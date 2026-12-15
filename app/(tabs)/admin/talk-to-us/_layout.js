import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "index" };

export default function TalkToUsLayout() {
  return (
    <Stack
      screenOptions={{
        headerTitleAlign: "center",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: "#FFFFFF" },
        headerTintColor: "#0F172A",
        headerTitleStyle: { fontSize: 15, fontWeight: "900" },
        contentStyle: { backgroundColor: "#F8FAFC" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Talk To Us", headerTitleAlign: "left" }} />
      <Stack.Screen name="[enquiryId]" options={{ title: "Enquiry", gestureEnabled: false }} />
    </Stack>
  );
}
