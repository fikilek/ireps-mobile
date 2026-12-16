import { clearOfficeInvitationSetup, getOfficeInvitationSetupEmail } from "@/src/features/auth/officeInvitationSetup";
import { TALK_TO_US_LIST_HREF } from "@/src/features/talk-to-us/enquiries.mjs";
import { useAuth } from "@/src/hooks/useAuth";
import { Redirect, Stack, useRouter, useSegments } from "expo-router";
import { IconButton } from "react-native-paper";
import { useSignoutMutation } from "../../src/redux/authApi";

export default function OnboardingLayout() {
  const [signout, { isLoading }] = useSignoutMutation();
  const { user, isSales, profile } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const changingPassword = segments[1] === "change-password";

  if (isSales && (!changingPassword || !profile?.onboarding?.mustChangePassword)) {
    return <Redirect href={TALK_TO_US_LIST_HREF} />;
  }

  function backToSignIn() {
    if (!user && getOfficeInvitationSetupEmail()) {
      clearOfficeInvitationSetup();
      router.replace("/signin");
      return;
    }
    void signout();
  }

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitleStyle: {
          fontWeight: "900",
          color: "#1e293b",
        },
        // 🎯 THE FIX: Manually provide an escape route
        headerLeft: () => (
          <IconButton
            icon="arrow-left"
            disabled={isLoading}
            onPress={backToSignIn}
          />
        ),
      }}
    >
      <Stack.Screen
        name="complete-invited-profile"
        options={{ title: "COMPLETE SIGNUP" }}
      />

      <Stack.Screen
        name="awaiting-mng-confirmation"
        options={{ title: "PENDING APPROVAL" }}
      />

      {/* AU-R001 5: this screen is shown to anybody the office demands a new password from, not
          only to people being onboarded, so it needs its own title. */}
      <Stack.Screen
        name="change-password"
        options={{ title: "CHANGE PASSWORD" }}
      />

      <Stack.Screen
        name="select-workbase"
        options={{ title: "SELECT JURISDICTION" }}
      />

      <Stack.Screen name="waiting-sp" options={{ title: "AWAITING SP" }} />

      <Stack.Screen
        name="waiting-workbase"
        options={{ title: "AWAITING WORKBASE" }}
      />
    </Stack>
  );
}
