import { isTalkToUsEnquiryId } from "./enquiries.mjs";
import { TALK_TO_US_LOCAL_PUSH_TYPE, TALK_TO_US_PUSH_TYPE } from "./devicePushPolicy.mjs";

export function readTalkToUsNotificationIntent(response, defaultActionIdentifier, devicePush = false) {
  if (!response || response.actionIdentifier !== defaultActionIdentifier) return null;

  const request = response.notification?.request;
  const knownPayloads = [request?.content?.data, request?.trigger?.remoteMessage?.data];
  const payload = knownPayloads.find(value => value?.type === TALK_TO_US_PUSH_TYPE ||
    (devicePush && value?.type === TALK_TO_US_LOCAL_PUSH_TYPE));
  if (typeof request?.identifier !== "string" || !isTalkToUsEnquiryId(payload?.enquiryId)) return null;

  return { identifier: request.identifier, enquiryId: payload.enquiryId };
}
