import Constants from "expo-constants";
import { httpsCallable } from "firebase/functions";
import { Platform } from "react-native";
import { createMMKV } from "react-native-mmkv";
import uuid from "react-native-uuid";
import { auth, functions } from "../../firebase";

const preferences = createMMKV({ id: "talk-to-us-push" });
const channelId = "talk-to-us";
const registration = httpsCallable(functions, "setTalkToUsPushRegistration");
let notificationsModule;
let pendingRegistration = Promise.resolve();

const hasTalkToUsPushConfiguration =
  Platform.OS === "android" &&
  Constants.expoConfig?.extra?.talkToUsPushConfigured === true;

export const isTalkToUsPushAvailable =
  hasTalkToUsPushConfiguration &&
  Constants.expoConfig?.extra?.talkToUsPushReleased === true;

export function loadTalkToUsNotifications() {
  if (!isTalkToUsPushAvailable) return Promise.resolve(null);

  notificationsModule ??= import("expo-notifications").then((notifications) => {
    notifications.setNotificationHandler({
      async handleNotification(notification) {
        const isEnquiry = notification.request.content.data?.type === "talkToUsEnquiry";
        return {
          shouldShowBanner: isEnquiry,
          shouldShowList: isEnquiry,
          shouldPlaySound: isEnquiry,
          shouldSetBadge: false,
        };
      },
    });
    return notifications;
  });
  return notificationsModule;
}

function installationId() {
  const saved = preferences.getString("installationId");
  if (saved) return saved;

  const created = uuid.v4();
  preferences.set("installationId", created);
  return created;
}

function queueRegistration(operation) {
  const result = pendingRegistration.then(operation);
  pendingRegistration = result.catch(() => {});
  return result;
}

export function isTalkToUsPushEnabled(uid) {
  return Boolean(uid && preferences.getString("enabledUid") === uid);
}

export function subscribeTalkToUsPush(listener) {
  const subscription = preferences.addOnValueChangedListener((key) => {
    if (key === "enabledUid") listener();
  });
  return () => subscription.remove();
}

function requireCurrentUser(uid) {
  if (!uid || auth.currentUser?.uid !== uid) {
    throw new Error("Sign in again to change Talk To Us notifications.");
  }
}

async function removeRegistration(uid) {
  if (!uid || preferences.getString("registeredUid") !== uid) return;
  requireCurrentUser(uid);
  await registration({ installationId: installationId(), enabled: false });
  preferences.remove("registeredUid");
  preferences.remove("enabledUid");
}

async function saveRegistration(uid, token) {
  requireCurrentUser(uid);
  if (!token || typeof token !== "string") throw new Error("Android push token unavailable.");

  // Keep the installation eligible for cleanup if the server commits but its response is lost.
  const priorUid = preferences.getString("registeredUid");
  preferences.set("registeredUid", uid);
  try {
    await registration({ installationId: installationId(), enabled: true, token });
  } catch (error) {
    const rejected = error?.code === "functions/permission-denied" ||
      error?.code === "functions/invalid-argument";
    if (rejected && !priorUid) preferences.remove("registeredUid");
    if (rejected && priorUid && priorUid !== uid) preferences.set("registeredUid", priorUid);
    throw error;
  }
  preferences.set("enabledUid", uid);
}

export function setTalkToUsPushEnabled(uid, enabled) {
  return queueRegistration(async () => {
    if (!enabled) {
      await removeRegistration(uid);
      return false;
    }

    requireCurrentUser(uid);
    const notifications = await loadTalkToUsNotifications();
    if (!notifications) return false;
    await notifications.setNotificationChannelAsync(channelId, {
      name: "Talk To Us",
      importance: notifications.AndroidImportance.HIGH,
    });
    const current = await notifications.getPermissionsAsync();
    const permission = current.granted ? current : await notifications.requestPermissionsAsync();
    const channel = await notifications.getNotificationChannelAsync(channelId);
    if (!permission.granted || channel?.importance === notifications.AndroidImportance.NONE) {
      await removeRegistration(uid);
      return false;
    }

    const token = await notifications.getDevicePushTokenAsync();
    await saveRegistration(uid, token.data);
    return true;
  });
}

export function refreshTalkToUsPushRegistration(uid, rotatedToken) {
  return queueRegistration(async () => {
    if (!uid || auth.currentUser?.uid !== uid) return;
    if (preferences.getString("registeredUid") !== uid) return;

    if (!isTalkToUsPushEnabled(uid)) {
      await removeRegistration(uid);
      return;
    }
    const notifications = await loadTalkToUsNotifications();
    if (!notifications) return;

    const permission = await notifications.getPermissionsAsync();
    const channel = await notifications.getNotificationChannelAsync(channelId);
    if (!permission.granted || channel?.importance === notifications.AndroidImportance.NONE) {
      await removeRegistration(uid);
      return;
    }

    const token = rotatedToken ?? (await notifications.getDevicePushTokenAsync()).data;
    await saveRegistration(uid, token);
  });
}

export function revokeTalkToUsPushBeforeSignOut(uid) {
  if (!uid || !hasTalkToUsPushConfiguration) return Promise.resolve();
  return queueRegistration(() => removeRegistration(uid));
}
