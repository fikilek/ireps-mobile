const messagePattern = /^iREPS DEV device verification\.\r?\n(\+27[1-9]\d{8}) ([0-9a-f]{32})\r?\n[A-Za-z0-9+/]{11}$/u;

export function readDeviceVerificationSms(message) {
  if (typeof message !== "string") return null;
  const parsed = message.trim().match(messagePattern);
  return parsed ? { mobileNumber: parsed[1], proof: parsed[2] } : null;
}
