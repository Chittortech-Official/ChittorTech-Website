import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS, DOCUMENT_STATUS, toSafeRefKey } from "@/lib/credentialConfig";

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

    const existing = snap.data();
    const allowed = [DOCUMENT_STATUS.ACTIVE, DOCUMENT_STATUS.REVOKED, DOCUMENT_STATUS.SUPERSEDED];
    const nextStatus = body.status;
    if (!allowed.includes(nextStatus)) {
      return NextResponse.json({ success: false, error: "Invalid status transition." }, { status: 400 });
    }

    const isReinstatement =
      existing.status === DOCUMENT_STATUS.REVOKED && nextStatus === DOCUMENT_STATUS.ACTIVE;
    const reinstatementReason = String(body.reinstatementReason || "").trim();
    if (isReinstatement && !reinstatementReason) {
      return NextResponse.json(
        { success: false, error: "A reinstatement reason is required to restore a revoked credential." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const actor = auth.session?.sub || body.actor || "admin";
    const update = {
      status: nextStatus,
      updatedAt: nowIso,
    };
    if (body.pdfChecksum) update.pdfChecksum = String(body.pdfChecksum);
    if (nextStatus === DOCUMENT_STATUS.REVOKED) {
      update.revokedAt = nowIso;
    }
    if (isReinstatement) {
      update.reinstatedAt = nowIso;
      update.reinstatedBy = actor;
      update.reinstatementReason = reinstatementReason;
    }

    await docRef.update(update);
    await db.collection(CREDENTIAL_COLLECTIONS.AUDIT_LOGS).add({
      action: isReinstatement ? "REINSTATE_CREDENTIAL" : `STATUS_${nextStatus.toUpperCase()}`,
      docId: id,
      docRefNumber: existing.docRefNumber,
      previousStatus: existing.status,
      ...(isReinstatement ? { reason: reinstatementReason } : {}),
      actor,
      timestamp: nowIso,
    });

    return NextResponse.json({ success: true, id, status: nextStatus });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    const db = assertAdminDbReady();
    const docRef = db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: "Document not found." }, { status: 404 });
    }

    const existing = snap.data();
    if (existing.status !== DOCUMENT_STATUS.REVOKED) {
      return NextResponse.json(
        { success: false, error: "Only revoked credentials can be permanently deleted." },
        { status: 400 }
      );
    }

    const safeRefKey = existing.safeRefKey || toSafeRefKey(existing.docRefNumber || "");
    const tokenHash = existing.tokenHash || "";
    const nowIso = new Date().toISOString();
    const actor = auth.session?.sub || "admin";

    // Query document-specific verification history
    const logsSnap = existing.docRefNumber
      ? await db
          .collection(CREDENTIAL_COLLECTIONS.VERIFICATION_LOGS)
          .where("docRefNumber", "==", existing.docRefNumber)
          .get()
      : null;

    const batch = db.batch();
    batch.delete(docRef);
    batch.delete(db.collection(CREDENTIAL_COLLECTIONS.DOCUMENT_FILES).doc(id));
    if (tokenHash) {
      batch.delete(db.collection(CREDENTIAL_COLLECTIONS.PUBLIC_INDEX).doc(tokenHash));
    }
    if (safeRefKey) {
      batch.delete(db.collection(CREDENTIAL_COLLECTIONS.REF_INDEX).doc(safeRefKey));
    }
    if (logsSnap && !logsSnap.empty) {
      logsSnap.docs.forEach((logDoc) => batch.delete(logDoc.ref));
    }

    // Minimal administrative deletion audit entry (no certificate contents or recipient details)
    const auditRef = db.collection(CREDENTIAL_COLLECTIONS.AUDIT_LOGS).doc();
    batch.set(auditRef, {
      action: "PERMANENT_DELETE_REVOKED",
      docId: id,
      docRefNumber: existing.docRefNumber || "",
      actor,
      timestamp: nowIso,
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      deletedId: id,
      docRefNumber: existing.docRefNumber || "",
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

