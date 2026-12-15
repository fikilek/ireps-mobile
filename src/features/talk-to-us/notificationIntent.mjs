import { isTalkToUsEnquiryId } from "./enquiries.mjs";

export function readTalkToUsNotificationIntent(response, defaultActionIdentifier) {
  if (!response || response.actionIdentifier !== defaultActionIdentifier) return null;

  const request = response.notification?.request;
  const knownPayloads = [request?.content?.data, request?.trigger?.remoteMessage?.data];
  const payload = knownPayloads.find(value => value?.type === "talkToUsEnquiry");
  if (typeof request?.identifier !== "string" || !isTalkToUsEnquiryId(payload?.enquiryId)) return null;

  return { identifier: request.identifier, enquiryId: payload.enquiryId };
}
