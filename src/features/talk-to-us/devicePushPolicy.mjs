import { isTalkToUsEnquiryId } from "./enquiries.mjs";

export const TALK_TO_US_PUSH_TASK = "talk-to-us-device-notification";
export const TALK_TO_US_PUSH_TYPE = "talkToUsEnquiry";
export const TALK_TO_US_LOCAL_PUSH_TYPE = "talkToUsDeviceEnquiry";

export function isTalkToUsDeviceKey(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export function readTalkToUsDeviceMessage(payload) {
  if (!payload || payload.notification != null || payload.actionIdentifier != null) return null;
  const data = payload.data;
  return data?.type === TALK_TO_US_PUSH_TYPE && isTalkToUsEnquiryId(data.enquiryId)
    ? data.enquiryId
    : null;
}

export function recordedTalkToUsSession(uid) {
  return uid ? "user:" + uid : "signed-out";
}

export async function canDisplayTalkToUsDeviceMessage({
  enquiryId, getUid, getRecordedSession, isEnrolled, hasOptedIn, canRead,
}) {
  if (!isTalkToUsEnquiryId(enquiryId) || !isEnrolled() || !hasOptedIn()) return false;
  const uid = getUid();
  const session = getRecordedSession();
  if (!uid) return session === recordedTalkToUsSession(null);
  if (session !== recordedTalkToUsSession(uid)) return false;
  return await canRead(enquiryId, uid)
    && getUid() === uid
    && getRecordedSession() === session
    && isEnrolled()
    && hasOptedIn();
}
