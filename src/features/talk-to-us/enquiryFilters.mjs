import { talkToUsReasonLabel } from "./enquiries.mjs";

export const ENQUIRY_FILTER_REASONS = [
  "discussion",
  "demo",
  "question",
  "feedback",
  "partnership",
  "other",
].map((value) => ({ value, label: talkToUsReasonLabel(value) }));

export const ENQUIRY_FILTER_CONTENTS = [
  { value: "message", label: "Message only" },
  { value: "voice", label: "Voice clip only" },
  { value: "both", label: "Message and voice clip" },
  { value: "contact", label: "Contact only" },
];

export const ENQUIRY_FILTER_PERIODS = [
  { value: "", label: "Any date" },
  { value: "today", label: "Today" },
  { value: "seven", label: "Last 7 days" },
  { value: "thirty", label: "Last 30 days" },
  { value: "custom", label: "Custom date range" },
];

export const EMPTY_ENQUIRY_FILTER = Object.freeze({
  reason: Object.freeze([]),
  includes: Object.freeze([]),
  period: "",
  from: "",
  to: "",
});

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// SAST uses UTC+2 year-round, regardless of the device's time zone.
const SAST_OFFSET_MS = 2 * HOUR_MS;

function sastMidnight(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return NaN;
  return midnight.getTime() - SAST_OFFSET_MS;
}

function getDateBounds({ period, from, to }, now) {
  if (!period) return {};

  if (period === "custom") {
    const start = sastMidnight(from);
    const end = sastMidnight(to);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return { error: "format" };
    if (start > end) return { error: "order" };
    return { start, end: end + DAY_MS };
  }

  const daysBeforeToday = { today: 0, seven: 6, thirty: 29 }[period];
  const today = Math.floor((now + SAST_OFFSET_MS) / DAY_MS) * DAY_MS - SAST_OFFSET_MS;
  return { start: today - daysBeforeToday * DAY_MS, end: today + DAY_MS };
}

function matchesDate({ receivedAt }, { start, end }) {
  if (start === undefined) return true;
  if (receivedAt == null) return false;

  const received = typeof receivedAt.toDate === "function" ? receivedAt.toDate() : new Date(receivedAt);
  const instant = received.getTime();
  return instant >= start && instant < end;
}

function getContents({ message, voiceClip }) {
  const hasMessage = typeof message === "string" && Boolean(message.trim());
  if (hasMessage && voiceClip) return "both";
  if (hasMessage) return "message";
  return voiceClip ? "voice" : "contact";
}

function matchesSelection(selected, value) {
  return selected.length === 0 || selected.includes(value);
}

export function enquiryFilterGroupCount({ reason, includes, period }) {
  return Number(reason.length > 0) + Number(includes.length > 0) + Number(Boolean(period));
}

export function filterEnquiries(enquiries, filters, now = Date.now()) {
  if (enquiryFilterGroupCount(filters) === 0) return enquiries;

  const bounds = getDateBounds(filters, now);
  if (bounds.error) return [];

  return enquiries.filter((enquiry) => (
    matchesSelection(filters.reason, enquiry.reasonCode) &&
    matchesSelection(filters.includes, getContents(enquiry)) &&
    matchesDate(enquiry, bounds)
  ));
}

export function getEnquiryFilterSummary(enquiries, filters, now = Date.now()) {
  const bounds = getDateBounds(filters, now);
  const reasonCounts = Object.fromEntries(ENQUIRY_FILTER_REASONS.map(({ value }) => [value, 0]));
  const includesCounts = Object.fromEntries(ENQUIRY_FILTER_CONTENTS.map(({ value }) => [value, 0]));
  let matchCount = 0;

  if (!bounds.error) {
    for (const enquiry of enquiries) {
      if (!matchesDate(enquiry, bounds)) continue;

      const { reasonCode } = enquiry;
      const contents = getContents(enquiry);
      const reasonMatches = matchesSelection(filters.reason, reasonCode);
      const contentsMatch = matchesSelection(filters.includes, contents);

      if (contentsMatch && typeof reasonCounts[reasonCode] === "number") reasonCounts[reasonCode] += 1;
      if (reasonMatches) includesCounts[contents] += 1;
      if (reasonMatches && contentsMatch) matchCount += 1;
    }
  }

  return { reasonCounts, includesCounts, matchCount, dateError: bounds.error };
}
