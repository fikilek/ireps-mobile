import { firebaseProjectId } from "@/src/firebase";
import { useAuth } from "@/src/hooks/useAuth";
import { onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { canOpenTalkToUs } from "./enquiries.mjs";

export function useTalkToUsAccess() {
  const authState = useAuth();
  return {
    ready: authState.ready || authState.isError,
    scope: canOpenTalkToUs(authState, firebaseProjectId)
      ? `${firebaseProjectId}:${authState.user.uid}`
      : null,
  };
}

export function useEnquirySnapshot(reference) {
  const [result, setResult] = useState({ snapshot: null, error: false });

  useEffect(() => {
    let authorised = false;
    // Wait for server authorisation before displaying any locally cached enquiry.
    return onSnapshot(
      reference,
      { includeMetadataChanges: true },
      (snapshot) => {
        authorised ||= !snapshot.metadata.fromCache;
        if (authorised) setResult({ snapshot, error: false });
      },
      () => setResult({ snapshot: null, error: true }),
    );
  }, [reference]);

  return result;
}
