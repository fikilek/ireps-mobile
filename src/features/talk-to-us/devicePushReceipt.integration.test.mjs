import assert from "node:assert/strict";
import test from "node:test";
import { loadEntry } from "../meters/entryTestHarness.mjs";

const enquiryId = "5XgQf7yMFwGFZVHOscUr";
const proof = "9".repeat(64);
const data = { data: { type: "talkToUsEnquiry", enquiryId, receiptProof: proof } };

function setup({ optedIn, failReceipt = false, enrolled = true }) {
  const events = [];
  let handler;
  loadEntry("src/features/talk-to-us/devicePushTask.js", {
    "expo-task-manager": {
      isTaskDefined: () => false,
      defineTask: (name, callback) => { handler = callback; },
    },
    "./src/firebase.js": { auth: { currentUser: null, authStateReady: async () => {} } },
    "./src/features/talk-to-us/devicePushAccess.js": {
      canReadTalkToUsEnquiryFromServer: () => assert.fail("Signed-out task cannot read the enquiry"),
    },
    "./src/features/talk-to-us/pushRegistration.js": {
      acknowledgeTalkToUsDevicePush: async (id, receivedProof) => {
        assert.equal(id, enquiryId);
        assert.equal(receivedProof, proof);
        events.push("receipt");
        if (failReceipt) throw Error("Connection lost");
      },
      getRecordedTalkToUsPushSession: () => "signed-out",
      isTalkToUsDevicePush: true,
      isTalkToUsPushEnabled: () => enrolled,
      isTalkToUsReceiverOptedIn: () => optedIn,
      TALK_TO_US_PUSH_CHANNEL: "talk-to-us",
      loadTalkToUsNotifications: async () => ({
        getPermissionsAsync: async () => ({ granted: true }),
        getNotificationChannelAsync: async () => ({ importance: 4 }),
        AndroidImportance: { NONE: 0 },
        scheduleNotificationAsync: async () => { events.push("alert"); },
      }),
    },
  });
  return { handler, events };
}

test("a signed-out Android device records receipt while alerts are Off", async () => {
  const { handler, events } = setup({ optedIn: false });
  await handler({ data });
  assert.deepEqual(events, ["receipt"]);
});

test("a receipt upload failure does not stop an allowed signed-out alert", async () => {
  const { handler, events } = setup({ optedIn: true, failReceipt: true });
  await handler({ data });
  assert.deepEqual(events, ["receipt", "alert"]);
});

test("a handset without a confirmed registration does not report receipt", async () => {
  const { handler, events } = setup({ optedIn: true, enrolled: false });
  await handler({ data });
  assert.deepEqual(events, []);
});
