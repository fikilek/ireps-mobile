import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Button, Surface, Text, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { requireOptionalNativeModule } from "expo-modules-core";
import { readDeviceConfirmationFragment } from "../src/features/talk-to-us/deviceConfirmationLink.mjs";
import { answerDeviceVerification, isTalkToUsDevicePush } from "../src/features/talk-to-us/pushRegistration";

const verificationModule = isTalkToUsDevicePush && requireOptionalNativeModule("IrepsDeviceVerification");
const invalid = "This link is invalid or has expired. Ask your iREPS administrator for a fresh SMS.";
const unavailable = "iREPS couldn’t confirm this device. Check your connection and tap the SMS link again.";

export default function ConfirmDevice() {
  const { "#": fragment } = useLocalSearchParams();
  const router = useRouter();
  const { colors } = useTheme();
  const request = useRef(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const challenge = readDeviceConfirmationFragment(fragment);
    if (!verificationModule || !challenge) return;
    if (request.current?.fragment !== fragment) {
      request.current = { fragment, result: answerDeviceVerification(challenge, () => verificationModule.createDeviceKey()) };
    }
    const active = request.current;
    let disposed = false;
    active.result.then(
      () => { if (!disposed) setResult({ fragment, confirmed: true }); },
      error => {
        if (request.current === active) request.current = null;
        if (!disposed) setResult({
          fragment,
          message: error?.code === "functions/permission-denied" ? invalid : unavailable,
        });
      },
    );
    return () => { disposed = true; };
  }, [fragment]);

  const current = result?.fragment === fragment ? result : null;
  const error = !verificationModule ? "Open this link in the matching iREPS app on Android."
    : !readDeviceConfirmationFragment(fragment) ? invalid : current?.message;
  const confirmed = current?.confirmed === true;
  function dismiss() {
    if (router.canGoBack()) router.back();
    else router.replace("/signin");
  }

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.background }]}>
      <Surface style={styles.panel} elevation={1} accessibilityLiveRegion="polite">
        {!error && !confirmed && <ActivityIndicator color={colors.primary} />}
        <Text variant="headlineSmall" style={styles.center}>
          {error ? "Could not confirm device" : confirmed ? "Device confirmed" : "Confirming this device…"}
        </Text>
        <Text variant="bodyMedium" style={styles.center}>
          {error || (confirmed ? "Your iREPS administrator can now enable push notifications for this phone."
            : "iREPS is verifying the link and the phone’s push address.")}
        </Text>
        {(error || confirmed) && (
          <Button mode="contained" onPress={dismiss} style={styles.dismiss}>Dismiss</Button>
        )}
      </Surface>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", padding: 24 },
  panel: { borderRadius: 16, gap: 12, padding: 24 },
  center: { textAlign: "center" },
  dismiss: { alignSelf: "center" },
});
