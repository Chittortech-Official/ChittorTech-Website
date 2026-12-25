import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import {
  assertAdminDbReady,
  issueCredentialTransaction,
  archiveAndActivateCredential,
  decryptToken,
} from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS, getVerificationBaseUrl } from "@/lib/credentialConfig";

export async function GET(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = assertAdminDbReady();
    const snap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).orderBy("issuedAt", "desc").limit(100).get();
    const documents = snap.docs.map((d) => {
      const data = d.data();
      let verificationUrl = null;
      try {
        const raw = decryptToken(data.encryptedToken);
        if (raw) verificationUrl = `${data.verificationBaseUrl || getVerificationBaseUrl()}/v/${raw}`;
      } catch {
        verificationUrl = null;
      }
      // Never leak encryptedToken or tokenHash to client UI
      const { encryptedToken, tokenHash, ...safe } = data;
      return { id: d.id, ...safe, verificationUrl };
    });
    return NextResponse.json({ success: true, documents });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const db = assertAdminDbReady();
    const settingsSnap = await db.collection(CREDENTIAL_COLLECTIONS.SETTINGS).doc("global").get();
    const settingsData = settingsSnap.exists ? settingsSnap.data() : {};
    const isTestDoc = Boolean(body.payload?.isTestRecord);
    const hasGlobalSignatory =
      Boolean(String(settingsData.signatoryName || "").trim()) &&
      Boolean(String(settingsData.signatoryDesignation || "").trim());

    const signatorySnapshot = hasGlobalSignatory
      ? {
          signatoryName: String(settingsData.signatoryName || "").trim(),
          signatoryDesignation: String(settingsData.signatoryDesignation || "").trim(),
          organizationName: String(settingsData.organizationName || "ChittorTech").trim() || "ChittorTech",
        }
      : {
          signatoryName: "Kush Sharma",
          signatoryDesignation: "CGRO",
          organizationName: "ChittorTech",
        };

    const issued = await issueCredentialTransaction({
      type: body.type,
      recipientId: body.recipientId || "",
      recipientFullName: body.recipientFullName,
      recipientEmail: body.recipientEmail || "",
      payload: body.payload || {},
      templateVersion: body.templateVersion || "v1",
      issuedBy: body.issuedBy || "admin",
      idempotencyKey: body.idempotencyKey || "",
      validUntil: body.validUntil || null,
      signatorySnapshot,
    });

    const activated = await archiveAndActivateCredential({
      doc: issued,
      settings: signatorySnapshot,
    });

    const { encryptedToken, tokenHash, ...safe } = activated;
    return NextResponse.json({ success: true, document: safe });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

