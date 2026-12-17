import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { act, create } from "react-test-renderer";
import { loadEntry, nativeHosts } from "../meters/entryTestHarness.mjs";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

for (const role of ["SALES", "SPU", "ADM"]) {
  test(`DEV ${role} Account Settings keeps the receiving choice independent of sender policy`, async t => {
    let optedIn = false;
    const choices = [];
    const listeners = new Set();
    const mutation = () => [() => assert.fail("No account or sender update was expected"), {}];
    const AccountSettings = loadEntry("src/features/auth/AccountSettings.jsx", {
      "react-native": {
        ...nativeHosts,
        Modal: ({ visible, children }) => visible ? children : null,
        Switch: "Switch",
        StyleSheet: { create: styles => styles },
      },
      "react-native-paper": { Button: "Button" },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": { MaterialCommunityIcons: "Icon" },
      "@/src/hooks/useAuth": {
        useAuth: () => ({
          user: { uid: "test-user" },
          profile: { employment: { role } },
          isSales: role === "SALES",
          isSPU: role === "SPU",
        }),
      },
      "@/src/redux/authApi": {
        useSetActiveWorkbaseMutation: mutation,
        useSignoutMutation: mutation,
        useUpdateProfileMutation: mutation,
      },
      "@/src/features/talk-to-us/TalkToUsAccessProvider": {
        useTalkToUsAccess: () => ({ ready: true, pushEnabled: false }),
      },
      "@/src/features/talk-to-us/pushRegistration": {
        isTalkToUsDevicePush: true,
        isTalkToUsPushAvailable: true,
        isTalkToUsPushEnabled: () => false,
        isTalkToUsReceiverOptedIn: () => optedIn,
        setTalkToUsPushEnabled: () => assert.fail("Receiver switch changed registration"),
        setTalkToUsReceiverOptIn: async (uid, enabled) => {
          assert.equal(uid, "test-user");
          choices.push(enabled);
          optedIn = enabled;
          listeners.forEach(listener => listener());
          return enabled;
        },
        subscribeTalkToUsPush: listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
    });

    let screen;
    await act(async () => {
      screen = create(React.createElement(AccountSettings, { salesOnly: role === "SALES" }));
    });
    t.after(() => act(() => screen.unmount()));

    const switches = screen.root.findAllByType("Switch");
    if (role === "ADM") {
      assert.equal(switches.length, 0);
      return;
    }

    assert.equal(switches.length, 1);
    const [control] = switches;
    assert.equal(control.props.accessibilityLabel, "Talk To Us notifications");
    assert.equal(control.props.value, false);
    await act(() => control.props.onValueChange(true));
    assert.equal(control.props.value, true);
    await act(() => control.props.onValueChange(false));
    assert.equal(control.props.value, false);
    assert.deepEqual(choices, [true, false]);
  });
}
