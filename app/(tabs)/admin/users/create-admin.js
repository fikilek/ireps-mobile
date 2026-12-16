import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { httpsCallable } from "firebase/functions";
import { Formik } from "formik";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Divider, TextInput } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";

import { invitationSentMessage } from "../../../../src/features/auth/authMessages";
import { functions } from "@/src/firebase";
import { useAuth } from "@/src/hooks/useAuth";
import { FORM_TEXT } from "../../../../src/theme/formColors";

const inviteOfficeUser = httpsCallable(functions, "inviteAdminUser");

export default function CreateAdminScreen() {
  const router = useRouter();
  const { role: requestedRole } = useLocalSearchParams();
  const { isSPU, profile, ready } = useAuth();
  const role = requestedRole === "SALES" ? "SALES" : "ADM";
  const roleLabel = role === "SALES" ? "Sales" : "Administrator";
  const canInvite = isSPU && profile?.accountStatus === "ACTIVE" &&
    profile.employment?.serviceProvider?.id === "smarsId";

  if (!ready) return null;
  if (!canInvite) return <Redirect href="/admin/users" />;

  const handleSubmit = async (values) => {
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
      if (!data?.oneTimePassword) throw new Error("Invitation credential missing.");

      // AU-R001 9: the one-time password is shown once, now, and the screen stays put until it has
      // been read.
      const { title, message } = invitationSentMessage({
        role: roleLabel,
        name: values.name,
        email,
        oneTimePassword: data.oneTimePassword,
      });

      Alert.alert(title, message, [
        { text: "I have written it down", onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert("Command Error", "Could not complete the invitation.");
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{ title: role === "SALES" ? "Create Sales User" : "Create Admin User" }} />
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
  submitBtn: {
    marginTop: 20,
    borderRadius: 12,
    backgroundColor: "#2563eb", // 🎯 Admin Blue
    height: 50,
    justifyContent: "center",
  },
});
