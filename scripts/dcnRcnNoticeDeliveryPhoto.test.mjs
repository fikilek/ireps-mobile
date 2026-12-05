import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dcnSrc = readFileSync(join(here, "../app/(tabs)/asts/disconnection.jsx"), "utf8");
const rcnSrc = readFileSync(join(here, "../app/(tabs)/asts/reconnection.jsx"), "utf8");

test("DCN includes disconnectionNoticeDeliveryPhoto in EXECUTION_MEDIA_TAGS, Yup validation, and UI", () => {
  assert.match(dcnSrc, /EXECUTION_MEDIA_TAGS\s*=\s*\[[\s\S]*?"disconnectionNoticeDeliveryPhoto"/);
  assert.match(dcnSrc, /if \(!hasMediaTag\(media, "disconnectionNoticeDeliveryPhoto"\)\)/);
  assert.match(dcnSrc, /Disconnection Notice Delivery Photo/);
  assert.match(dcnSrc, /tag="disconnectionNoticeDeliveryPhoto"/);
});

test("RCN includes reconnectionNoticeDeliveryPhoto in EXECUTION_MEDIA_TAGS, Yup validation, and UI", () => {
  assert.match(rcnSrc, /EXECUTION_MEDIA_TAGS\s*=\s*\[[\s\S]*?"reconnectionNoticeDeliveryPhoto"/);
  assert.match(rcnSrc, /if \(!hasMediaTag\(media, "reconnectionNoticeDeliveryPhoto"\)\)/);
  assert.match(rcnSrc, /Reconnection Notice Delivery Photo/);
  assert.match(rcnSrc, /tag="reconnectionNoticeDeliveryPhoto"/);
});

test("DCN and RCN No Access validation returns before requiring notice delivery photos", () => {
  const dcnNaIdx = dcnSrc.indexOf('if (!hasMediaTag(media, "noAccessPhoto"))');
  const dcnNoticeIdx = dcnSrc.indexOf('if (!hasMediaTag(media, "disconnectionNoticeDeliveryPhoto"))');
  assert.ok(dcnNaIdx > 0 && dcnNoticeIdx > dcnNaIdx);

  const rcnNaIdx = rcnSrc.indexOf('if (!hasMediaTag(media, "noAccessPhoto"))');
  const rcnNoticeIdx = rcnSrc.indexOf('if (!hasMediaTag(media, "reconnectionNoticeDeliveryPhoto"))');
  assert.ok(rcnNaIdx > 0 && rcnNoticeIdx > rcnNaIdx);
});

test("RCN includes Meter Anomaly selection, Other Anomalies, and conditional anomalyPhoto", () => {
  assert.match(rcnSrc, /EXECUTION_MEDIA_TAGS\s*=\s*\[[\s\S]*?"anomalyPhoto"/);
  assert.match(rcnSrc, /anomalyPhotoRequired\(anomalyText, anomalyDetailText\)/);
  assert.match(rcnSrc, /tag="anomalyPhoto"/);
  assert.match(rcnSrc, /RCN_OTHER_ANOMALIES/);
});
