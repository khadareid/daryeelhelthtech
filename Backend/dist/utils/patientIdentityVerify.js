"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashIdentityCode = hashIdentityCode;
exports.generateIdentityCode = generateIdentityCode;
exports.codesMatch = codesMatch;
exports.identityExpiryMinutes = identityExpiryMinutes;
exports.auditToken = auditToken;
const crypto_1 = require("crypto");
function secret() {
    return (process.env.PATIENT_IDENTITY_VERIFY_SECRET ||
        process.env.IDENTITY_VERIFY_SECRET ||
        process.env.JWT_SECRET ||
        process.env.JWT_SECRET_TOKEN ||
        "daryeel-patient-identity-verify");
}
function hashIdentityCode(code) {
    return (0, crypto_1.createHmac)("sha256", secret())
        .update(String(code || "").trim())
        .digest("hex");
}
function generateIdentityCode() {
    return String((0, crypto_1.randomInt)(0, 10000)).padStart(4, "0");
}
function codesMatch(expectedHash, providedCode) {
    const provided = hashIdentityCode(providedCode);
    if (expectedHash.length !== provided.length)
        return false;
    let mismatch = 0;
    for (let i = 0; i < expectedHash.length; i += 1) {
        mismatch |= expectedHash.charCodeAt(i) ^ provided.charCodeAt(i);
    }
    return mismatch === 0;
}
function identityExpiryMinutes() {
    const n = Number(process.env.PATIENT_IDENTITY_CODE_TTL_MINUTES || 5);
    return Number.isFinite(n) && n > 0 ? n : 5;
}
/** Non-reversible audit token — never expose code hashes to clients */
function auditToken(verificationId) {
    return (0, crypto_1.createHash)("sha256")
        .update(`${verificationId}:${secret()}`)
        .digest("hex")
        .slice(0, 16);
}
