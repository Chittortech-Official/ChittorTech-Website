import crypto from "crypto";
import { adminDb } from "@/lib/firebase-admin";

export const ADMIN_SESSION_COOKIE = "ct_admin_session";
export const ADMIN_CSRF_COOKIE = "ct_admin_csrf";
export const ADMIN_SESSION_TTL_SEC = 8 * 60 * 60; // 8 hours

// In-memory revocation cache supplemented by Firestore for serverless persistence
const localRevokedSids = new Set();

function getSessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET || "";
  if (!secret || secret.length < 32) {
    throw new Error("Server ADMIN_SESSION_SECRET is not configured.");
  }
  return secret;
}

export function timingSafeEqualStr(a = "", b = "") {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signAdminSession() {
  const secret = getSessionSecret();
  const now = Date.now();
  const sid = crypto.randomBytes(16).toString("hex");
  const csrf = crypto.randomBytes(24).toString("hex");
  const payload = {
    sub: "admin",
    sid,
    csrf,
    iat: now,
    exp: now + ADMIN_SESSION_TTL_SEC * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return {
    cookieValue: `${encoded}.${sig}`,
    csrfToken: csrf,
    sid,
    exp: payload.exp,
  };
}

export async function verifyAdminSessionCookie(cookieValue) {
  if (!cookieValue || typeof cookieValue !== "string" || !cookieValue.includes(".")) {
    return { ok: false };
  }
  let secret;
  try {
    secret = getSessionSecret();
  } catch {
    return { ok: false };
  }

  const [encoded, sig] = cookieValue.split(".");
  if (!encoded || !sig) return { ok: false };

  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return { ok: false };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false };
  }

  if (!payload || payload.sub !== "admin" || !payload.sid || !payload.csrf || !payload.exp) {
    return { ok: false };
  }
  if (Date.now() > payload.exp) {
    return { ok: false };
  }
  if (localRevokedSids.has(payload.sid)) {
    return { ok: false };
  }

  if (adminDb) {
    try {
      const snap = await adminDb.collection("admin_revoked_sessions").doc(payload.sid).get();
      if (snap.exists) {
        localRevokedSids.add(payload.sid);
        return { ok: false };
      }
    } catch {
      // Non-fatal if Firestore revocation check transiently unavailable
    }
  }

  return { ok: true, session: payload };
}

export async function revokeAdminSession(sid) {
  if (!sid) return;
  localRevokedSids.add(sid);
  if (adminDb) {
    try {
      await adminDb.collection("admin_revoked_sessions").doc(sid).set({
        revokedAt: new Date().toISOString(),
        expiresAt: Date.now() + ADMIN_SESSION_TTL_SEC * 1000,
      });
    } catch {
      // Best-effort Firestore persistence
    }
  }
}

export function buildSessionCookieOptions(maxAgeSec = ADMIN_SESSION_TTL_SEC) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSec,
  };
}

export function buildCsrfCookieOptions(maxAgeSec = ADMIN_SESSION_TTL_SEC) {
  return {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSec,
  };
}

