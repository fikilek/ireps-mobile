import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { httpsCallable } from "firebase/functions";
import { Formik } from "formik";
import { useRef, useState } from "react";
import { Alert, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Button, Dialog, Divider, Portal, TextInput } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";

import { firebaseProjectId, functions } from "@/src/firebase";
import { useAuth } from "@/src/hooks/useAuth";
import { FORM_TEXT } from "../../../../src/theme/formColors";

const inviteOfficeUser = httpsCallable(functions, "inviteAdminUser");
const cancelInvitation = httpsCallable(functions, "cancelOfficeInvitation");
const setupOrigin = {
  ireps2: "https://ireps2.web.app",
  "ireps-test": "https://ireps-test.web.app",
  "ireps-5c3e9": "https://ireps-5c3e9.web.app",
}[firebaseProjectId];

function validSetupLink(setupUrl) {
  if (!setupOrigin || typeof setupUrl !== "string") return false;
  const prefix = `${setupOrigin}/complete-invitation#token=`;
  return setupUrl.startsWith(prefix) && /^[A-Za-z0-9_-]{43}$/.test(setupUrl.slice(prefix.length));
}

export default function CreateAdminScreen() {
  const router = useRouter();
  const { role: requestedRole } = useLocalSearchParams();
  const { isSPU, profile, ready } = useAuth();
  const role = requestedRole === "SALES" ? "SALES" : "ADM";
  const roleLabel = role === "SALES" ? "Sales" : "Administrator";
  const invitation = useRef(null);
  const [pendingEmail, setPendingEmail] = useState(null);
  const [operation, setOperation] = useState(null);
  const [error, setError] = useState("");
  const [canFinish, setCanFinish] = useState(false);
  const canInvite = isSPU && profile?.accountStatus === "ACTIVE" &&
    profile.employment?.serviceProvider?.id === "smarsId";

  if (!ready) return null;
  if (!canInvite) return <Redirect href="/admin/users" />;

  const handleSubmit = async (values) => {
    if (invitation.current) return;
    // 🛡️ FORM VALIDATION
    if (!values.email || !values.name || !values.surname) {
      return Alert.alert("Hold!", "All identity fields are required.");
    }

    try {
      const email = values.email.toLowerCase().trim();
      const { data } = await inviteOfficeUser({
        email,
        name: values.name.trim(),
        surname: values.surname.trim(),
        role,
      });
      if (
        typeof data?.uid !== "string" || !data.uid ||
        typeof data.invitationId !== "string" || !data.invitationId ||
        !validSetupLink(data.setupUrl)
      ) {
        throw new Error("Invitation setup link unavailable.");
      }

      // Keep the bearer link in memory solely for the native share sheet.
      invitation.current = { uid: data.uid, invitationId: data.invitationId, setupUrl: data.setupUrl };
      setError("");
      setCanFinish(false);
      setPendingEmail(email);
    } catch {
      Alert.alert("Command Error", "Could not complete the invitation.");
    }
  };

  function closeResult() {
    invitation.current = null;
    setPendingEmail(null);
    router.dismissTo("/admin/users");
  }

  async function shareSetupLink() {
    const issued = invitation.current;
    if (!issued || issued.busy) return;

    issued.busy = true;
    setOperation("share");
    setError("");
    try {
      const { action } = await Share.share({
        message: `You’ve been invited to iREPS. Open this private link to set your password.\n\n${issued.setupUrl}`,
      }, { dialogTitle: "Share setup link" });
      // Android reports that the sheet opened, so the inviter decides when to finish.
      if (action === Share.sharedAction) setCanFinish(true);
    } catch {
      setError("Could not open sharing. Try again.");
    } finally {
      issued.busy = false;
      setOperation(null);
    }
  }

  async function cancelPendingInvitation() {
    const issued = invitation.current;
    if (!issued || issued.busy) return;

    issued.busy = true;
    setOperation("cancel");
    setError("");
    try {
      const { data } = await cancelInvitation({ uid: issued.uid, invitationId: issued.invitationId });
      if (data?.cancelled !== true) throw new Error("Invitation cancellation unconfirmed.");
      closeResult();
    } catch {
      setError("Could not cancel the invitation. Try again.");
    } finally {
      issued.busy = false;
      setOperation(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{
        title: role === "SALES" ? "Create Sales User" : "Create Admin User",
        headerBackVisible: !pendingEmail,
        gestureEnabled: !pendingEmail,
      }} />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.sovereignLabel}>Appoint {roleLabel} ({role})</Text>

        <Formik
          initialValues={{ email: "", name: "", surname: "" }}
          onSubmit={handleSubmit}
        >
          {({ handleChange, handleSubmit, isSubmitting, values }) => (
            <View style={styles.form}>
              {/* IDENTITY INPUTS */}
              <TextInput
                label="Email Address"
                value={values.email}
                onChangeText={handleChange("email")}
                mode="outlined"
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
              />

              <View style={styles.row}>
                <TextInput
                  label="First Name"
                  value={values.name}
                  onChangeText={handleChange("name")}
                  mode="outlined"
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  label="Surname"
                  value={values.surname}
                  onChangeText={handleChange("surname")}
                  mode="outlined"
                  style={[styles.input, { flex: 1 }]}
                />
              </View>

              <Divider style={styles.divider} />

              {/* 🏛️ FIXED PRIVILEGE CARD */}
              <View style={styles.privilegeBox}>
                <Text style={styles.boxLabel}>Operational Jurisdiction</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoText}>
                    {role === "SALES" ? "TALK TO US" : "GLOBAL ACCESS (ALL LMs)"}
                  </Text>
                </View>

                <Text style={[styles.boxLabel, { marginTop: 12 }]}>
                  Assigned Entity
                </Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoText}>SMARS (OWNER)</Text>
                </View>
              </View>

              <Button
                mode="contained"
                onPress={handleSubmit}
                loading={isSubmitting}
                disabled={isSubmitting}
                style={styles.submitBtn}
                labelStyle={{ fontWeight: "900" }}
              >
                APPOINT TO SMARS
              </Button>
            </View>
          )}
        </Formik>
      </ScrollView>
      <Portal>
        <Dialog visible={Boolean(pendingEmail)} dismissable={false} dismissableBackButton={false}>
          <Dialog.Title>Invitation ready</Dialog.Title>
          <Dialog.Content>
            <Text>Share the setup link privately with {pendingEmail}.</Text>
            {error ? <Text accessibilityLiveRegion="polite" style={styles.invitationError}>{error}</Text> : null}
          </Dialog.Content>
          <Dialog.Actions style={styles.invitationActions}>
            <Button onPress={cancelPendingInvitation} disabled={Boolean(operation)} loading={operation === "cancel"}>
              Cancel
            </Button>
            <Button mode="contained" onPress={shareSetupLink} disabled={Boolean(operation)} loading={operation === "share"}>
              Share setup link
            </Button>
            {canFinish && (
              <Button onPress={closeResult} disabled={Boolean(operation)}>
                Done
              </Button>
            )}
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  container: { padding: 24 },
  sovereignLabel: {
    fontSize: 11,
    fontWeight: "900",
    color: "#2563eb",
    textTransform: "uppercase",
    marginBottom: 24,
    letterSpacing: 1,
  },
  form: { gap: 12 },
  row: { flexDirection: "row", gap: 10 },
  input: { backgroundColor: "#f8fafc" },
  divider: { marginVertical: 8, backgroundColor: "transparent" },
  privilegeBox: {
    padding: 20,
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  boxLabel: {
    fontSize: 9,
    fontWeight: "900",
    color: FORM_TEXT,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoRow: {
    marginTop: 4,
  },
  infoText: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1e40af",
  },
  invitationActions: { flexWrap: "wrap", rowGap: 6 },
  invitationError: { color: "#B91C1C", marginTop: 8 },
  submitBtn: {
    marginTop: 20,
    borderRadius: 12,
    backgroundColor: "#2563eb", // 🎯 Admin Blue
    height: 50,
    justifyContent: "center",
  },
});
