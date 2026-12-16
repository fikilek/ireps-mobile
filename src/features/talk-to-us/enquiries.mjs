export const TALK_TO_US_COLLECTION = "talk_to_us_enquiries";
export const TALK_TO_US_ACCESS_COLLECTION = "talk_to_us_access";
export const TALK_TO_US_ACCESS_DENIED = Object.freeze({ accessEnabled: false, pushEnabled: false });
export const TALK_TO_US_LIST_HREF = "/talk-to-us";
export const TALK_TO_US_DETAIL_HREF = "/talk-to-us/[enquiryId]";
export const TALK_TO_US_SETTINGS_HREF = "/talk-to-us/account-settings";

const projects = new Set(["ireps2", "ireps-test", "ireps-5c3e9"]);
const reasonLabels = new Map([
  ["discussion", "Request a discussion"],
  ["demo", "Request an iREPS demonstration"],
  ["question", "Ask a question"],
  ["feedback", "Provide feedback"],
  ["partnership", "Explore a business partnership"],
  ["other", "Other"],
]);

const receiptTime = new Intl.DateTimeFormat("en-ZA", {
  timeZone: "Africa/Johannesburg",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function isEligibleForTalkToUs(authState, projectId) {
  const { ready, user, profile, logoutInProgress } = authState;
  return Boolean(
    ready &&
    !logoutInProgress &&
    user?.uid &&
    projects.has(projectId) &&
    profile?.accountStatus === "ACTIVE" &&
    profile.employment?.serviceProvider?.id === "smarsId" &&
    (profile.employment.role === "SALES" || profile.employment.role === "SPU"),
  );
}

export function readConfirmedTalkToUsAccess(snapshot) {
  if (!snapshot || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return null;

  const access = snapshot.data();
  if (access?.accessEnabled !== true || typeof access.pushEnabled !== "boolean") {
    return TALK_TO_US_ACCESS_DENIED;
  }

  return { accessEnabled: true, pushEnabled: access.pushEnabled };
}

export function isTalkToUsEnquiryId(value) {
  return typeof value === "string" && /^[a-z0-9]{20}$/iu.test(value);
}

export function talkToUsReasonLabel(reasonCode) {
  return reasonLabels.get(reasonCode) ?? "Enquiry";
}

function normalizeSearchText(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function searchEnquiries(enquiries, searchText) {
  const term = normalizeSearchText(searchText);
  if (!term) return enquiries;

  return enquiries.filter(({ name, surname, organisation, enquiryId }) =>
    [[name, surname].filter(Boolean).join(" "), organisation, enquiryId]
      .some((value) => normalizeSearchText(value).includes(term)),
  );
}

export function formatEnquiryReceipt(receivedAt) {
  if (receivedAt == null) return "Receipt time unavailable";
  const date = typeof receivedAt.toDate === "function"
    ? receivedAt.toDate()
    : new Date(receivedAt);
  return Number.isFinite(date.getTime())
    ? `${receiptTime.format(date)} SAST`
    : "Receipt time unavailable";
}

export function enquiryContents({ message, voiceClip }) {
  const contents = [];
  if (message?.trim()) contents.push("Message");
  if (voiceClip) contents.push("Voice clip");
  return contents.length ? contents : ["Contact only"];
}
