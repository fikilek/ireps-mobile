import { useAuth } from "@/src/hooks/useAuth";
import { useSignoutMutation } from "@/src/redux/authApi";
import { HeaderBackButton } from "@react-navigation/elements";
import { Redirect, Stack, useRouter } from "expo-router";
import { Button, IconButton } from "react-native-paper";
import { View } from "react-native";
import { EnquiryNotice } from "@/src/features/talk-to-us/EnquiryNotice";
import { TALK_TO_US_SETTINGS_HREF } from "@/src/features/talk-to-us/enquiries.mjs";

export const unstable_settings = { initialRouteName: "index" };

export default function TalkToUsLayout() {
  const { ready, isSales, isSPU, profile } = useAuth();
  const router = useRouter();
  const [signout, { isLoading: signingOut }] = useSignoutMutation();

  if (!ready) return null;
  if (!isSales && !isSPU) return <Redirect href="/signin" />;
  if (profile?.accountStatus !== "ACTIVE" || profile.employment?.serviceProvider?.id !== "smarsId") {
    return (
      <View>
        <EnquiryNotice error>Your account cannot access Talk To Us enquiries.</EnquiryNotice>
        <Button onPress={() => signout()} loading={signingOut} disabled={signingOut}>Sign Out</Button>
      </View>
    );
  }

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
      <Stack.Screen
        name="index"
        options={{
          title: "Talk To Us",
          headerTitleAlign: "left",
          headerLeft: ({ tintColor }) => isSPU ? (
            <HeaderBackButton
              accessibilityLabel="Back to Admin"
              tintColor={tintColor}
              onPress={() => router.dismissTo("/(tabs)/admin")}
            />
          ) : (
            <IconButton
              icon="account-circle-outline"
              size={23}
              iconColor="#2563EB"
              accessibilityLabel="Account Settings"
              onPress={() => router.navigate(TALK_TO_US_SETTINGS_HREF)}
            />
          ),
        }}
      />
      <Stack.Screen name="[enquiryId]" options={{ title: "Enquiry", gestureEnabled: false }} />
      <Stack.Screen name="account-settings" options={{ title: "Account Settings", headerBackTitle: "Talk To Us" }} />
    </Stack>
  );
}
