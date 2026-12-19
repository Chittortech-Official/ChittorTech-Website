import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

export async function POST(req) {
  try {
    const { lead_name, phone, message, source = "WhatsApp Lead Widget", service = "" } = await req.json();

    if (!lead_name || !phone) {
      return NextResponse.json({ status: "error", msg: "Missing required fields." }, { status: 400 });
    }

    let docId = null;
    let persisted = false;

    if (adminDb) {
      try {
        const ref = await adminDb.collection("leads").add({
          name: String(lead_name).trim(),
          email: "N/A",
          contact: String(phone).trim(),
          company: "N/A",
          industry: "WhatsApp Enquiry",
          firm: "N/A",
          location: "N/A",
          service: String(service || "").trim(),
          message: String(message || "WhatsApp enquiry initiated.").trim(),
          source: String(source),
          status: "new",
          notes: "",
          createdAt: new Date(),
          createdDateStr: new Date().toISOString(),
          serverIngested: true,
        });
        docId = ref.id;
        persisted = true;
      } catch (dbErr) {
        console.error("WhatsApp lead Firestore write error:", dbErr.message);
      }
    }

    if (!persisted) {
      return NextResponse.json(
        {
          status: "error",
          persisted: false,
          msg: "Lead could not be persisted on the server at this time.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "success",
      persisted: true,
      id: docId,
      msg: "WhatsApp lead recorded successfully.",
    });
  } catch (error) {
    console.error("WhatsApp lead API error:", error);
    return NextResponse.json({ status: "error", msg: "Internal server error." }, { status: 500 });
  }
}
