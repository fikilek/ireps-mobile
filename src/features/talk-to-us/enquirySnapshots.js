import { firebaseProjectId } from "@/src/firebase";
import { useAuth } from "@/src/hooks/useAuth";
import { onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { canOpenTalkToUs } from "./enquiries.mjs";
import { startEnquiryFirstTrial } from "./enquiryFirstTrial";

export function useTalkToUsAccess() {
  const authState = useAuth();
  return {
    ready: authState.ready || authState.isError,
    scope: canOpenTalkToUs(authState, firebaseProjectId)
      ? `${firebaseProjectId}:${authState.user.uid}`
      : null,
  };
}

export function useEnquirySnapshot(reference, timing) {
  const [result, setResult] = useState({ snapshot: null, error: false });

  useEffect(() => {
    let authorised = false;
    const releaseWardStreams = timing ? startEnquiryFirstTrial() : undefined;
    timing?.mark("listener attached");
    // Wait for server authorisation before displaying any locally cached enquiry.
    const unsubscribe = onSnapshot(
      reference,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!authorised && timing) {
          const event = snapshot.metadata.fromCache ? "first cached snapshot" : "first server snapshot";
          timing.mark(event, { records: snapshot.size });
        }
        authorised ||= !snapshot.metadata.fromCache;
        if (authorised) {
          setResult({ snapshot, error: false });
          releaseWardStreams?.("first server snapshot");
        }
      },
      (error) => {
        timing?.listenerError(error);
        setResult({ snapshot: null, error: true });
        releaseWardStreams?.("enquiry listener error");
      },
    );
    return () => {
      unsubscribe();
      releaseWardStreams?.("enquiry screen closed");
    };
  }, [reference, timing]);

  return result;
}
