import assert from "node:assert/strict";
import test from "node:test";
import { readDeviceConfirmationFragment } from "./deviceConfirmationLink.mjs";

const proof = "1234567890abcdef".repeat(2);

test("a DEV App Link fragment supplies one number and one proof", () => {
  assert.deepEqual(readDeviceConfirmationFragment(`27820000001.${proof}`), {
    mobileNumber: "+27820000001", proof,
  });
});

test("missing, malformed and repeated fragments cannot confirm a device", () => {
  for (const fragment of [undefined, "", "bad", `12025550100.${proof}`, `27820000001.${proof}?`, [proof]]) {
    assert.equal(readDeviceConfirmationFragment(fragment), null);
  }
});
