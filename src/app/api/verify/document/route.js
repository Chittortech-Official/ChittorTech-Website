import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  assertAdminDbReady,
  verifyPrintToken,
  isAuthorizedForPublicPrint,
  checkPersistentRateLimit,
} from "@/lib/credentialService";
import {
  CREDENTIAL_COLLECTIONS,
  DOCUMENT_STATUS,
  computeCredentialStatus,
} from "@/lib/credentialConfig";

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

    const rate = await checkPersistentRateLimit(`verify_doc_${ipHash}`, 20, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many document retrieval requests. Please wait a moment and retry." },
        { status: 429, headers: NO_INDEX_HEADERS }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = verifyPrintToken(body?.printToken);
    if (!parsed) {
      return NextResponse.json(
        { error: "Verification session expired or unauthorized. Please verify the document again." },
        { status: 401, headers: NO_INDEX_HEADERS }
      );
    }

    const db = assertAdminDbReady();
    const docSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(parsed.docId).get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { error: "Document could not be found." },
        { status: 404, headers: NO_INDEX_HEADERS }
      );
    }

    const doc = docSnap.data();
    if (
      doc.status !== DOCUMENT_STATUS.ACTIVE ||
      computeCredentialStatus(doc) !== "Valid" ||
      !isAuthorizedForPublicPrint(doc)
    ) {
      return NextResponse.json(
        { error: "This document is not authorized for public retrieval." },
        { status: 403, headers: NO_INDEX_HEADERS }
      );
    }

    // Strictly retrieve the original archived PDF — never silently regenerate legacy certificates
    const fileSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENT_FILES).doc(doc.docId).get();
    if (!fileSnap.exists || !fileSnap.data()?.pdfBase64) {
      return NextResponse.json(
        {
          code: "ORIGINAL_UNAVAILABLE",
          error:
            "The original archived PDF for this legacy document is not available on the server. Its verification status remains valid; please contact ChittorTech Administration for an authorized reissue.",
        },
        { status: 404, headers: NO_INDEX_HEADERS }
      );
    }

    const pdfBuffer = Buffer.from(fileSnap.data().pdfBase64, "base64");
    const actualSha = crypto.createHash("sha256").update(pdfBuffer).digest("hex");
    if (doc.pdfChecksum && actualSha !== doc.pdfChecksum) {
      return NextResponse.json(
        { error: "Document integrity verification failed. Retrieval aborted." },
        { status: 500, headers: NO_INDEX_HEADERS }
      );
    }

    const safeRef = String(doc.docRefNumber || "document").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const safeFilename = `ChittorTech_${safeRef}.pdf`;
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        ...NO_INDEX_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(pdfBuffer.length),
      },
    });
  } catch (err) {
    console.error("/api/verify/document error:", err.message);
    return NextResponse.json(
      { error: "Unable to retrieve document right now. Please try again." },
      { status: 500, headers: NO_INDEX_HEADERS }
    );
  }
}
