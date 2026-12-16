import AccountSettings from "@/src/features/auth/AccountSettings";
import { useAuth } from "@/src/hooks/useAuth";
import { Redirect } from "expo-router";

export default function SalesAccountSettings() {
  const { isSPU } = useAuth();
  if (isSPU) return <Redirect href="/admin/user/user-settings" />;
  return <AccountSettings salesOnly />;
}
