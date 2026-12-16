// app/(auth)/_layout.js
import { TALK_TO_US_LIST_HREF } from "@/src/features/talk-to-us/enquiries.mjs";
import { useAuth } from "@/src/hooks/useAuth";
import { Redirect, Slot } from "expo-router";

export default function AuthLayout() {
  const { isSales, profile } = useAuth();
  if (isSales) {
    return <Redirect href={profile?.onboarding?.mustChangePassword ? "/onboarding/change-password" : TALK_TO_US_LIST_HREF} />;
  }
  return <Slot />;
}
