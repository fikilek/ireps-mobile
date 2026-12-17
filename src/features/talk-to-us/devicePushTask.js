import * as TaskManager from "expo-task-manager";
import { auth } from "../../firebase";
import { canReadTalkToUsEnquiryFromServer } from "./devicePushAccess";
import {
  canDisplayTalkToUsDeviceMessage,
  readTalkToUsDeviceMessage,
  TALK_TO_US_LOCAL_PUSH_TYPE,
  TALK_TO_US_PUSH_TASK,
} from "./devicePushPolicy.mjs";
import {
  getRecordedTalkToUsPushSession,
  isTalkToUsDevicePush,
  isTalkToUsPushEnabled,
  isTalkToUsReceiverOptedIn,
  loadTalkToUsNotifications,
  TALK_TO_US_PUSH_CHANNEL,
} from "./pushRegistration";

if (isTalkToUsDevicePush && !TaskManager.isTaskDefined(TALK_TO_US_PUSH_TASK)) {
  TaskManager.defineTask(TALK_TO_US_PUSH_TASK, async ({ data, error }) => {
    if (error) return;
    const enquiryId = readTalkToUsDeviceMessage(data);
    if (!enquiryId || !isTalkToUsPushEnabled() || !isTalkToUsReceiverOptedIn()) return;
    try {
      const notifications = await loadTalkToUsNotifications();
      if (!notifications) return;
      const permission = await notifications.getPermissionsAsync();
      const channel = await notifications.getNotificationChannelAsync(TALK_TO_US_PUSH_CHANNEL);
      if (!permission.granted || !channel || channel.importance === notifications.AndroidImportance.NONE) {
        return;
      }

      await auth.authStateReady();
      const uid = auth.currentUser?.uid;
      const show = await canDisplayTalkToUsDeviceMessage({
        enquiryId,
        getUid: () => auth.currentUser?.uid,
        getRecordedSession: getRecordedTalkToUsPushSession,
        isEnrolled: isTalkToUsPushEnabled,
        hasOptedIn: isTalkToUsReceiverOptedIn,
        canRead: canReadTalkToUsEnquiryFromServer,
      });
      if (!show || auth.currentUser?.uid !== uid || !isTalkToUsPushEnabled() || !isTalkToUsReceiverOptedIn()) return;
      await notifications.scheduleNotificationAsync({
        identifier: "talk-to-us-" + enquiryId,
        content: {
          title: "New Talk To Us enquiry",
          data: { type: TALK_TO_US_LOCAL_PUSH_TYPE, enquiryId },
        },
        trigger: { channelId: TALK_TO_US_PUSH_CHANNEL },
      });
    } catch {
      // Leave notification delivery silent if permission, authentication or presentation fails.
    }
  });
}
