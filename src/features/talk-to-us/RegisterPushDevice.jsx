import { useState } from "react";
import { Text } from "react-native";
import { Button, Dialog, Portal, TextInput } from "react-native-paper";
import { claimSpuPushDevice, isTalkToUsDevicePush } from "./pushRegistration";

export default function RegisterPushDevice() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isTalkToUsDevicePush) return null;

  function close() {
    if (busy) return;
    setOpen(false);
    setCode("");
    setError("");
    setConfirmation("");
  }

  async function register() {
    setBusy(true);
    setError("");
    try {
      setConfirmation(await claimSpuPushDevice(code.trim().toUpperCase()));
    } catch (failure) {
      setError(failure?.code === "functions/permission-denied"
        ? "Ask SPU for a new pairing code."
        : failure?.code === "notification-permission"
          ? "Allow iREPS notifications in Android Settings to pair this phone."
          : "Could not pair the phone. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button onPress={() => setOpen(true)}>Register this device</Button>
      <Portal>
        <Dialog visible={open} onDismiss={close}>
          <Dialog.Title>Register this device</Dialog.Title>
          <Dialog.Content>
            {confirmation ? <>
              <Text>Enter this confirmation code in DEV Web under Devices.</Text>
              <Text accessibilityLabel={"Confirmation code " + confirmation}>{confirmation}</Text>
            </> : <TextInput mode="outlined" label="Pairing code from SPU" value={code} onChangeText={setCode}
              editable={!busy} autoCapitalize="characters" autoCorrect={false} maxLength={10} />}
            {error ? <Text accessibilityRole="alert">{error}</Text> : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={close} disabled={busy}>{confirmation ? "Done" : "Cancel"}</Button>
            {!confirmation && <Button mode="contained" loading={busy} disabled={busy || !/^[0-9A-F]{10}$/i.test(code.trim())}
              onPress={register}>Pair device</Button>}
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}
