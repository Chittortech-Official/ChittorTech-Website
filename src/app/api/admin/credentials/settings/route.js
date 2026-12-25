import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS } from "@/lib/credentialConfig";

const SETTINGS_DOC = "global";

export async function GET(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = assertAdminDbReady();
    const snap = await db.collection(CREDENTIAL_COLLECTIONS.SETTINGS).doc(SETTINGS_DOC).get();
    return NextResponse.json({
      success: true,
      settings: snap.exists
        ? snap.data()
        : { signatoryName: "", signatoryDesignation: "", organizationName: "ChittorTech", disclaimer: "" },
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = assertAdminDbReady();
    const body = await req.json();
    const payload = {
      signatoryName: String(body.signatoryName || "").trim(),
      signatoryDesignation: String(body.signatoryDesignation || "").trim(),
      organizationName: String(body.organizationName || "ChittorTech").trim(),
      disclaimer: String(body.disclaimer || "").trim(),
      updatedAt: new Date().toISOString(),
    };
    await db.collection(CREDENTIAL_COLLECTIONS.SETTINGS).doc(SETTINGS_DOC).set(payload, { merge: true });
    return NextResponse.json({ success: true, settings: payload });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

