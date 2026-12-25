import crypto from "crypto";
import { NextResponse } from "next/server";
import { verifyCredential, checkPersistentRateLimit } from "@/lib/credentialService";
import { VERIFY_RESULT } from "@/lib/credentialConfig";

const NO_INDEX_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function POST(req) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16);

    const rate = await checkPersistentRateLimit(`verify_${ipHash}`, 25, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          code: VERIFY_RESULT.RATE_LIMITED,
          message: "Too many verification attempts. Please wait a minute and try again.",
        },
        { status: 429, headers: NO_INDEX_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { code: VERIFY_RESULT.INVALID_REQUEST, message: "Invalid JSON request." },
        { status: 400, headers: NO_INDEX_HEADERS }
      );
    }

    const { docRefNumber = "", token = "", fullName = "", issueDate = "" } = body;
    const method = token ? "qr" : "manual";

    const result = await verifyCredential({
      docRefNumber,
      rawToken: token,
      fullName,
      issueDate,
      method,
      ipHash,
    });

    const statusMap = {
      [VERIFY_RESULT.VERIFIED]: 200,
      [VERIFY_RESULT.REVOKED]: 200,
      [VERIFY_RESULT.EXPIRED]: 200,
      [VERIFY_RESULT.SUPERSEDED]: 200,
      [VERIFY_RESULT.RECORD_NOT_FOUND]: 404,
      [VERIFY_RESULT.INVALID_REQUEST]: 400,
      [VERIFY_RESULT.RATE_LIMITED]: 429,
      [VERIFY_RESULT.SERVICE_UNAVAILABLE]: 503,
    };

    return NextResponse.json(result, {
      status: statusMap[result.code] || 500,
      headers: NO_INDEX_HEADERS,
    });
  } catch (err) {
    console.error("/api/verify error:", err.message);
    return NextResponse.json(
      {
        code: VERIFY_RESULT.SERVICE_UNAVAILABLE,
        message: "Verification service is temporarily unavailable. Please retry shortly.",
      },
      { status: 503, headers: NO_INDEX_HEADERS }
    );
  }
}

