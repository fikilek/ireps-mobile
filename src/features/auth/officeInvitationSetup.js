import { httpsCallable } from "firebase/functions";
import { functions } from "../../firebase";

const invitationSignInErrors = new Set([
  "auth/user-disabled",
  "auth/invalid-credential",
  "auth/invalid-login-credentials",
  "auth/user-not-found",
  "auth/wrong-password",
]);
const beginSetup = httpsCallable(functions, "beginOfficeInvitationSetup");
const completeSetup = httpsCallable(functions, "completeOfficeInvitationSetup");

// The setup expires with the app process. It never enters a route, Redux or device storage.
let pendingSetup;

export async function tryOfficeInvitationSetup(error, email, oneTimePassword) {
  if (!invitationSignInErrors.has(error?.code)) return false;

  try {
    const { data } = await beginSetup({ email, oneTimePassword });
    if (typeof data?.setupToken !== "string" || !data.setupToken) return false;
    pendingSetup = { email, setupToken: data.setupToken };
    return true;
  } catch {
    return false;
  }
}

export function getOfficeInvitationSetupEmail() {
  return pendingSetup?.email ?? null;
}

export function clearOfficeInvitationSetup() {
  pendingSetup = undefined;
}

export async function finishOfficeInvitationSetup(newPassword) {
  const setup = pendingSetup;
  if (!setup) return false;

  const { data } = await completeSetup({ ...setup, newPassword });
  if (data?.activated !== true) return false;
  if (pendingSetup === setup) clearOfficeInvitationSetup();
  return true;
}
