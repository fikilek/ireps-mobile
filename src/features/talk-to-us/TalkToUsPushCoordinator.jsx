import { useRootNavigationState, useRouter, useSegments } from "expo-router";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useAuth } from "../../hooks/useAuth";
import { canReadTalkToUsEnquiryFromServer } from "./devicePushAccess";
import { TALK_TO_US_DETAIL_HREF, TALK_TO_US_LIST_HREF } from "./enquiries.mjs";
import { useTalkToUsAccess } from "./TalkToUsAccessProvider";
import { readTalkToUsNotificationIntent } from "./notificationIntent.mjs";
import { readDeviceVerificationSms } from "./deviceVerificationSms.mjs";
import {
  answerDeviceVerification,
  isTalkToUsDevicePush,
  isTalkToUsPushAvailable,
  isTalkToUsPushEnabled,
  loadTalkToUsNotifications,
  refreshTalkToUsDeviceRegistration,
  refreshTalkToUsPushRegistration,
  subscribeTalkToUsPush,
} from "./pushRegistration";

export default function TalkToUsPushCoordinator() {
  const authState = useAuth();
  const { ready, user, profile, logoutInProgress, isSales } = authState;
  const router = useRouter();
  const rootNavigation = useRootNavigationState();
  const rootGroup = useSegments()[0];
  const [pending, setPending] = useState(null);
  const notificationsRef = useRef(null);
  const lastHandled = useRef(null);
  const uid = user?.uid;
  const { ready: policyReady, scope, pushEnabled } = useTalkToUsAccess();
  const mustChangePassword = profile?.onboarding?.mustChangePassword === true;
  const deviceEnrolled = useSyncExternalStore(subscribeTalkToUsPush,
    () => isTalkToUsDevicePush && isTalkToUsPushEnabled(), () => false);

  useEffect(() => {
    if (!isTalkToUsDevicePush) return undefined;
    const receiver = requireOptionalNativeModule("IrepsDeviceVerification");
    if (!receiver) return undefined;

    const listen = () => {
      void receiver.listen().catch(() => {});
    };
    const incoming = receiver.addListener("onVerificationSms", ({ message }) => {
      listen();
      const challenge = readDeviceVerificationSms(message);
      if (challenge) {
        void answerDeviceVerification(challenge, () => receiver.createDeviceKey()).catch(() => {});
      }
    });
    const appState = AppState.addEventListener("change", state => {
      if (state === "active") listen();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") listen();
    }, 4 * 60_000);
    listen();
    return () => {
      incoming.remove();
      appState.remove();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!isTalkToUsPushAvailable) return undefined;
    let disposed = false;
    let subscription;
    loadTalkToUsNotifications()
      .then(async (notifications) => {
        if (disposed || !notifications) return;
        notificationsRef.current = notifications;
        const receive = (response) => {
          if (disposed) return;
          const intent = readTalkToUsNotificationIntent(response, notifications.DEFAULT_ACTION_IDENTIFIER, isTalkToUsDevicePush);
          if (intent && intent.identifier !== lastHandled.current) setPending(intent);
        };
        subscription = notifications.addNotificationResponseReceivedListener(receive);
        receive(await notifications.getLastNotificationResponseAsync());
      })
      .catch(() => {});

    return () => {
      disposed = true;
      subscription?.remove();
    };
  }, []);

  useEffect(() => {
    if (!isTalkToUsPushAvailable || (!deviceEnrolled && (!uid || logoutInProgress || !pushEnabled))) {
      return undefined;
    }
    const refresh = (token) => {
      const result = deviceEnrolled
        ? refreshTalkToUsDeviceRegistration(token)
        : refreshTalkToUsPushRegistration(uid, token);
      void result.catch(() => {});
    };
    refresh();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });

    let disposed = false;
    let subscription;
    loadTalkToUsNotifications().then((notifications) => {
      if (!disposed && notifications) {
        subscription = notifications.addPushTokenListener((token) => refresh(token.data));
      }
    }).catch(() => {});

    return () => {
      disposed = true;
      appState.remove();
      subscription?.remove();
    };
  }, [uid, logoutInProgress, pushEnabled, deviceEnrolled]);

  useEffect(() => {
    if (!pending || !rootNavigation?.key || !ready || logoutInProgress) return;
    if (rootGroup === "onboarding" || mustChangePassword) return;
    if (!uid) {
      if (rootGroup !== "(auth)") router.replace("/signin");
      return;
    }
    if (rootGroup === "(auth)" || !policyReady) return;
    if ((scope || isTalkToUsDevicePush) && isSales && rootGroup !== "talk-to-us") return;
    if (isTalkToUsDevicePush && rootGroup !== "(tabs)" && rootGroup !== "talk-to-us") return;

    let obsolete = false;
    async function openEnquiry() {
      const allowed = scope && (!isTalkToUsDevicePush ||
        await canReadTalkToUsEnquiryFromServer(pending.enquiryId, uid));
      if (obsolete || pending.identifier === lastHandled.current) return;

      lastHandled.current = pending.identifier;
      setPending(null);
      const notifications = notificationsRef.current;
      if (notifications) {
        void notifications.getLastNotificationResponseAsync().then((response) => {
          if (response?.notification?.request?.identifier === pending.identifier) {
            return notifications.clearLastNotificationResponseAsync();
          }
          return undefined;
        }).catch(() => {});
      }

      if (allowed) {
        router.push({
          pathname: TALK_TO_US_DETAIL_HREF,
          params: { enquiryId: pending.enquiryId },
        }, { withAnchor: true });
      } else if (isTalkToUsDevicePush) {
        router.replace(isSales ? TALK_TO_US_LIST_HREF : "/(tabs)/erfs");
      }
    }
    void openEnquiry();
    return () => { obsolete = true; };
  }, [
    policyReady, scope, logoutInProgress, mustChangePassword, pending,
    ready, rootGroup, rootNavigation?.key, router, uid, isSales,
  ]);

  return null;
}
