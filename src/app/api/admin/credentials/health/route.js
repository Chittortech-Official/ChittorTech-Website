import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS } from "@/lib/credentialConfig";

export async function GET(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const start = Date.now();
  try {
    const db = assertAdminDbReady();
    await db.collection(CREDENTIAL_COLLECTIONS.SETTINGS).limit(1).get();
    return NextResponse.json({
      ok: true,
      projectId: db?.app?.options?.projectId || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "unknown",
      latencyMs: Date.now() - start,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err.message, latencyMs: Date.now() - start },
      { status: 503 }
    );
  }
}

