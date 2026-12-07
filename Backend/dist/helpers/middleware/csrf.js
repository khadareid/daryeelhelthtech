"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CSRF_HEADER = exports.CSRF_COOKIE = void 0;
exports.readCookie = readCookie;
exports.createSignedCsrfToken = createSignedCsrfToken;
exports.isValidCsrfToken = isValidCsrfToken;
exports.issueCsrfToken = issueCsrfToken;
exports.currentOrNewCsrf = currentOrNewCsrf;
exports.csrfProtection = csrfProtection;
const crypto_1 = require("crypto");
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
exports.CSRF_COOKIE = "csrf-token";
exports.CSRF_HEADER = "x-csrf-token";
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
function csrfSecret() {
    const secret = process.env.CSRF_SECRET ||
        process.env.SESSION_SECRET ||
        process.env.JWT_SECRET_TOKEN ||
        process.env.JWT_ACCESS_SECRET;
    if (!secret) {
        throw new Error("CSRF_SECRET is not configured");
    }
    return secret;
}
function readCookie(req, name) {
    const raw = req.headers.cookie;
    if (!raw)
        return "";
    for (const part of raw.split(";")) {
        const [key, ...rest] = part.trim().split("=");
        if (key === name) {
            try {
                return decodeURIComponent(rest.join("="));
            }
            catch (_a) {
                return "";
            }
        }
    }
    return "";
}
function cookieSecure(req) {
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
        .split(",")[0]
        .trim()
        .toLowerCase();
    return req.secure || forwardedProto === "https";
}
function sign(payload) {
    return (0, crypto_1.createHmac)("sha256", csrfSecret())
        .update(payload)
        .digest("hex");
}
function safeEqual(left, right) {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    if (a.length !== b.length) {
        return false;
    }
    return (0, crypto_1.timingSafeEqual)(a, b);
}
/**
 * Token format:
 * issuedAt.nonce.signature
 */
function createSignedCsrfToken() {
    const issuedAt = Date.now().toString(36);
    const nonce = (0, crypto_1.randomBytes)(16).toString("hex");
    const payload = `${issuedAt}.${nonce}`;
    const signature = sign(payload);
    return `${payload}.${signature}`;
}
function isValidCsrfToken(token) {
    if (!token)
        return false;
    const parts = token.split(".");
    if (parts.length !== 3) {
        return false;
    }
    const [issuedAt, nonce, signature] = parts;
    if (!issuedAt || !nonce || !signature) {
        return false;
    }
    const payload = `${issuedAt}.${nonce}`;
    const expectedSignature = sign(payload);
    if (!safeEqual(expectedSignature, signature)) {
        return false;
    }
    const timestamp = parseInt(issuedAt, 36);
    if (!Number.isFinite(timestamp)) {
        return false;
    }
    const age = Date.now() - timestamp;
    if (age < 0 || age > TOKEN_TTL_MS) {
        return false;
    }
    return true;
}
function issueCsrfToken(req, res) {
    const token = createSignedCsrfToken();
    const secure = cookieSecure(req);
    res.cookie(exports.CSRF_COOKIE, token, {
        httpOnly: false,
        secure,
        sameSite: secure ? "none" : "lax",
        path: "/",
        maxAge: TOKEN_TTL_MS,
    });
    res.locals.csrfToken = token;
    return token;
}
function currentOrNewCsrf(req, res) {
    const cookieToken = readCookie(req, exports.CSRF_COOKIE);
    if (cookieToken && isValidCsrfToken(cookieToken)) {
        res.locals.csrfToken = cookieToken;
        return cookieToken;
    }
    const localToken = res.locals.csrfToken;
    if (localToken && isValidCsrfToken(localToken)) {
        return localToken;
    }
    return issueCsrfToken(req, res);
}
function csrfProtection(req, res, next) {
    var _a;
    /**
     * GET / HEAD / OPTIONS
     * -------------------
     * Issue or reuse a CSRF token.
     */
    if (SAFE_METHODS.has(req.method)) {
        const cookieToken = readCookie(req, exports.CSRF_COOKIE);
        if (cookieToken && isValidCsrfToken(cookieToken)) {
            res.locals.csrfToken = cookieToken;
        }
        else {
            issueCsrfToken(req, res);
        }
        next();
        return;
    }
    /**
     * POST / PUT / PATCH / DELETE
     */
    const cookieToken = readCookie(req, exports.CSRF_COOKIE);
    const headerToken = ((_a = req.get(exports.CSRF_HEADER)) === null || _a === void 0 ? void 0 : _a.trim()) || "";
    /**
     * Browser:
     * cookie + x-csrf-token must match.
     */
    if (cookieToken &&
        headerToken &&
        safeEqual(cookieToken, headerToken)) {
        next();
        return;
    }
    /**
     * Mobile / Expo / cross-site:
     * allow signed token in header even when cookie is unavailable.
     */
    if (headerToken && isValidCsrfToken(headerToken)) {
        next();
        return;
    }
    res.status(403).json({
        isSuccess: false,
        message: "CSRF token is missing or invalid",
    });
}
