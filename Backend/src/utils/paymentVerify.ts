import { createHmac } from "crypto";

function secret() {
  return (
    process.env.PAYMENT_VERIFY_SECRET ||
    process.env.JWT_SECRET ||
    process.env.JWT_SECRET_TOKEN ||
    "daryeel-pay-verify"
  );
}

/** Deterministic 6-digit code bound to a booking/payment id. */
export function paymentVerificationCode(bindingId: string) {
  const digest = createHmac("sha256", secret())
    .update(`pay:${bindingId}`)
    .digest("hex");
  const n = parseInt(digest.slice(0, 8), 16) % 1_000_000;
  return String(n).padStart(6, "0");
}

export function paymentReferenceFor(bindingId: string) {
  const digest = createHmac("sha256", secret())
    .update(`ref:${bindingId}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `PAY-${digest}`;
}

export function codesMatch(expected: string, provided: string) {
  const a = String(expected || "").replace(/\s/g, "");
  const b = String(provided || "").replace(/\s/g, "");
  if (a.length !== b.length || a.length === 0) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
