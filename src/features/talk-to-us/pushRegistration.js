import Constants from "expo-constants";
import * as TaskManager from "expo-task-manager";
import { httpsCallable } from "firebase/functions";
import { Platform } from "react-native";
import { createMMKV } from "react-native-mmkv";
import uuid from "react-native-uuid";
import { auth, firebaseProjectId, functions } from "../../firebase";
import {
  isTalkToUsDeviceKey, recordedTalkToUsSession, TALK_TO_US_LOCAL_PUSH_TYPE,
  TALK_TO_US_PUSH_TASK, TALK_TO_US_PUSH_TYPE,
} from "./devicePushPolicy.mjs";

const preferences = createMMKV({ id: "talk-to-us-push" });
export const TALK_TO_US_PUSH_CHANNEL = "talk-to-us";
const channelId = TALK_TO_US_PUSH_CHANNEL;
const deviceKeyName = "deviceKey";
const managedDeviceIdName = "managedDeviceId";
const signedInStateName = "signedInState";
const registration = httpsCallable(functions, "setTalkToUsPushRegistration");
const pairDevice = httpsCallable(functions, "pairSpuPushDevice");
let notificationsModule;
let pendingRegistration = Promise.resolve();

const hasTalkToUsPushConfiguration =
  Platform.OS === "android" &&
  Constants.expoConfig?.extra?.talkToUsPushConfigured === true;

export const isTalkToUsPushAvailable =
  hasTalkToUsPushConfiguration &&
  Constants.expoConfig?.extra?.talkToUsPushReleased === true;

export const isTalkToUsDevicePush = isTalkToUsPushAvailable && firebaseProjectId === "ireps2";

function deviceKey() {
  const key = preferences.getString(deviceKeyName);
  return isTalkToUsDeviceKey(key) ? key : null;
}

export function recordTalkToUsPushSession(uid) {
  if (isTalkToUsDevicePush) preferences.set(signedInStateName, recordedTalkToUsSession(uid));
}

export function getRecordedTalkToUsPushSession() {
  return preferences.getString(signedInStateName);
}

export function loadTalkToUsNotifications() {
  if (!isTalkToUsPushAvailable) return Promise.resolve(null);

  notificationsModule ??= import("expo-notifications").then((notifications) => {
    notifications.setNotificationHandler({
      async handleNotification(notification) {
        const { content } = notification.request;
        const type = content.data?.type;
        const isEnquiry = isTalkToUsDevicePush && deviceKey()
          ? type === TALK_TO_US_LOCAL_PUSH_TYPE
          : type === TALK_TO_US_PUSH_TYPE && (!isTalkToUsDevicePush || Boolean(content.title));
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
  if (isTalkToUsDevicePush) return Boolean(preferences.getString(managedDeviceIdName) && deviceKey());
  return Boolean(uid && preferences.getString("enabledUid") === uid);
}

export function subscribeTalkToUsPush(listener) {
  const subscription = preferences.addOnValueChangedListener((key) => {
    if (key === (isTalkToUsDevicePush ? managedDeviceIdName : "enabledUid")) listener();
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

async function ensureDeviceTask(notifications) {
  if (!await TaskManager.isTaskRegisteredAsync(TALK_TO_US_PUSH_TASK)) {
    await notifications.registerTaskAsync(TALK_TO_US_PUSH_TASK);
  }
}

export function claimSpuPushDevice(code) {
  return queueRegistration(async () => {
    const notifications = await loadTalkToUsNotifications();
    if (!isTalkToUsDevicePush || !notifications) throw new Error("Device pairing unavailable.");
    await notifications.setNotificationChannelAsync(channelId, {
      name: "Talk To Us",
      importance: notifications.AndroidImportance.HIGH,
      lockscreenVisibility: notifications.AndroidNotificationVisibility.PRIVATE,
    });
    const current = await notifications.getPermissionsAsync();
    const permission = current.granted ? current : await notifications.requestPermissionsAsync();
    const channel = await notifications.getNotificationChannelAsync(channelId);
    if (!permission.granted || !channel || channel.importance === notifications.AndroidImportance.NONE) {
      throw Object.assign(new Error("Notifications unavailable."), { code: "notification-permission" });
    }

    await ensureDeviceTask(notifications);
    const token = (await notifications.getDevicePushTokenAsync()).data;
    const { data } = await pairDevice({ code, installationId: installationId(), token });
    if (!data?.id || !isTalkToUsDeviceKey(data.deviceKey) || !/^\d{6}$/.test(data.confirmation)) {
      throw new Error("Invalid pairing response.");
    }
    preferences.set(deviceKeyName, data.deviceKey);
    preferences.set(managedDeviceIdName, data.id);
    preferences.remove("registeredUid");
    preferences.remove("enabledUid");
    recordTalkToUsPushSession(auth.currentUser?.uid);
    return data.confirmation;
  });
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

    if (preferences.getString("enabledUid") !== uid) {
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

export function refreshTalkToUsDeviceRegistration(rotatedToken) {
  return queueRegistration(async () => {
    const key = deviceKey();
    const id = preferences.getString(managedDeviceIdName);
    if (!isTalkToUsDevicePush || !id || !key) return;
    const notifications = await loadTalkToUsNotifications();
    if (!notifications) return;
    const permission = await notifications.getPermissionsAsync();
    const channel = await notifications.getNotificationChannelAsync(channelId);
    if (!permission.granted || !channel || channel.importance === notifications.AndroidImportance.NONE) return;
    await ensureDeviceTask(notifications);
    const token = rotatedToken ?? (await notifications.getDevicePushTokenAsync()).data;
    try {
      await pairDevice({ id, deviceKey: key, token });
    } catch (error) {
      if (!["functions/failed-precondition", "functions/permission-denied"].includes(error?.code)) throw error;
      preferences.remove(managedDeviceIdName);
      preferences.remove(deviceKeyName);
    }
  });
}

export function revokeTalkToUsPushBeforeSignOut(uid) {
  if (isTalkToUsDevicePush && deviceKey()) return Promise.resolve();
  if (!uid || !hasTalkToUsPushConfiguration) return Promise.resolve();
  return queueRegistration(() => removeRegistration(uid));
}
