"use client";

import jsPDF from "jspdf";
import QRCode from "qrcode";
import { getDocumentTypeMeta, formatDateIN } from "@/lib/credentialConfig";

async function loadLogoDataUrl() {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/assets/images/ct-logo.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawCornerAccent(pdf, x, y, dx, dy) {
  pdf.setDrawColor(20, 102, 168);
  pdf.setLineWidth(0.9);
  pdf.line(x, y, x + dx * 12, y);
  pdf.line(x, y, x, y + dy * 12);
  pdf.setDrawColor(197, 155, 39);
  pdf.setLineWidth(0.5);
  pdf.line(x + dx * 2.5, y + dy * 2.5, x + dx * 9.5, y + dy * 2.5);
  pdf.line(x + dx * 2.5, y + dy * 2.5, x + dx * 2.5, y + dy * 9.5);
}

function buildCertificateStatement(doc) {
  const p = doc.payload || {};
  const startFmt = formatDateIN(p.startDate);
  const endFmt = formatDateIN(p.completionDate);
  const program = String(p.program || "").trim();
  const hours = String(p.totalHours || "").trim();

  if (doc.type === "ICC") {
    let text = program
      ? `has successfully completed the internship program in ${program} at ChittorTech`
      : `has successfully completed the specified internship program at ChittorTech`;
    if (startFmt && endFmt) {
      text += ` from ${startFmt} to ${endFmt}`;
    } else if (endFmt) {
      text += ` concluding on ${endFmt}`;
    }
    if (hours) {
      text += `, with ${hours} completed internship hours`;
    }
    text += ".";
    return text;
  }

  if (doc.type === "CCC") {
    let text = program
      ? `has successfully completed the ${program} course at ChittorTech`
      : `has successfully completed the specified training course at ChittorTech`;
    if (startFmt && endFmt) text += ` from ${startFmt} to ${endFmt}`;
    if (hours) text += ` (${hours} hours)`;
    text += ".";
    return text;
  }

  return program
    ? `is awarded this certificate by ChittorTech for ${program}.`
    : `is awarded this official certificate of recognition by ChittorTech.`;
}

/**
 * Generates an official, print-ready ChittorTech PDF (A4 portrait for letters,
 * A4 landscape for certificates) with embedded QR verification code (zero PII in QR).
 * Signatory name & designation come strictly from Administration Settings.
 */
export async function generateCredentialPdf({ doc, settings = {}, isDraft = false }) {
  const signatoryName = String(settings.signatoryName || "").trim();
  const signatoryDesignation = String(settings.signatoryDesignation || "").trim();

  if (!isDraft && (!signatoryName || !signatoryDesignation)) {
    throw new Error(
      "Authorized signatory name and designation must be configured in Administration Settings before generating an official document."
    );
  }

  const meta = getDocumentTypeMeta(doc.type);
  const isLandscape = meta.layout === "landscape";
  const pdf = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  const w = pdf.internal.pageSize.getWidth();
  const h = pdf.internal.pageSize.getHeight();
  const orgName = String(settings.organizationName || "ChittorTech").trim() || "ChittorTech";
  const issueDateFmt = formatDateIN(doc.issuedAt || new Date().toISOString());
  const logoDataUrl = await loadLogoDataUrl();

  if (isLandscape) {
    // Clean white base + institutional double frame
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, w, h, "F");

    pdf.setDrawColor(20, 102, 168);
    pdf.setLineWidth(1.6);
    pdf.rect(9, 9, w - 18, h - 18);

    pdf.setDrawColor(197, 155, 39);
    pdf.setLineWidth(0.45);
    pdf.rect(12.5, 12.5, w - 25, h - 25);

    drawCornerAccent(pdf, 15.5, 15.5, 1, 1);
    drawCornerAccent(pdf, w - 15.5, 15.5, -1, 1);
    drawCornerAccent(pdf, 15.5, h - 15.5, 1, -1);
    drawCornerAccent(pdf, w - 15.5, h - 15.5, -1, -1);

    // Subtle concentric seal watermark in center (never oversized dark text)
    pdf.setDrawColor(238, 244, 250);
    pdf.setLineWidth(0.8);
    pdf.circle(w / 2, h / 2 + 4, 38, "S");
    pdf.setLineWidth(0.4);
    pdf.circle(w / 2, h / 2 + 4, 32, "S");

    if (isDraft) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(34);
      pdf.setTextColor(235, 238, 243);
      pdf.text("DRAFT PREVIEW", w / 2, h / 2 + 6, { align: "center", angle: 22 });
    }

    // Header Row: Official Logo + Organization on left, Reference & Issue Date on right
    let brandX = 22;
    if (logoDataUrl) {
      pdf.addImage(logoDataUrl, "PNG", 22, 19, 13, 13);
      brandX = 38;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.setTextColor(20, 102, 168);
    pdf.text(orgName, brandX, 25);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Chittorgarh, Rajasthan, India  |  chittortech.in", brandX, 30);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(38, 55, 70);
    pdf.text(`Ref No: ${doc.docRefNumber || "DRAFT"}`, w - 22, 22.5, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(82, 100, 116);
    if (doc.recipientId) {
      pdf.text(`Verification ID: ${doc.recipientId}`, w - 22, 27.5, { align: "right" });
    }
    pdf.text(`Date of Issue: ${issueDateFmt}`, w - 22, doc.recipientId ? 32.5 : 28, { align: "right" });

    // Subtle header rule
    pdf.setDrawColor(220, 227, 234);
    pdf.setLineWidth(0.35);
    pdf.line(22, 37, w - 22, 37);

    // Certificate Title
    const certTitle =
      doc.type === "ICC"
        ? "CERTIFICATE OF INTERNSHIP COMPLETION"
        : doc.type === "CCC"
        ? "COURSE COMPLETION CERTIFICATE"
        : "CERTIFICATE OF RECOGNITION";

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(21);
    pdf.setTextColor(20, 102, 168);
    pdf.text(certTitle, w / 2, 52, { align: "center" });

    pdf.setDrawColor(197, 155, 39);
    pdf.setLineWidth(0.9);
    pdf.line(w / 2 - 32, 56.5, w / 2 + 32, 56.5);

    // Salutation + Recipient Name
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("This is to certify that", w / 2, 70, { align: "center" });

    pdf.setFont("times", "bold");
    pdf.setFontSize(27);
    pdf.setTextColor(15, 23, 42);
    pdf.text(doc.recipientFullName || "Recipient Name", w / 2, 84, { align: "center" });

    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.4);
    pdf.line(w / 2 - 58, 88.5, w / 2 + 58, 88.5);

    // Complete certification statement
    const statement = buildCertificateStatement(doc);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11.5);
    pdf.setTextColor(38, 55, 70);
    const wrappedStmt = pdf.splitTextToSize(statement, w - 76);
    pdf.text(wrappedStmt, w / 2, 99, { align: "center", lineHeightFactor: 1.45 });

    // Verified academic/institutional metadata strip (only populated fields)
    const p = doc.payload || {};
    const academicParts = [
      p.course ? `Course: ${p.course}${p.semester ? ` (Sem ${p.semester})` : ""}` : "",
      p.college || "",
      p.university ? `University: ${p.university}` : "",
      p.rollNumber ? `Roll / Reg No: ${p.rollNumber}` : "",
    ].filter(Boolean);

    if (academicParts.length > 0) {
      const boxY = 118;
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(220, 227, 234);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(36, boxY, w - 72, 14, 2, 2, "FD");
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.2);
      pdf.setTextColor(51, 65, 85);
      const academicText = academicParts.join("   |   ");
      const wrappedAcad = pdf.splitTextToSize(academicText, w - 82);
      pdf.text(wrappedAcad[0], w / 2, boxY + 8.5, { align: "center" });
    }

    // Bottom Section: QR (left), Institutional Seal (center), Authorized Signatory (right)
    const verifyUrl = doc.verificationUrl || "https://verify.chittortech.in";
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 180, margin: 1 });
    const bottomY = h - 54;

    // QR Block
    pdf.addImage(qrDataUrl, "PNG", 22, bottomY, 24, 24);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(20, 102, 168);
    pdf.text("Verify Authenticity", 50, bottomY + 7);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Scan QR code or visit:", 50, bottomY + 12);
    pdf.text("verify.chittortech.in", 50, bottomY + 16.5);
    pdf.text(`Ref: ${doc.docRefNumber || "DRAFT"}`, 50, bottomY + 21);

    // Center Institutional Seal
    const sealX = w / 2;
    const sealY = bottomY + 13;
    pdf.setDrawColor(197, 155, 39);
    pdf.setLineWidth(0.7);
    pdf.circle(sealX, sealY, 12.5, "S");
    pdf.setDrawColor(20, 102, 168);
    pdf.setLineWidth(0.35);
    pdf.circle(sealX, sealY, 10, "S");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.2);
    pdf.setTextColor(20, 102, 168);
    pdf.text("CHITTORTECH", sealX, sealY - 1, { align: "center" });
    pdf.setFontSize(5.5);
    pdf.setTextColor(197, 155, 39);
    pdf.text("OFFICIAL SEAL", sealX, sealY + 3.2, { align: "center" });

    // Authorized Signatory (right)
    const sigX = w - 22;
    pdf.setDrawColor(100, 116, 139);
    pdf.setLineWidth(0.45);
    pdf.line(sigX - 62, bottomY + 15, sigX, bottomY + 15);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(signatoryName || "Signatory Pending", sigX, bottomY + 21, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.8);
    pdf.setTextColor(82, 100, 116);
    pdf.text(signatoryDesignation || "Authorized Signatory", sigX, bottomY + 26, { align: "right" });
  } else {
    // A4 Portrait Offer Letter Layout
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, w, h, "F");

    pdf.setDrawColor(20, 102, 168);
    pdf.setLineWidth(1.2);
    pdf.rect(10, 10, w - 20, h - 20);
    pdf.setDrawColor(220, 227, 234);
    pdf.setLineWidth(0.35);
    pdf.rect(13, 13, w - 26, h - 26);

    if (isDraft) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(34);
      pdf.setTextColor(235, 238, 243);
      pdf.text("DRAFT PREVIEW", w / 2, h / 2, { align: "center", angle: 25 });
    }

    let brandX = 22;
    if (logoDataUrl) {
      pdf.addImage(logoDataUrl, "PNG", 22, 19, 12, 12);
      brandX = 37;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.setTextColor(20, 102, 168);
    pdf.text(orgName, brandX, 25);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Chittorgarh, Rajasthan, India  |  chittortech.in", brandX, 30);

    pdf.setDrawColor(20, 102, 168);
    pdf.setLineWidth(0.6);
    pdf.line(22, 36, w - 22, 36);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(20, 102, 168);
    pdf.text(meta.label.toUpperCase(), w / 2, 47, { align: "center" });

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`Ref No: ${doc.docRefNumber || "DRAFT"}`, 22, 56);
    if (doc.recipientId) {
      pdf.text(`Verification ID: ${doc.recipientId}`, 22, 61.5);
    }
    pdf.text(`Issue Date: ${issueDateFmt}`, w - 22, 56, { align: "right" });

    let y = 72;
    pdf.setFontSize(11);
    pdf.setTextColor(15, 23, 42);
    pdf.text("To,", 22, y);
    y += 6.5;
    pdf.setFont("helvetica", "bold");
    pdf.text(doc.recipientFullName || "Recipient Name", 22, y);
    y += 6;
    pdf.setFont("helvetica", "normal");
    if (doc.recipientEmail) {
      pdf.setFontSize(9.5);
      pdf.setTextColor(82, 100, 116);
      pdf.text(doc.recipientEmail, 22, y);
      y += 8;
    }
    y += 4;

    const p = doc.payload || {};
    const lines = [
      `We are pleased to issue this ${meta.label} from ${orgName}.`,
      p.designation ? `Designation / Role: ${p.designation}` : null,
      p.department ? `Department: ${p.department}` : null,
      p.joiningDate ? `Joining Date: ${formatDateIN(p.joiningDate)}` : null,
      p.duration ? `Duration: ${p.duration}` : null,
      p.workMode ? `Work Mode: ${p.workMode}` : null,
      p.compensation ? `Stipend / Compensation: ${p.compensation}` : null,
      p.offerValidity ? `Offer Valid Until: ${formatDateIN(p.offerValidity)}` : null,
      p.terms ? `Terms & Conditions: ${p.terms}` : null,
    ].filter(Boolean);

    pdf.setFontSize(10.5);
    pdf.setTextColor(38, 55, 70);
    for (const line of lines) {
      const wrapped = pdf.splitTextToSize(line, w - 44);
      pdf.text(wrapped, 22, y);
      y += wrapped.length * 5.8 + 3;
    }

    const verifyUrl = doc.verificationUrl || "https://verify.chittortech.in";
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 });
    const qrY = h - 54;
    pdf.addImage(qrDataUrl, "PNG", 22, qrY, 24, 24);
    pdf.setFontSize(7.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Scan to verify online", 22, qrY + 28);
    pdf.text("verify.chittortech.in", 22, qrY + 32);

    const sigX = w - 22;
    pdf.setDrawColor(100, 116, 139);
    pdf.line(sigX - 58, qrY + 18, sigX, qrY + 18);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(signatoryName || "Signatory Pending", sigX, qrY + 24, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.8);
    pdf.setTextColor(82, 100, 116);
    pdf.text(signatoryDesignation || "Authorized Signatory", sigX, qrY + 29, { align: "right" });
  }

  const buffer = pdf.output("arraybuffer");
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const checksum = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return { pdf, checksum, verifyUrl: doc.verificationUrl || "https://verify.chittortech.in" };
}
