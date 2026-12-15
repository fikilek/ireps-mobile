import assert from "node:assert/strict";
import test from "node:test";
import { readTalkToUsNotificationIntent } from "./notificationIntent.mjs";

const defaultAction = "expo.modules.notifications.actions.DEFAULT";
const enquiryId = "PmJVYZ1tZ6UWN4bSywQ8";
const enquiry = { type: "talkToUsEnquiry", enquiryId };

function response({ data, trigger, actionIdentifier = defaultAction } = {}) {
  return {
    actionIdentifier,
    notification: {
      request: { identifier: "message-1", content: { data }, trigger },
    },
  };
}

test("reads the exact enquiry reference from a Talk To Us notification tap", () => {
  assert.deepEqual(readTalkToUsNotificationIntent(response({ data: enquiry }), defaultAction), {
    identifier: "message-1",
    enquiryId,
  });
});

test("reads the Android launch intent when FCM data is supplied through the native trigger", () => {
  const launchResponse = response({ data: {}, trigger: { remoteMessage: { data: enquiry } } });
  assert.deepEqual(readTalkToUsNotificationIntent(launchResponse, defaultAction), {
    identifier: "message-1",
    enquiryId,
  });
});

test("ignores another notification type, a non-open action and a malformed enquiry reference", () => {
  for (const other of [
    null,
    response({ data: { ...enquiry, type: "other" } }),
    response({ data: enquiry, actionIdentifier: "dismiss" }),
    response({ data: { ...enquiry, enquiryId: "../../admin" } }),
  ]) {
    assert.equal(readTalkToUsNotificationIntent(other, defaultAction), null);
  }
});
