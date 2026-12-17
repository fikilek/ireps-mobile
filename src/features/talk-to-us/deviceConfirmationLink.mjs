export function readDeviceConfirmationFragment(fragment) {
  if (typeof fragment !== "string") return null;
  const match = /^(27[1-9]\d{8})\.([0-9a-f]{32})$/u.exec(fragment);
  return match ? { mobileNumber: "+" + match[1], proof: match[2] } : null;
}