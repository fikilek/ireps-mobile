import { Slot, useRouter, useSegments } from "expo-router";
import { memo, useEffect, useState } from "react";
import { ActivityIndicator, LogBox, StyleSheet, Text, View } from "react-native";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider } from "react-redux";

import { PersistGate } from "redux-persist/integration/react";
import "../src/services/fwr-monitoring/fwrLocationTask";
import "../src/features/talk-to-us/devicePushTask";
import { DiscoveryProvider } from "../src/context/DiscoveryContext";
import { GeoProvider } from "../src/context/GeoContext";
import { irepsPaperTheme } from "../src/theme/formColors";
import { InstallationProvider } from "../src/context/InstallationContext";
import { MapProvider } from "../src/context/MapContext";
import { WarehouseProvider } from "../src/context/WarehouseContext";
import { TALK_TO_US_LIST_HREF } from "../src/features/talk-to-us/enquiries.mjs";
import { TalkToUsAccessProvider } from "../src/features/talk-to-us/TalkToUsAccessProvider";
import TalkToUsPushCoordinator from "../src/features/talk-to-us/TalkToUsPushCoordinator";
import { isTalkToUsDevicePush } from "../src/features/talk-to-us/pushRegistration";
import { auth } from "../src/firebase";
import { useAuth } from "../src/hooks/useAuth";
import AuthBootstrap from "../src/navigation/AuthBootstrap";
import { persistor, store } from "../src/redux/store";
import FwrMonitoringCoordinator from "../src/services/fwr-monitoring/FwrMonitoringCoordinator";
import { startInformalErfQueueSyncService } from "../src/services/startInformalErfQueueSyncService";
import { startMeterDiscoveryQueueSyncService } from "../src/services/startMeterDiscoveryQueueSyncService";

// Development client only. React Navigation logs this when a second app root
// registers deep linking, which happens on a reload in the dev client. The
// check is skipped in release builds, so a field phone never sees it: nothing
// in this app configures linking twice, the manifest already sets
// launchMode="singleTask", and Expo Router owns the only navigator.
//
// It is silenced because dismissing the red toast crashes the app outright:
// React Native's own LogBoxDialogSurfaceDelegate.hide tries to close a dialog
// on an activity that is no longer attached.
if (__DEV__) {
  LogBox.ignoreLogs([
    "Looks like you have configured linking in multiple places",
  ]);
}

const AuthGate = memo(function AuthGate() {
  const {
    user: reduxUser,
    profile,
    status,
    isLoading: reduxLoading,
    isADM,
    isMNG,
    isSales,
    logoutInProgress,
  } = useAuth();

  const segments = useSegments();
  const router = useRouter();

  const user = logoutInProgress ? null : reduxUser || auth.currentUser;
  const isLoading = reduxLoading && !user;

  const [isLayoutReady, setIsLayoutReady] = useState(false);

  useEffect(() => {
    setIsLayoutReady(true);
  }, []);

  useEffect(() => {
    if (!isLayoutReady || isLoading) return;

    const rootSegment = segments[0];
    if (isTalkToUsDevicePush && rootSegment === "confirm-device") return;
    const isAtWelcome = segments.length === 0;
    const inAuthGroup = rootSegment === "(auth)";
    const inOnboardingGroup = rootSegment === "onboarding";

    const mustChangePassword = profile?.onboarding?.mustChangePassword === true;
    const activeWorkbase = profile?.access?.activeWorkbase || null;

    if (!user) {
      if (!inAuthGroup && !isAtWelcome) {
        router.replace("/signin");
      }
      return;
    }

    // AU-R001 5: a password change the office demands comes before everything else — whatever the
    // person's onboarding status, role or workbase, and before the welcome screen. It used to catch
    // only users still being onboarded, so a working field worker walked straight past it.
    if (mustChangePassword) {
      if (rootSegment !== "onboarding" || segments[1] !== "change-password") {
        router.replace("/onboarding/change-password");
      }
      return;
    }

    if (isSales) {
      if (rootSegment !== "talk-to-us") router.replace(TALK_TO_US_LIST_HREF);
      return;
    }

    if (isAtWelcome) return;

    if (
      !mustChangePassword &&
      !activeWorkbase &&
      (status === "PENDING" ||
        status === "COMPLETED" ||
        status === "WORKBASE_REQUIRED" ||
        status === "AWAITING_INITIAL_SIGNUP")
    ) {
      if (rootSegment !== "onboarding" || segments[1] !== "select-workbase") {
        router.replace("/onboarding/select-workbase");
      }
      return;
    }

    switch (status) {
      case "AWAITING-MNG-CONFIRMATION":
      case "AWAITING-ADM-CONFIRMATION":
        if (isMNG || isADM) {
          if (
            rootSegment !== "onboarding" ||
            segments[1] !== "confirm-appointment"
          ) {
            router.replace("/onboarding/confirm-appointment");
          }
        } else {
          if (
            rootSegment !== "onboarding" ||
            segments[1] !== "awaiting-mng-confirmation"
          ) {
            router.replace("/onboarding/awaiting-mng-confirmation");
          }
        }
        return;

      // An invited admin carries AWAITING_INITIAL_SIGNUP and every workbase from the moment they are
      // invited. Nothing routed that status anywhere, so they signed in and sat on a screen that
      // never moved. Now that they must set their own password first (AU-R001 5), they go on into
      // the app once it is done.
      case "AWAITING_INITIAL_SIGNUP":
      case "COMPLETE":
      case "COMPLETED":
        if (inAuthGroup || inOnboardingGroup || isAtWelcome) {
          router.replace("/(tabs)/erfs");
        }
        return;

      default:
        return;
    }
  }, [
    user,
    profile,
    status,
    isLoading,
    segments,
    isLayoutReady,
    logoutInProgress,
    isADM,
    isMNG,
    isSales,
    router,
  ]);

  const showOverlay =
    logoutInProgress || !isLayoutReady || isLoading || (user && !status);

  if (!showOverlay || (isTalkToUsDevicePush && segments[0] === "confirm-device")) return null;

  return (
    <View style={styles.loadingOverlay}>
      <ActivityIndicator size="large" color="#2563eb" />
      <Text style={styles.loadingText}>Synchronizing iREPS Registry...</Text>
      <Text style={styles.subLoadingText}>Verifying Garrison Credentials</Text>
    </View>
  );
});

const InformalErfQueueSyncCoordinator = memo(
  function InformalErfQueueSyncCoordinator() {
    const { user, profile, status, logoutInProgress, isSales } = useAuth();

    const agentUid = user?.uid || null;
    const agentName =
      profile?.profile?.displayName ||
      user?.displayName ||
      "iREPS User";

    useEffect(() => {
      if (
        logoutInProgress ||
        isSales ||
        !agentUid ||
        !["COMPLETE", "COMPLETED"].includes(String(status || "").toUpperCase())
      ) {
        return undefined;
      }

      return startInformalErfQueueSyncService({
        agentUid,
        agentName,
      });
    }, [
      agentUid,
      agentName,
      logoutInProgress,
      isSales,
      status,
    ]);

    return null;
  },
);

const MeterDiscoveryQueueSyncCoordinator = memo(
  function MeterDiscoveryQueueSyncCoordinator() {
    const { user, profile, status, logoutInProgress, isSales } = useAuth();

    const agentUid = user?.uid || null;
    const agentName =
      profile?.profile?.displayName ||
      user?.displayName ||
      "iREPS User";

    useEffect(() => {
      if (
        logoutInProgress ||
        isSales ||
        !agentUid ||
        !["COMPLETE", "COMPLETED"].includes(String(status || "").toUpperCase())
      ) {
        return undefined;
      }

      return startMeterDiscoveryQueueSyncService({
        agentUid,
        agentName,
      });
    }, [
      agentUid,
      agentName,
      logoutInProgress,
      isSales,
      status,
    ]);

    return null;
  },
);

const SessionSlot = memo(function SessionSlot() {
  const { logoutInProgress } = useAuth();

  if (logoutInProgress) return null;

  return <Slot />;
});

export default function RootLayout() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <GeoProvider>
          <WarehouseProvider>
            <MapProvider>
              <PaperProvider theme={irepsPaperTheme}>
                <SafeAreaProvider>
                  <DiscoveryProvider>
                    <InstallationProvider>
                      <AuthBootstrap />
                      <FwrMonitoringCoordinator />
                      <InformalErfQueueSyncCoordinator />
                      <MeterDiscoveryQueueSyncCoordinator />
                      <AuthGate />
                      <TalkToUsAccessProvider>
                        <SessionSlot />
                        <TalkToUsPushCoordinator />
                      </TalkToUsAccessProvider>
                    </InstallationProvider>
                  </DiscoveryProvider>
                </SafeAreaProvider>
              </PaperProvider>
            </MapProvider>
          </WarehouseProvider>
        </GeoProvider>
      </PersistGate>
    </Provider>
  );
}

const styles = StyleSheet.create({
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "white",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2000,
  },
  loadingText: {
    marginTop: 15,
    fontSize: 14,
    color: "#1e293b",
    fontWeight: "600",
  },
  subLoadingText: {
    marginTop: 4,
    fontSize: 11,
    color: "#64748b",
  },
});
