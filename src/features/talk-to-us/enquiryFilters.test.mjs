import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_ENQUIRY_FILTER,
  enquiryFilterGroupCount,
  filterEnquiries,
  getEnquiryFilterSummary,
} from "./enquiryFilters.mjs";

const at = (value) => Date.parse(value);
const voiceClip = { storagePath: "talk-to-us/voice/enquiry.webm" };
const enquiries = [
  { id: "both", reasonCode: "demo", message: "Demo, please", voiceClip, receivedAt: "2026-12-15T10:00:00Z" },
  { id: "message", reasonCode: "question", message: "How does it work?", receivedAt: "2026-12-15T09:00:00Z" },
  { id: "voice", reasonCode: "discussion", voiceClip, receivedAt: "2026-12-14T20:00:00Z" },
  { id: "contact", reasonCode: "feedback", message: "   ", receivedAt: "2026-12-13T10:00:00Z" },
];

test("empty filters preserve the streamed order and count as no active groups", () => {
  assert.equal(filterEnquiries(enquiries, EMPTY_ENQUIRY_FILTER), enquiries);
  assert.equal(enquiryFilterGroupCount(EMPTY_ENQUIRY_FILTER), 0);
  assert.equal(enquiryFilterGroupCount({ ...EMPTY_ENQUIRY_FILTER, from: "2026-12-15", to: "2026-12-15" }), 0);
});

test("enquiry options match any selection within a group and require every active group", () => {
  const filters = {
    ...EMPTY_ENQUIRY_FILTER,
    reason: ["demo", "question"],
    includes: ["voice", "message"],
  };

  assert.equal(enquiryFilterGroupCount(filters), 2);
  assert.deepEqual(filterEnquiries(enquiries, filters).map(({ id }) => id), ["message"]);
  assert.deepEqual(
    filterEnquiries(enquiries, { ...filters, includes: ["message", "both"] }).map(({ id }) => id),
    ["both", "message"],
  );
  assert.deepEqual(
    filterEnquiries(enquiries, { ...EMPTY_ENQUIRY_FILTER, includes: ["voice", "contact"] }).map(({ id }) => id),
    ["voice", "contact"],
  );
});

test("facet counts respect the other groups and the received date and match Apply results", () => {
  const filters = { ...EMPTY_ENQUIRY_FILTER, reason: ["demo"], includes: ["message"], period: "today" };
  const now = at("2026-12-15T18:00:00Z");
  const summary = getEnquiryFilterSummary(enquiries, filters, now);

  assert.equal(enquiryFilterGroupCount(filters), 3);
  assert.deepEqual(summary.reasonCounts, {
    discussion: 0, demo: 0, question: 1, feedback: 0, partnership: 0, other: 0,
  });
  assert.deepEqual(summary.includesCounts, { message: 0, voice: 0, both: 1, contact: 0 });
  assert.equal(summary.matchCount, 0);

  const newStream = [{ id: "new", reasonCode: "demo", message: "New enquiry", receivedAt: now }, ...enquiries];
  assert.equal(getEnquiryFilterSummary(newStream, filters, now).matchCount, 1);
  assert.deepEqual(filterEnquiries(newStream, filters, now).map(({ id }) => id), ["new"]);
});

test("custom SAST dates include both exact local day boundaries and accept Firestore timestamps", () => {
  const range = { ...EMPTY_ENQUIRY_FILTER, period: "custom", from: "2026-12-15", to: "2026-12-16" };
  const timestamp = { toDate: () => new Date("2026-12-14T22:00:00.000Z") };
  const stream = [
    { id: "late", receivedAt: new Date("2026-12-16T22:00:00.000Z") },
    { id: "last", receivedAt: at("2026-12-16T21:59:59.999Z") },
    { id: "first", receivedAt: timestamp },
    { id: "early", receivedAt: "2026-12-14T21:59:59.999Z" },
    { id: "invalid", receivedAt: "invalid date" },
    { id: "missing" },
  ];

  assert.deepEqual(filterEnquiries(stream, range).map(({ id }) => id), ["last", "first"]);
  assert.equal(getEnquiryFilterSummary(stream, range).matchCount, 2);
});

test("preset periods use the South African calendar day during a UTC year rollover", () => {
  const now = at("2026-12-31T22:30:00Z");
  const stream = [
    { id: "tomorrow", receivedAt: "2027-01-01T22:00:00.000Z" },
    { id: "today", receivedAt: "2026-12-31T22:00:00.000Z" },
    { id: "yesterday", receivedAt: "2026-12-31T21:59:59.999Z" },
    { id: "six days ago", receivedAt: "2026-12-25T22:00:00.000Z" },
    { id: "seven days ago", receivedAt: "2026-12-25T21:59:59.999Z" },
    { id: "29 days ago", receivedAt: "2026-12-02T22:00:00.000Z" },
    { id: "30 days ago", receivedAt: "2026-12-02T21:59:59.999Z" },
  ];
  const select = (period) => filterEnquiries(stream, { ...EMPTY_ENQUIRY_FILTER, period }, now).map(({ id }) => id);

  assert.deepEqual(select("today"), ["today"]);
  assert.deepEqual(select("seven"), ["today", "yesterday", "six days ago"]);
  assert.deepEqual(select("thirty"), ["today", "yesterday", "six days ago", "seven days ago", "29 days ago"]);
});

test("custom filters reject missing, malformed, nonexistent, and reversed dates", () => {
  const custom = { ...EMPTY_ENQUIRY_FILTER, period: "custom", from: "2026-12-15", to: "2026-12-16" };

  for (const from of ["", "15/12/2026", "2026-02-29", "2026-11-31"]) {
    const invalidRange = { ...custom, from };
    assert.equal(getEnquiryFilterSummary(enquiries, invalidRange).dateError, "format");
    assert.deepEqual(filterEnquiries(enquiries, invalidRange), []);
  }
  assert.equal(getEnquiryFilterSummary(enquiries, { ...custom, from: "2026-12-17" }).dateError, "order");
  assert.equal(getEnquiryFilterSummary(enquiries, { ...custom, from: "2024-02-29" }).dateError, undefined);
});
