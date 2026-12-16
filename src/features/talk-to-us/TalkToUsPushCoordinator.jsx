import { useRootNavigationState, useRouter, useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "../../hooks/useAuth";
import { TALK_TO_US_DETAIL_HREF } from "./enquiries.mjs";
import { useTalkToUsAccess } from "./TalkToUsAccessProvider";
import { readTalkToUsNotificationIntent } from "./notificationIntent.mjs";
import {
  isTalkToUsPushAvailable,
  loadTalkToUsNotifications,
  refreshTalkToUsPushRegistration,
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
          const intent = readTalkToUsNotificationIntent(response, notifications.DEFAULT_ACTION_IDENTIFIER);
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
    if (!isTalkToUsPushAvailable || !uid || logoutInProgress || !pushEnabled) return undefined;
    const refresh = (token) => {
      void refreshTalkToUsPushRegistration(uid, token).catch(() => {});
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
  }, [uid, logoutInProgress, pushEnabled]);

  useEffect(() => {
    if (!pending || !rootNavigation?.key || !ready || logoutInProgress) return;
    if (rootGroup === "onboarding" || mustChangePassword) return;
    if (!uid) {
      if (rootGroup !== "(auth)") router.replace("/signin");
      return;
    }
    if (rootGroup === "(auth)" || !policyReady) return;
    if (scope && isSales && rootGroup !== "talk-to-us") return;

    if (scope) {
      router.push(
        {
          pathname: TALK_TO_US_DETAIL_HREF,
          params: { enquiryId: pending.enquiryId },
        },
        { withAnchor: true },
      );
    }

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
  }, [
    policyReady, scope, logoutInProgress, mustChangePassword, pending,
    ready, rootGroup, rootNavigation?.key, router, uid, isSales,
  ]);

  return null;
}
