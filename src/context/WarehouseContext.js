// src/context/WarehouseContext.js

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { firebaseProjectId } from "../firebase";
import { canOpenTalkToUs } from "../features/talk-to-us/enquiries.mjs";
import {
  getWardStreamHold,
  holdWardStreamsForFirstEnquiry,
  subscribeToWardStreamHold,
} from "../features/talk-to-us/enquiryFirstTrial";
import { withoutDeletedWork } from "../features/trns/deletedWork";
import { useGeo } from "./GeoContext";
import { useAuth } from "../hooks/useAuth";

import { useGetAstsByLmPcodeWardPcodeQuery } from "../redux/astsApi";
import { useGetErfsByLmPcodeWardPcodeQuery } from "../redux/erfsApi";
import { useGetWardsByLocalMunicipalityQuery } from "../redux/geoApi";
import { useGetPremisesByLmPcodeWardPcodeQuery } from "../redux/premisesApi";
import { useGetTrnsByLmPcodeWardPcodeQuery } from "../redux/trnsApi";

import {
  buildGeoLibrary,
  selectFilteredErfs,
  selectFilteredMeters,
  selectFilteredPrems,
  selectFilteredTrns,
  selectFilteredWards,
} from "./warehouseSelectors";

export const WarehouseContext = createContext(null);

export const WarehouseProvider = ({ children }) => {
  const authState = useAuth();
  const { isAuthenticated, logoutInProgress } = authState;
  const sessionActive = isAuthenticated && !logoutInProgress;
  const { geoState } = useGeo();
  const { selectedLm, selectedWard } = geoState || {};

  const lmPcode = sessionActive
    ? selectedLm?.pcode || selectedLm?.id || null
    : null;

  const { data: wardsList = [], isLoading: wardsLoading } =
    useGetWardsByLocalMunicipalityQuery(lmPcode, {
      skip: !sessionActive || !lmPcode,
    });

  const wards = useMemo(() => {
    if (!lmPcode) return [];

    return (wardsList || []).filter((w) => {
      const parentLm =
        w?.parents?.localMunicipalityId ||
        w?.parents?.localMunicipality?.pcode ||
        w?.admin?.localMunicipality?.pcode ||
        null;

      if (parentLm) return parentLm === lmPcode;

      return String(w?.id || "").startsWith(lmPcode);
    });
  }, [wardsList, lmPcode]);

  const selectedWardIsValid = useMemo(() => {
    if (!lmPcode || !selectedWard?.id) return false;

    return wards.some(
      (w) =>
        (w?.id && w.id === selectedWard.id) ||
        (w?.pcode && w.pcode === selectedWard.id) ||
        (w?.id && w.id === selectedWard?.pcode) ||
        (w?.pcode && w.pcode === selectedWard?.pcode),
    );
  }, [lmPcode, selectedWard?.id, selectedWard?.pcode, wards]);

  const activeWard = selectedWardIsValid ? selectedWard : null;
  const wardPcode = activeWard?.pcode || activeWard?.id || null;
  const scopeReady = !!lmPcode && !!wardPcode;
  const trialPending = useSyncExternalStore(
    subscribeToWardStreamHold,
    getWardStreamHold,
    getWardStreamHold,
  );
  const holdWardStreams =
    trialPending && sessionActive && scopeReady && canOpenTalkToUs(authState, firebaseProjectId);
  useEffect(() => {
    if (holdWardStreams) return holdWardStreamsForFirstEnquiry();
  }, [holdWardStreams]);
  const skipWardStreams = !sessionActive || !scopeReady || holdWardStreams;

  const { data: wardErfs, isLoading: erfsLoading } =
    useGetErfsByLmPcodeWardPcodeQuery(
      { lmPcode, wardPcode },
      { skip: skipWardStreams },
    );

  const { data: wardPrems = [], isLoading: premsLoading } =
    useGetPremisesByLmPcodeWardPcodeQuery(
      { lmPcode, wardPcode },
      { skip: skipWardStreams },
    );

  const { data: cloudMeters = [], isLoading: metersLoading } =
    useGetAstsByLmPcodeWardPcodeQuery(
      { lmPcode, wardPcode },
      { skip: skipWardStreams },
    );

  const { data: cloudTrns = [], isLoading: trnsLoading } =
    useGetTrnsByLmPcodeWardPcodeQuery(
      { lmPcode, wardPcode },
      { skip: skipWardStreams },
    );

  const expectedPackKey =
    lmPcode && wardPcode ? `${lmPcode}__${wardPcode}` : null;

  const currentPackKey =
    wardErfs?.sync?.wardCacheKey ||
    wardErfs?.sync?.packKey ||
    wardErfs?.sync?.key ||
    null;

  const packKeyMatches =
    !!expectedPackKey && currentPackKey === expectedPackKey;

  // Narrow geo ids only for filtered selectors
  const selectedErfId = geoState?.selectedErf?.id || null;
  const selectedPremiseId = geoState?.selectedPremise?.id || null;
  const selectedMeterId =
    geoState?.selectedMeter?.ast?.astData?.astId ||
    geoState?.selectedMeter?.id ||
    null;

  // -------------------------------------------------
  // 1) BASE / STABLE DATA
  // -------------------------------------------------
  const available = useMemo(() => {
    return {
      wards: lmPcode ? wards : [],
    };
  }, [lmPcode, wards]);

  const all = useMemo(() => {
    const allWards = lmPcode ? wards : [];
    const allErfs =
      scopeReady && packKeyMatches ? wardErfs?.metaEntries || [] : [];
    const allPrems = scopeReady ? wardPrems || [] : [];
    const allMeters = scopeReady ? cloudMeters || [] : [];
    // A DELETED JOB IS NOT ON HIS PHONE (`DR-R001` 5.5). One unconstrained
    // ward query feeds the TRNs tab, the premise and asset lists, the TRN
    // filter and stats, and all five admin dashboards - so the exclusion
    // belongs here, once, and not in nine places.
    const allTrns = scopeReady ? withoutDeletedWork(cloudTrns) : [];

    const geoLibrary = buildGeoLibrary({
      wards: allWards,
      erfGeoEntries: packKeyMatches ? wardErfs?.geoEntries || {} : {},
    });

    return {
      wards: allWards,
      erfs: allErfs,
      prems: allPrems,
      meters: allMeters,
      trns: allTrns,
      geoLibrary,
    };
  }, [
    lmPcode,
    scopeReady,
    wards,
    wardErfs,
    wardPrems,
    cloudMeters,
    cloudTrns,
    packKeyMatches,
  ]);

  // -------------------------------------------------
  // 2) FILTERED DATA
  // Only this part should react to leaf geo selection.
  // -------------------------------------------------
  const filtered = useMemo(() => {
    return {
      wards: selectFilteredWards({ wards: all.wards }),
      erfs: selectFilteredErfs({
        erfs: all.erfs,
        selectedErfId,
      }),
      prems: selectFilteredPrems({
        prems: all.prems,
        selectedErfId,
        selectedPremiseId,
      }),
      meters: selectFilteredMeters({
        meters: all.meters,
        selectedErfId,
        selectedPremiseId,
        selectedMeterId,
      }),
      trns: selectFilteredTrns({
        trns: all.trns,
        selectedErfId,
        selectedPremiseId,
        selectedMeterId,
      }),
    };
  }, [
    all.wards,
    all.erfs,
    all.prems,
    all.meters,
    all.trns,
    selectedErfId,
    selectedPremiseId,
    selectedMeterId,
  ]);

  // -------------------------------------------------
  // 3) SYNC STATE
  // Keep separate from filtered selection churn.
  // -------------------------------------------------
  const sync = useMemo(() => {
    const wardErfsSync = packKeyMatches
      ? (wardErfs?.sync ?? {
          status: "idle",
          lmPcode,
          wardPcode,
          wardCacheKey: expectedPackKey,
          lastSyncAt: 0,
          firstSnapshotAt: 0,
          lastError: null,
          size: 0,
        })
      : {
          status: !lmPcode ? "idle" : !wardPcode ? "awaiting-ward" : "syncing",
          lmPcode,
          wardPcode,
          wardCacheKey: expectedPackKey,
          size: 0,
          lastSyncAt: 0,
          firstSnapshotAt: 0,
          lastError: null,
        };

    const wardsSync = {
      status: !lmPcode ? "idle" : wardsLoading ? "syncing" : "ready",
      lmPcode,
      firstSnapshotAt: 0,
      lastSyncAt: 0,
      lastError: null,
    };

    const scopeSync = {
      status: !lmPcode
        ? "idle"
        : !selectedWard
          ? "awaiting-ward"
          : selectedWardIsValid
            ? "ready"
            : "invalid-ward",
      lmPcode,
      wardPcode: selectedWard?.pcode || selectedWard?.id || null,
    };

    const metersSync = {
      status: !lmPcode
        ? "idle"
        : !wardPcode
          ? "awaiting-ward"
          : metersLoading
            ? "syncing"
            : "ready",
      lmPcode,
      wardPcode,
      size: all.meters.length,
      lastError: null,
      firstSnapshotAt: 0,
      lastSyncAt: 0,
    };

    const trnsSync = {
      status: !lmPcode
        ? "idle"
        : !wardPcode
          ? "awaiting-ward"
          : trnsLoading
            ? "syncing"
            : "ready",
      lmPcode,
      wardPcode,
      size: all.trns.length,
      lastError: null,
      firstSnapshotAt: 0,
      lastSyncAt: 0,
    };

    return {
      scope: scopeSync,
      wards: wardsSync,
      erfs: wardErfsSync,
      meters: metersSync,
      trns: trnsSync,
    };
  }, [
    packKeyMatches,
    wardErfs,
    lmPcode,
    wardPcode,
    expectedPackKey,
    wardsLoading,
    metersLoading,
    trnsLoading,
    selectedWard,
    selectedWardIsValid,
    all.meters.length,
    all.trns.length,
  ]);

  const loading =
    (!!lmPcode && wardsLoading) ||
    holdWardStreams ||
    (scopeReady && erfsLoading) ||
    (scopeReady && premsLoading) ||
    (scopeReady && metersLoading) ||
    (scopeReady && trnsLoading);

  // -------------------------------------------------
  // 4) FINAL PUBLIC VALUE
  // Preserve current contract exactly.
  // -------------------------------------------------
  const value = useMemo(() => {
    return {
      available,
      all,
      filtered,
      sync,
      loading,
    };
  }, [available, all, filtered, sync, loading]);

  return (
    <WarehouseContext.Provider value={value}>
      {children}
    </WarehouseContext.Provider>
  );
};

export const useWarehouse = () => {
  const ctx = useContext(WarehouseContext);
  if (!ctx) {
    throw new Error("useWarehouse must be used within WarehouseProvider");
  }
  return ctx;
};
