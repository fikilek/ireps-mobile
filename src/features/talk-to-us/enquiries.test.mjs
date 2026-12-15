import assert from "node:assert/strict";
import test from "node:test";
import {
  canOpenTalkToUs,
  enquiryContents,
  formatEnquiryReceipt,
  isTalkToUsEnquiryId,
  talkToUsReasonLabel,
} from "./enquiries.mjs";

function activeAuthState(role = "SPU", serviceProviderId = "smarsId") {
  return {
    ready: true,
    user: { uid: "test-user" },
    profile: {
      accountStatus: "ACTIVE",
      employment: { role, serviceProvider: { id: serviceProviderId } },
    },
  };
}

test("Talk To Us requires an active SMARS SPU or ADM in a supported project", () => {
  for (const project of ["ireps2", "ireps-test", "ireps-5c3e9"]) {
    for (const role of ["SPU", "ADM"]) {
      assert.equal(canOpenTalkToUs(activeAuthState(role), project), true);
    }
  }
  for (const role of ["MNG", "SPV", "FWR", "GST"]) {
    assert.equal(canOpenTalkToUs(activeAuthState(role), "ireps2"), false);
  }
  assert.equal(canOpenTalkToUs(activeAuthState("ADM", "other"), "ireps2"), false);
  assert.equal(canOpenTalkToUs(activeAuthState(), "ireps-website"), false);
  const state = activeAuthState();
  assert.equal(canOpenTalkToUs({ ...state, user: null }, "ireps2"), false);
  assert.equal(canOpenTalkToUs({ ...state, ready: false }, "ireps2"), false);
  assert.equal(canOpenTalkToUs({ ...state, logoutInProgress: true }, "ireps2"), false);
  assert.equal(canOpenTalkToUs({ ...state, profile: { ...state.profile, accountStatus: "INACTIVE" } }, "ireps2"), false);
});

test("a push or card opens a single valid enquiry document ID", () => {
  const id = "K7NeibWVkWYb89stStb4";
  assert.equal(isTalkToUsEnquiryId(id), true);
  assert.equal(isTalkToUsEnquiryId([id]), false);
  assert.equal(isTalkToUsEnquiryId(`${id}/recording`), false);
  assert.equal(isTalkToUsEnquiryId(id.slice(1)), false);
});

test("receipt time keeps the SAST day boundary", () => {
  const date = new Date("2026-12-15T23:12:00.000Z");
  const formatted = formatEnquiryReceipt({ toDate: () => date });
  assert.match(formatted, /16/);
  assert.match(formatted, /01:12 SAST$/);
  assert.equal(formatEnquiryReceipt(null), "Receipt time unavailable");
});

test("cards identify attachments independently without opening the enquiry", () => {
  assert.deepEqual(enquiryContents({}), ["Contact only"]);
  assert.deepEqual(enquiryContents({ message: "A question" }), ["Message"]);
  assert.deepEqual(enquiryContents({ voiceClip: {} }), ["Voice clip"]);
  assert.deepEqual(enquiryContents({ message: "A question", voiceClip: {} }), ["Message", "Voice clip"]);
  assert.equal(talkToUsReasonLabel("partnership"), "Explore a business partnership");
  assert.equal(talkToUsReasonLabel("constructor"), "Enquiry");
});
