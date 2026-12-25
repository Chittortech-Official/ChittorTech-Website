import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminGuard";
import { assertAdminDbReady } from "@/lib/credentialService";
import { CREDENTIAL_COLLECTIONS, normalizeRecipientName } from "@/lib/credentialConfig";

export async function GET(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = assertAdminDbReady();
    const snap = await db.collection(CREDENTIAL_COLLECTIONS.RECIPIENTS).orderBy("createdAt", "desc").limit(100).get();
    const recipients = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, recipients });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = assertAdminDbReady();
    const body = await req.json();
    const fullName = (body.fullName || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    if (!fullName || !email) {
      return NextResponse.json({ success: false, error: "Full name and email are required." }, { status: 400 });
    }

    const year = new Date().getFullYear();
    const recipient = await db.runTransaction(async (tx) => {
      const counterRef = db.collection(CREDENTIAL_COLLECTIONS.COUNTERS).doc(`REC_${year}`);
      const cSnap = await tx.get(counterRef);
      const nextSeq = (cSnap.exists ? cSnap.data().seq || 0 : 0) + 1;
      const recipientId = `CT-REC-${year}-${String(nextSeq).padStart(4, "0")}`;
      const docRef = db.collection(CREDENTIAL_COLLECTIONS.RECIPIENTS).doc();

      const data = {
        recipientId,
        fullName,
        normalizedName: normalizeRecipientName(fullName),
        email,
        mobile: (body.mobile || "").trim(),
        category: body.category || "Intern",
        college: (body.college || "").trim(),
        university: (body.university || "").trim(),
        course: (body.course || "").trim(),
        semester: (body.semester || "").trim(),
        academicYear: (body.academicYear || "").trim(),
        rollNumber: (body.rollNumber || "").trim(),
        registrationNumber: (body.registrationNumber || "").trim(),
        createdAt: new Date().toISOString(),
      };

      tx.set(counterRef, { seq: nextSeq, type: "REC", year, updatedAt: data.createdAt }, { merge: true });
      tx.set(docRef, data);
      return { id: docRef.id, ...data };
    });

    return NextResponse.json({ success: true, recipient });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

