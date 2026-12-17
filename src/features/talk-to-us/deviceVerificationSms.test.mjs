import assert from "node:assert/strict";
import { test } from "node:test";
import { readDeviceVerificationSms } from "./deviceVerificationSms.mjs";

const proof = "152cbdce5d9e8d0125b43002a9e2c340";
const mobileNumber = "+27820000001";
const appHash = "abcDEF+0123";
const message = ["iREPS DEV device verification.", mobileNumber + " " + proof, appHash].join("\n");

test("recognizes the exact iREPS handset verification SMS", () => {
  assert.deepEqual(readDeviceVerificationSms(message), { mobileNumber, proof });
  assert.deepEqual(readDeviceVerificationSms(message.replaceAll("\n", "\r\n")), { mobileNumber, proof });
});

test("ignores other messages and malformed verification payloads", () => {
  for (const text of [null, "Your SMS code is 1234", message.replace(mobileNumber, "+10000000000"),
    message.replace(proof, "1234"), message.replace(appHash, "Z"), message + "\nExtra"]) {
    assert.equal(readDeviceVerificationSms(text), null);
  }
});
