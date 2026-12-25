import crypto from "crypto";
import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS } from "@/lib/credentialConfig";

export async function GET(req, { params }) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    const db = assertAdminDbReady();
    const docSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(id).get();
    if (!docSnap.exists) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const doc = docSnap.data();

    const fileSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENT_FILES).doc(id).get();
    if (!fileSnap.exists || !fileSnap.data()?.pdfBase64) {
      return NextResponse.json(
        { error: "Original archived PDF is not available for this legacy document." },
        { status: 404 }
      );
    }

    const pdfBuffer = Buffer.from(fileSnap.data().pdfBase64, "base64");
    const actualSha = crypto.createHash("sha256").update(pdfBuffer).digest("hex");
    if (doc.pdfChecksum && actualSha !== doc.pdfChecksum) {
      return NextResponse.json({ error: "Archived PDF checksum mismatch." }, { status: 500 });
    }

    const safeFilename = `${String(doc.docRefNumber || "document").replace(/[^A-Za-z0-9_-]+/g, "_")}.pdf`;
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

