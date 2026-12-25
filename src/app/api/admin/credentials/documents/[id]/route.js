import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS, DOCUMENT_STATUS } from "@/lib/credentialConfig";

export async function PATCH(req, { params }) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    const body = await req.json();
    const db = assertAdminDbReady();
    const docRef = db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: "Document not found." }, { status: 404 });
    }

    const allowed = [DOCUMENT_STATUS.ACTIVE, DOCUMENT_STATUS.REVOKED, DOCUMENT_STATUS.SUPERSEDED];
    const nextStatus = body.status;
    if (!allowed.includes(nextStatus)) {
      return NextResponse.json({ success: false, error: "Invalid status transition." }, { status: 400 });
    }

    const update = {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    if (body.pdfChecksum) update.pdfChecksum = String(body.pdfChecksum);
    if (nextStatus === DOCUMENT_STATUS.REVOKED) update.revokedAt = update.updatedAt;

    await docRef.update(update);
    await db.collection(CREDENTIAL_COLLECTIONS.AUDIT_LOGS).add({
      action: `STATUS_${nextStatus.toUpperCase()}`,
      docId: id,
      docRefNumber: snap.data().docRefNumber,
      actor: body.actor || "admin",
      timestamp: update.updatedAt,
    });

    return NextResponse.json({ success: true, id, status: nextStatus });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

