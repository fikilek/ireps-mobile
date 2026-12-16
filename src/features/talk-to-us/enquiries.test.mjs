import assert from "node:assert/strict";
import test from "node:test";
import {
  isEligibleForTalkToUs,
  readConfirmedTalkToUsAccess,
  enquiryContents,
  formatEnquiryReceipt,
  isTalkToUsEnquiryId,
  searchEnquiries,
  talkToUsReasonLabel,
} from "./enquiries.mjs";

function activeAuthState(role = "SALES", serviceProviderId = "smarsId") {
  return {
    ready: true,
    user: { uid: "test-user" },
    profile: {
      accountStatus: "ACTIVE",
      employment: { role, serviceProvider: { id: serviceProviderId } },
    },
  };
}

test("Talk To Us eligibility requires active SMARS SPU or SALES in each supported project", () => {
  for (const project of ["ireps2", "ireps-test", "ireps-5c3e9"]) {
    assert.equal(isEligibleForTalkToUs(activeAuthState("SALES"), project), true);
    assert.equal(isEligibleForTalkToUs(activeAuthState("SPU"), project), true);
    assert.equal(isEligibleForTalkToUs(activeAuthState("SPU", "outside-smars"), project), false);
  }
  for (const role of ["ADM", "MNG", "SPV", "FWR", "GST"]) {
    assert.equal(isEligibleForTalkToUs(activeAuthState(role), "ireps2"), false);
  }
  assert.equal(isEligibleForTalkToUs(activeAuthState("SALES", "other"), "ireps2"), false);
  assert.equal(isEligibleForTalkToUs(activeAuthState(), "ireps-website"), false);
  const state = activeAuthState();
  assert.equal(isEligibleForTalkToUs({ ...state, user: null }, "ireps2"), false);
  assert.equal(isEligibleForTalkToUs({ ...state, ready: false }, "ireps2"), false);
  assert.equal(isEligibleForTalkToUs({ ...state, logoutInProgress: true }, "ireps2"), false);
  assert.equal(isEligibleForTalkToUs({ ...state, profile: { ...state.profile, accountStatus: "INACTIVE" } }, "ireps2"), false);
});

test("Talk To Us waits for server-confirmed access and gates push separately", () => {
  const snapshot = (data, metadata = {}) => ({
    data: () => data,
    metadata: { fromCache: false, hasPendingWrites: false, ...metadata },
  });
  const allowed = { accessEnabled: true, pushEnabled: true };

  assert.equal(readConfirmedTalkToUsAccess(null), null);
  assert.equal(readConfirmedTalkToUsAccess(snapshot(allowed, { fromCache: true })), null);
  assert.equal(readConfirmedTalkToUsAccess(snapshot(allowed, { hasPendingWrites: true })), null);
  assert.deepEqual(readConfirmedTalkToUsAccess(snapshot(allowed)), allowed);
  assert.deepEqual(readConfirmedTalkToUsAccess(snapshot({ ...allowed, pushEnabled: false })), {
    accessEnabled: true, pushEnabled: false,
  });
  for (const record of [undefined, { ...allowed, accessEnabled: false }, { accessEnabled: true }]) {
    assert.deepEqual(readConfirmedTalkToUsAccess(snapshot(record)), {
      accessEnabled: false, pushEnabled: false,
    });
  }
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
  assert.deepEqual(enquiryContents({ message: "  " }), ["Contact only"]);
  assert.deepEqual(enquiryContents({ message: "A question" }), ["Message"]);
  assert.deepEqual(enquiryContents({ voiceClip: {} }), ["Voice clip"]);
  assert.deepEqual(enquiryContents({ message: "A question", voiceClip: {} }), ["Message", "Voice clip"]);
  assert.equal(talkToUsReasonLabel("partnership"), "Explore a business partnership");
  assert.equal(talkToUsReasonLabel("constructor"), "Enquiry");
});

test("enquiry search keeps stream order and matches only name, organisation or document ID", () => {
  const enquiries = [
    { enquiryId: "New01", name: "Naledi", surname: "Mokoena", organisation: "Town Council" },
    { enquiryId: "Old02", name: "Johan", organisation: "District Council", message: "Mokoena" },
    { enquiryId: "Old03", surname: "Singh", email: "council@example.com" },
  ];

  assert.deepEqual(searchEnquiries(enquiries, "  naLEDI   Mokoena   "), [enquiries[0]]);
  assert.deepEqual(searchEnquiries(enquiries, "Council"), enquiries.slice(0, 2));
  assert.deepEqual(searchEnquiries(enquiries, "oLd03"), [enquiries[2]]);
  assert.deepEqual(searchEnquiries(enquiries, "Singh"), [enquiries[2]]);
  assert.deepEqual(searchEnquiries(enquiries, "example.com"), []);
  assert.equal(searchEnquiries(enquiries, "  "), enquiries);
});
