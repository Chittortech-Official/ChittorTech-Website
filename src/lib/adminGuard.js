import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionCookie,
  timingSafeEqualStr,
} from "@/lib/adminSession";

const STATE_CHANGING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

/**
 * Shared server-side authorization guard for all /api/admin/* endpoints.
 * Validates the HMAC-signed HttpOnly session cookie and enforces CSRF checks
 * on state-changing requests. Never accepts NEXT_PUBLIC_ADMIN_ACCESS_KEY.
 */
export async function verifyAdminRequest(req) {
  const sessionCookie = req.cookies?.get?.(ADMIN_SESSION_COOKIE)?.value || "";
  if (!sessionCookie) {
    return { ok: false, status: 401, error: "Administrator session required." };
  }

  const verified = await verifyAdminSessionCookie(sessionCookie);
  if (!verified.ok) {
    return { ok: false, status: 401, error: "Invalid or expired administrator session." };
  }

  const method = (req.method || "GET").toUpperCase();
  if (STATE_CHANGING_METHODS.has(method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return { ok: false, status: 403, error: "Cross-origin request rejected." };
        }
      } catch {
        return { ok: false, status: 403, error: "Invalid request origin." };
      }
    }

    const csrfHeader = req.headers.get("x-csrf-token") || "";
    if (!timingSafeEqualStr(csrfHeader, verified.session.csrf)) {
      return { ok: false, status: 403, error: "Invalid or missing CSRF token." };
    }
  }

  return { ok: true, session: verified.session };
}
