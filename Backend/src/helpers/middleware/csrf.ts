import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const CSRF_COOKIE = "csrf-token";
export const CSRF_HEADER = "x-csrf-token";

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function csrfSecret(): string {
  const secret =
    process.env.CSRF_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.JWT_SECRET_TOKEN ||
    process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    throw new Error("CSRF_SECRET is not configured");
  }

  return secret;
}

export function readCookie(req: Request, name: string): string {
  const raw = req.headers.cookie;

  if (!raw) return "";

  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");

    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return "";
      }
    }
  }

  return "";
}

function cookieSecure(req: Request): boolean {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();

  return req.secure || forwardedProto === "https";
}

function sign(payload: string): string {
  return createHmac("sha256", csrfSecret())
    .update(payload)
    .digest("hex");
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);

  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}

/**
 * Token format:
 * issuedAt.nonce.signature
 */
export function createSignedCsrfToken(): string {
  const issuedAt = Date.now().toString(36);
  const nonce = randomBytes(16).toString("hex");

  const payload = `${issuedAt}.${nonce}`;
  const signature = sign(payload);

  return `${payload}.${signature}`;
}

export function isValidCsrfToken(token: string): boolean {
  if (!token) return false;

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

export function issueCsrfToken(
  req: Request,
  res: Response
): string {
  const token = createSignedCsrfToken();
  const secure = cookieSecure(req);

  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure,
    sameSite: secure ? "none" : "lax",
    path: "/",
    maxAge: TOKEN_TTL_MS,
  });

  res.locals.csrfToken = token;

  return token;
}

export function currentOrNewCsrf(
  req: Request,
  res: Response
): string {
  const cookieToken = readCookie(req, CSRF_COOKIE);

  if (cookieToken && isValidCsrfToken(cookieToken)) {
    res.locals.csrfToken = cookieToken;
    return cookieToken;
  }

  const localToken = res.locals.csrfToken as string | undefined;

  if (localToken && isValidCsrfToken(localToken)) {
    return localToken;
  }

  return issueCsrfToken(req, res);
}

export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  /**
   * GET / HEAD / OPTIONS
   * -------------------
   * Issue or reuse a CSRF token.
   */
  if (SAFE_METHODS.has(req.method)) {
    const cookieToken = readCookie(req, CSRF_COOKIE);

    if (cookieToken && isValidCsrfToken(cookieToken)) {
      res.locals.csrfToken = cookieToken;
    } else {
      issueCsrfToken(req, res);
    }

    next();
    return;
  }

  /**
   * POST / PUT / PATCH / DELETE
   */
  const cookieToken = readCookie(req, CSRF_COOKIE);
  const headerToken = req.get(CSRF_HEADER)?.trim() || "";

  /**
   * Browser:
   * cookie + x-csrf-token must match.
   */
  if (
    cookieToken &&
    headerToken &&
    safeEqual(cookieToken, headerToken)
  ) {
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