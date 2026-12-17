import assert from "node:assert/strict";
import test from "node:test";
import {
  canDisplayTalkToUsDeviceMessage,
  isTalkToUsDeviceKey,
  readTalkToUsDeviceMessage,
  recordedTalkToUsSession,
  TALK_TO_US_LOCAL_PUSH_TYPE,
  TALK_TO_US_PUSH_TYPE,
} from "./devicePushPolicy.mjs";
import { readTalkToUsNotificationIntent } from "./notificationIntent.mjs";

const enquiryId = "5XgQf7yMFwGFZVHOscUr";
const uid = "signed-in-account";

test("only a silent Talk To Us data notification schedules the generic Android alert", () => {
  const data = { type: TALK_TO_US_PUSH_TYPE, enquiryId };
  assert.equal(readTalkToUsDeviceMessage({ data, notification: null }), enquiryId);
  assert.equal(readTalkToUsDeviceMessage({ data, notification: { title: "Generic alert" } }), null);
  assert.equal(readTalkToUsDeviceMessage({ data, actionIdentifier: "open" }), null);
  assert.equal(readTalkToUsDeviceMessage({ data: { ...data, enquiryId: "/other" } }), null);
  assert.equal(readTalkToUsDeviceMessage({ data: { ...data, type: TALK_TO_US_LOCAL_PUSH_TYPE } }), null);
  assert.equal(isTalkToUsDeviceKey("f".repeat(64)), true);
  assert.equal(isTalkToUsDeviceKey("g".repeat(64)), false);
});

test("only confirmed signed-out, enrolled devices can post without an enquiry read", async () => {
  const environment = {
    enquiryId,
    getUid: () => undefined,
    getRecordedSession: () => recordedTalkToUsSession(null),
    isEnrolled: () => true,
    hasOptedIn: () => true,
    canRead: () => assert.fail("no private read while signed out"),
  };
  assert.equal(await canDisplayTalkToUsDeviceMessage(environment), true);
  assert.equal(await canDisplayTalkToUsDeviceMessage({ ...environment, isEnrolled: () => false }), false);
  assert.equal(await canDisplayTalkToUsDeviceMessage({ ...environment, hasOptedIn: () => false }), false);
  assert.equal(await canDisplayTalkToUsDeviceMessage({ ...environment, getRecordedSession: () => undefined }), false);
  assert.equal(await canDisplayTalkToUsDeviceMessage({
    ...environment, getRecordedSession: () => recordedTalkToUsSession(uid),
  }), false);
});

test("a signed-in account must have server-confirmed access to the exact enquiry", async () => {
  let calls = 0;
  const environment = {
    enquiryId,
    getUid: () => uid,
    getRecordedSession: () => recordedTalkToUsSession(uid),
    isEnrolled: () => true,
    hasOptedIn: () => true,
    canRead: (id, viewer) => {
      calls++;
      assert.equal(id, enquiryId);
      assert.equal(viewer, uid);
      return true;
    },
  };
  assert.equal(await canDisplayTalkToUsDeviceMessage(environment), true);
  assert.equal(calls, 1);
  assert.equal(await canDisplayTalkToUsDeviceMessage({ ...environment, hasOptedIn: () => false }), false);
  assert.equal(calls, 1);
  assert.equal(await canDisplayTalkToUsDeviceMessage({ ...environment, canRead: () => false }), false);
  assert.equal(await canDisplayTalkToUsDeviceMessage({
    ...environment, getRecordedSession: () => recordedTalkToUsSession("other"),
  }), false);
  assert.equal(calls, 1);
});

test("the device and auth state must still match after the enquiry read", async () => {
  let currentUid = uid;
  let enrolled = true;
  let optedIn = true;
  const environment = {
    enquiryId,
    getUid: () => currentUid,
    getRecordedSession: () => recordedTalkToUsSession(uid),
    isEnrolled: () => enrolled,
    hasOptedIn: () => optedIn,
    canRead: async () => {
      currentUid = "another-account";
      return true;
    },
  };
  assert.equal(await canDisplayTalkToUsDeviceMessage(environment), false);
  currentUid = uid;
  assert.equal(await canDisplayTalkToUsDeviceMessage({
    ...environment,
    canRead: async () => {
      enrolled = false;
      return true;
    },
  }), false);
  enrolled = true;
  assert.equal(await canDisplayTalkToUsDeviceMessage({
    ...environment, canRead: async () => {
      optedIn = false;
      return true;
    },
  }), false);
});

test("a locally presented device alert can only open through the matching feature", () => {
  const response = {
    actionIdentifier: "open",
    notification: {
      request: {
        identifier: "talk-to-us-" + enquiryId,
        content: { data: { type: TALK_TO_US_LOCAL_PUSH_TYPE, enquiryId } },
      },
    },
  };
  assert.equal(readTalkToUsNotificationIntent(response, "open"), null);
  assert.deepEqual(readTalkToUsNotificationIntent(response, "open", true), {
    identifier: "talk-to-us-" + enquiryId,
    enquiryId,
  });
});
