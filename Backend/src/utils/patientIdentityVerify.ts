import { createHash, createHmac, randomInt } from "crypto";

function secret() {
  return (
    process.env.PATIENT_IDENTITY_VERIFY_SECRET ||
    process.env.IDENTITY_VERIFY_SECRET ||
    process.env.JWT_SECRET ||
    process.env.JWT_SECRET_TOKEN ||
    "daryeel-patient-identity-verify"
  );
}

export function hashIdentityCode(code: string) {
  return createHmac("sha256", secret())
    .update(String(code || "").trim())
    .digest("hex");
}

export function generateIdentityCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function codesMatch(expectedHash: string, providedCode: string) {
  const provided = hashIdentityCode(providedCode);
  if (expectedHash.length !== provided.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expectedHash.length; i += 1) {
    mismatch |= expectedHash.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return mismatch === 0;
}

export function identityExpiryMinutes() {
  const n = Number(process.env.PATIENT_IDENTITY_CODE_TTL_MINUTES || 10);
  return Number.isFinite(n) && n > 0 ? n : 10;
}

/** Non-reversible audit token — never expose code hashes to clients */
export function auditToken(verificationId: string) {
  return createHash("sha256")
    .update(`${verificationId}:${secret()}`)
    .digest("hex")
    .slice(0, 16);
}
