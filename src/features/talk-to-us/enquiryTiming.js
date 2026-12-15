import { firebaseEnvironment } from "@/src/firebase";
import { AppState } from "react-native";

const startupTime = performance.now();
const sampleIntervalMs = 1_000;
const reportIntervalMs = 15_000;
const samplingLimitMs = 180_000;
const firestoreCodes = new Set([
  "cancelled", "unknown", "invalid-argument", "deadline-exceeded", "not-found",
  "already-exists", "permission-denied", "resource-exhausted", "failed-precondition",
  "aborted", "out-of-range", "unimplemented", "internal", "unavailable", "data-loss",
  "unauthenticated",
]);
let enquiryLoad = 0;

export function writeTiming(source, event, fields = {}) {
  const startupMs = Math.round(performance.now() - startupTime);
  console.info(`[Talk To Us timing] +${startupMs}ms ${source} ${event} ${JSON.stringify(fields)}`);
}

export function traceWardSnapshot(source, receiveSnapshot) {
  if (firebaseEnvironment !== "dev") return receiveSnapshot;

  const attachedAt = performance.now();
  const observed = new Set();
  writeTiming(source, "listener attached");

  return (snapshot) => {
    const kind = snapshot.metadata.fromCache ? "cache" : "server";
    if (observed.has(kind)) return receiveSnapshot(snapshot);

    observed.add(kind);
    const receivedAt = performance.now();
    try {
      return receiveSnapshot(snapshot);
    } finally {
      writeTiming(source, `first observed ${kind} snapshot`, {
        arrivalMs: Math.round(receivedAt - startupTime),
        listenerMs: Math.round(receivedAt - attachedAt),
        records: snapshot.size,
        processingMs: Math.round(performance.now() - receivedAt),
      });
    }
  };
}

export function createEnquiryTiming() {
  if (firebaseEnvironment !== "dev") return null;

  const source = `enquiries #${++enquiryLoad}`;
  const openedAt = performance.now();
  const observed = new Set();
  let maxJsLagMs = 0;
  let lastTick;
  let active = false;
  let timer;
  let appStateSubscription;

  function report(event, fields) {
    writeTiming(source, event, {
      openMs: Math.round(performance.now() - openedAt),
      ...fields,
    });
  }

  function mark(event, fields) {
    if (observed.has(event)) return;
    observed.add(event);
    report(event, fields);
  }

  function stopSampling() {
    if (timer != null) clearInterval(timer);
    timer = undefined;
    lastTick = undefined;
    appStateSubscription?.remove();
    appStateSubscription = undefined;
  }

  function startSampling() {
    lastTick = performance.now();
    let nextReport = lastTick + reportIntervalMs;
    active = AppState.currentState === "active";
    appStateSubscription = AppState.addEventListener("change", (state) => {
      active = state === "active";
      lastTick = performance.now();
    });
    timer = setInterval(() => {
      const now = performance.now();
      if (active) maxJsLagMs = Math.max(maxJsLagMs, now - lastTick - sampleIntervalMs);
      lastTick = now;
      if (now - openedAt >= samplingLimitMs) {
        report("sampling ended", { maxJsLagMs: Math.round(maxJsLagMs), active });
        stopSampling();
      } else if (now >= nextReport) {
        report("still waiting", { maxJsLagMs: Math.round(maxJsLagMs), active });
        nextReport = now + reportIntervalMs;
      }
    }, sampleIntervalMs);
    return stopSampling;
  }

  function finish(event, fields) {
    if (active && lastTick != null) {
      maxJsLagMs = Math.max(maxJsLagMs, performance.now() - lastTick - sampleIntervalMs);
    }
    mark(event, { ...fields, maxJsLagMs: Math.round(maxJsLagMs) });
    stopSampling();
  }

  return {
    mark,
    startSampling,
    finish,
    listenerError(error) {
      const code = firestoreCodes.has(error?.code) ? error.code : "unknown";
      finish("listener error", { code });
    },
  };
}
