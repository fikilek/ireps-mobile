import { auth, db, firebaseProjectId } from "@/src/firebase";
import { useAuth } from "@/src/hooks/useAuth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  isEligibleForTalkToUs,
  readConfirmedTalkToUsAccess,
  TALK_TO_US_ACCESS_COLLECTION,
  TALK_TO_US_ACCESS_DENIED,
} from "./enquiries.mjs";

const TalkToUsAccessContext = createContext({ ready: false, scope: null, pushEnabled: false });

export function TalkToUsAccessProvider({ children }) {
  const authState = useAuth();
  const authReady = authState.ready || authState.isError;
  const eligible = isEligibleForTalkToUs(authState, firebaseProjectId);
  const accountUid = authState.user?.uid;
  const uid = eligible && auth.currentUser?.uid === accountUid ? accountUid : null;
  const subscription = useMemo(() => uid ? { uid } : null, [uid]);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!subscription) return;
    let active = true;
    const receive = (access) => {
      if (active) setResult({ subscription, access });
    };
    const release = onSnapshot(
      doc(db, TALK_TO_US_ACCESS_COLLECTION, subscription.uid),
      { includeMetadataChanges: true },
      (snapshot) => receive(readConfirmedTalkToUsAccess(snapshot)),
      () => receive(TALK_TO_US_ACCESS_DENIED),
    );
    return () => {
      active = false;
      release();
    };
  }, [subscription]);

  // Ignore grants from an expired listener, even after switching back to the same account.
  const access = subscription && result?.subscription === subscription ? result.access : null;
  const ready = authReady && (!eligible || access !== null);
  const scope = access?.accessEnabled ? `${firebaseProjectId}:${uid}` : null;
  const pushEnabled = access?.pushEnabled === true;
  const value = useMemo(() => ({ ready, scope, pushEnabled }), [ready, scope, pushEnabled]);
  return <TalkToUsAccessContext.Provider value={value}>{children}</TalkToUsAccessContext.Provider>;
}

export function useTalkToUsAccess() {
  return useContext(TalkToUsAccessContext);
}
