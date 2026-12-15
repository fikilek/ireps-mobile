import { firebaseEnvironment } from "@/src/firebase";
import { writeTiming } from "./enquiryTiming";

const screenEntryTimeoutMs = 60_000;
const firstSnapshotTimeoutMs = 90_000;
const subscribers = new Set();
let phase = firebaseEnvironment === "dev" ? "idle" : "released";
let deadline;

export function subscribeToWardStreamHold(notify) {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

export function getWardStreamHold() {
  return phase !== "released";
}

function releaseWardStreams(reason) {
  if (!getWardStreamHold()) return;
  phase = "released";
  clearTimeout(deadline);
  writeTiming("enquiry-first test", "ward listeners released", { reason });
  subscribers.forEach((notify) => notify());
}

export function holdWardStreamsForFirstEnquiry() {
  if (phase !== "idle") return;
  phase = "waiting for screen";
  writeTiming("enquiry-first test", "holding ward listeners", { screenEntryTimeoutMs });
  deadline = setTimeout(() => releaseWardStreams("screen entry timeout"), screenEntryTimeoutMs);

  return () => {
    if (phase === "waiting for screen") {
      clearTimeout(deadline);
      phase = "idle";
    }
  };
}

export function startEnquiryFirstTrial() {
  if (!getWardStreamHold() || phase === "listening") return;
  clearTimeout(deadline);
  phase = "listening";
  writeTiming("enquiry-first test", "enquiry listener starting before ward listeners", {
    firstSnapshotTimeoutMs,
  });
  deadline = setTimeout(() => releaseWardStreams("first snapshot timeout"), firstSnapshotTimeoutMs);
  return releaseWardStreams;
}

export function endEnquiryFirstTrialOnBlur() {
  if (phase === "listening") releaseWardStreams("enquiry screen lost focus");
}
