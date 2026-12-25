import fs from "node:fs";
import path from "node:path";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import { getDocumentTypeMeta, formatDateIN } from "@/lib/credentialConfig";

let cachedFontBase64 = null;

function getSignatureFontBase64() {
  if (cachedFontBase64) return cachedFontBase64;
  try {
    const fontPath = path.join(process.cwd(), "src", "lib", "fonts", "GreatVibes-Regular.ttf");
    if (!fs.existsSync(fontPath)) return null;
    cachedFontBase64 = fs.readFileSync(fontPath).toString("base64");
    return cachedFontBase64;
  } catch {
    return null;
  }
}

function getServerLogoDataUrl() {
  try {
    const candidates = [
      path.join(process.cwd(), "public", "apple-touch-icon.png"),
      path.join(process.cwd(), "public", "assets", "images", "ct-logo.png"),
    ];
    for (const logoPath of candidates) {
      if (fs.existsSync(logoPath)) {
        return "data:image/png;base64," + fs.readFileSync(logoPath).toString("base64");
      }
    }
    return null;
  } catch {
    return null;
  }
}

function buildStatement(doc) {
  const p = doc.payload || {};
  const startFmt = formatDateIN(p.startDate);
  const endFmt = formatDateIN(p.completionDate);
  const program = String(p.program || "").trim();
  const hours = String(p.totalHours || "").trim();

  if (doc.type === "ICC") {
    let text = program
      ? `has successfully completed the internship program in ${program} at ChittorTech`
      : `has successfully completed the specified internship program at ChittorTech`;
    if (startFmt && endFmt) text += ` from ${startFmt} to ${endFmt}`;
    else if (endFmt) text += ` concluding on ${endFmt}`;
    if (hours) text += `, completing ${hours} internship hours`;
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

function drawAuthorizedSignatureBlock(
  pdf,
  { xRight, locY, signatoryName, signatoryDesignation, orgName, issueDateFmt, hasSignatureFont }
) {
  const blockW = 64;
  const sigY = locY + 11.5;
  const ruleY = sigY + 3.5;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.4);
  pdf.setTextColor(71, 85, 105);
  pdf.text("Location: Chittorgarh, Rajasthan", xRight, locY, { align: "right" });

  if (hasSignatureFont) {
    pdf.setFont("GreatVibes", "normal");
    pdf.setFontSize(24);
  } else {
    pdf.setFont("times", "italic");
    pdf.setFontSize(17);
  }
  pdf.setTextColor(30, 58, 138);
  pdf.text(signatoryName, xRight - 1, sigY, { align: "right" });

  pdf.setDrawColor(200, 164, 93);
  pdf.setLineWidth(0.5);
  pdf.line(xRight - blockW, ruleY, xRight, ruleY);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.8);
  pdf.setTextColor(16, 42, 67);
  pdf.text(signatoryDesignation, xRight, ruleY + 5.0, { align: "right" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`${orgName}  •  Authorized Signatory`, xRight, ruleY + 9.2, { align: "right" });
  pdf.text(`Date: ${issueDateFmt}`, xRight, ruleY + 13.2, { align: "right" });
}

/**
 * Server-side authoritative PDF builder from stored Firestore record + settings.
 * Integrates the approved Contemporary Certificate design for A4 landscape certificates
 * and clean portrait layout for offer letters.
 */
export async function renderAuthoritativePdfBuffer({ doc, settings = {}, verificationUrl }) {
  const meta = getDocumentTypeMeta(doc.type);
  const isLandscape = meta.layout === "landscape";
  const pdf = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const sigFontBase64 = getSignatureFontBase64();
  let hasSignatureFont = false;
  if (sigFontBase64) {
    pdf.addFileToVFS("GreatVibes-Regular.ttf", sigFontBase64);
    pdf.addFont("GreatVibes-Regular.ttf", "GreatVibes", "normal");
    hasSignatureFont = true;
  }

  const w = pdf.internal.pageSize.getWidth();
  const h = pdf.internal.pageSize.getHeight();
  const orgName = String(settings.organizationName || "ChittorTech").trim() || "ChittorTech";
  const signatoryName = String(settings.signatoryName || "").trim() || "Kush Sharma";
  const signatoryDesignation = String(settings.signatoryDesignation || "").trim() || "CGRO";
  const issueDateFmt = formatDateIN(doc.issuedAt);
  const logoDataUrl = getServerLogoDataUrl();
  const verifyUrl = verificationUrl || "https://verify.chittortech.in";
  const isTest = Boolean(doc.isTestRecord || doc.payload?.isTestRecord);

  if (isLandscape) {
    // 1. Ice Blue outer canvas (#F0F7FF)
    pdf.setFillColor(240, 247, 255);
    pdf.rect(0, 0, w, h, "F");

    // 2. Crisp white inner certificate stage
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(200, 220, 242);
    pdf.setLineWidth(0.45);
    pdf.roundedRect(16, 9.5, w - 25.5, h - 19, 2.5, 2.5, "FD");

    // 3. Light-Blue Header (#E1EEFB) & Footer (#EAF3FC) Bands
    const headerBottomY = 41.5;
    const footerTopY = 148.0;

    pdf.setFillColor(225, 238, 251);
    pdf.rect(16.2, 9.7, w - 25.9, headerBottomY - 9.7, "F");

    pdf.setFillColor(234, 243, 252);
    pdf.rect(16.2, footerTopY, w - 25.9, h - 9.7 - footerTopY, "F");

    // 4. Medium-Blue (#7FB0E3) Decorative Dot Patterns (clear of text & QR quiet zone)
    pdf.setFillColor(127, 176, 227);
    for (let x = w - 68; x <= w - 34; x += 5.2) {
      for (let y = 13.5; y <= 37.5; y += 5.2) {
        pdf.circle(x, y, 0.48, "F");
      }
    }
    for (let x = 20; x <= 48; x += 5.2) {
      for (let y = 189; y <= 196; y += 5.2) {
        pdf.circle(x, y, 0.48, "F");
      }
    }
    for (let x = w - 120; x <= w - 92; x += 5.2) {
      for (let y = 189; y <= 196; y += 5.2) {
        pdf.circle(x, y, 0.45, "F");
      }
    }

    // 5. Navy, Brand Blue & Champagne Gold Top-Right Corner Accent
    pdf.setFillColor(16, 42, 67);
    pdf.triangle(w - 31, 9.5, w - 9.5, 9.5, w - 9.5, 31, "F");
    pdf.setFillColor(23, 105, 170);
    pdf.triangle(w - 35.5, 9.5, w - 31, 9.5, w - 9.5, 31, "F");
    pdf.triangle(w - 35.5, 9.5, w - 9.5, 35.5, w - 9.5, 31, "F");
    pdf.setFillColor(200, 164, 93);
    pdf.triangle(w - 37.2, 9.5, w - 35.5, 9.5, w - 9.5, 35.5, "F");
    pdf.triangle(w - 37.2, 9.5, w - 9.5, 37.2, w - 9.5, 35.5, "F");

    // 6. Left Navy Blue (#102A43) + Brand Blue (#1769AA) + Champagne Gold (#C8A45D) Side Accent
    pdf.setFillColor(16, 42, 67);
    pdf.rect(0, 0, 8.5, h, "F");
    pdf.setFillColor(23, 105, 170);
    pdf.rect(8.5, 0, 2.4, h, "F");
    pdf.setFillColor(200, 164, 93);
    pdf.rect(10.9, 0, 1.1, h, "F");

    pdf.setDrawColor(36, 75, 114);
    pdf.setLineWidth(0.35);
    pdf.line(4.2, 24, 4.2, h - 24);
    pdf.setFillColor(200, 164, 93);
    pdf.circle(4.2, 24, 1.0, "F");
    pdf.circle(4.2, h / 2, 1.0, "F");
    pdf.circle(4.2, h - 24, 1.0, "F");

    // Header & Footer Dividers
    pdf.setDrawColor(198, 219, 241);
    pdf.setLineWidth(0.4);
    pdf.line(16.2, headerBottomY, w - 9.7, headerBottomY);
    pdf.line(16.2, footerTopY, w - 9.7, footerTopY);

    // 7. Header Content
    let brandX = 23;
    if (logoDataUrl) {
      pdf.addImage(logoDataUrl, "PNG", 23, 16.5, 18, 18, "ct-logo", "FAST");
      brandX = 45;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18.5);
    pdf.setTextColor(16, 42, 67);
    pdf.text(orgName, brandX, 24.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.8);
    pdf.setTextColor(71, 85, 105);
    pdf.text("Chittorgarh, Rajasthan, India  |  chittortech.in", brandX, 30.3);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.6);
    pdf.setTextColor(16, 42, 67);
    pdf.text(`Ref: ${doc.docRefNumber}`, w - 74, 23.2, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.4);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Date of Issue: ${issueDateFmt}`, w - 74, 29.0, { align: "right" });

    // 8. Central Composition
    const cx = (16 + (w - 9.5)) / 2;
    const subTitle =
      doc.type === "ICC"
        ? "O F   I N T E R N S H I P   C O M P L E T I O N"
        : doc.type === "CCC"
          ? "O F   C O U R S E   C O M P L E T I O N"
          : "O F   R E C O G N I T I O N";

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(24);
    pdf.setTextColor(16, 42, 67);
    pdf.text("C E R T I F I C A T E", cx, 56, { align: "center" });

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(23, 105, 170);
    pdf.text(subTitle, cx, 63, { align: "center" });

    pdf.setDrawColor(200, 164, 93);
    pdf.setLineWidth(0.65);
    pdf.line(cx - 34, 67.5, cx - 3.5, 67.5);
    pdf.line(cx + 3.5, 67.5, cx + 34, 67.5);
    pdf.setFillColor(200, 164, 93);
    pdf.circle(cx, 67.5, 1.1, "F");

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.8);
    pdf.setTextColor(100, 116, 139);
    pdf.text("THIS CERTIFICATE IS PROUDLY PRESENTED TO", cx, 78.5, { align: "center" });

    pdf.setFont("times", "bold");
    pdf.setFontSize(32);
    pdf.setTextColor(16, 42, 67);
    pdf.text(doc.recipientFullName || "Recipient Name", cx, 92.5, { align: "center" });

    pdf.setDrawColor(200, 164, 93);
    pdf.setLineWidth(0.45);
    pdf.line(cx - 62, 97, cx + 62, 97);

    const statement = buildStatement(doc);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11.2);
    pdf.setTextColor(51, 65, 85);
    const wrappedStmt = pdf.splitTextToSize(statement, w - 92);
    pdf.text(wrappedStmt, cx, 106.5, { align: "center", lineHeightFactor: 1.5 });

    const p = doc.payload || {};
    const academicParts = [
      p.course ? `${p.course}${p.semester ? ` (Semester ${p.semester})` : ""}` : "",
      p.college || "",
      p.university || "",
      p.rollNumber ? `Roll / Reg No: ${p.rollNumber}` : "",
    ].filter(Boolean);

    if (academicParts.length > 0) {
      const acadY = 128.5;
      pdf.setDrawColor(210, 224, 240);
      pdf.setLineWidth(0.3);
      pdf.line(cx - 96, acadY - 5.5, cx + 96, acadY - 5.5);
      pdf.line(cx - 96, acadY + 5, cx + 96, acadY + 5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(51, 65, 85);
      const academicText = academicParts.join("    |    ");
      const wrappedAcad = pdf.splitTextToSize(academicText, w - 70);
      pdf.text(wrappedAcad[0], cx, acadY, { align: "center" });
    }

    // 9. Footer Content (10mm top padding below footerTopY = 148.0)
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 220, margin: 1 });
    const qrBoxY = footerTopY + 10;

    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(198, 219, 241);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(22, qrBoxY, 27, 27, 1.5, 1.5, "FD");
    pdf.addImage(qrDataUrl, "PNG", 23.5, qrBoxY + 1.5, 24, 24);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.4);
    pdf.setTextColor(16, 42, 67);
    pdf.text("Verify Document Authenticity", 53, qrBoxY + 6.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.6);
    pdf.setTextColor(71, 85, 105);
    pdf.text("Scan the QR code or visit:", 53, qrBoxY + 11.6);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(23, 105, 170);
    pdf.text("verify.chittortech.in", 53, qrBoxY + 16.0);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Reference: ${doc.docRefNumber}`, 53, qrBoxY + 20.6);

    drawAuthorizedSignatureBlock(pdf, {
      xRight: w - 22,
      locY: footerTopY + 10.5,
      signatoryName,
      signatoryDesignation,
      orgName,
      issueDateFmt,
      hasSignatureFont,
    });

    // 10. Official vs Test Footer Designation
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.2);
    if (isTest) {
      pdf.setTextColor(180, 83, 9);
      pdf.text("TEST DOCUMENT — NOT VALID FOR OFFICIAL USE", cx, h - 14.5, { align: "center" });
    } else {
      pdf.setTextColor(100, 116, 139);
      pdf.text("Officially Issued by ChittorTech", cx, h - 14.5, { align: "center" });
    }
  } else {
    // A4 Portrait Offer Letter Layout
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, w, h, "F");

    pdf.setDrawColor(16, 42, 67);
    pdf.setLineWidth(1.2);
    pdf.rect(10, 10, w - 20, h - 20);
    pdf.setDrawColor(210, 224, 240);
    pdf.setLineWidth(0.35);
    pdf.rect(13, 13, w - 26, h - 26);

    let brandX = 22;
    if (logoDataUrl) {
      pdf.addImage(logoDataUrl, "PNG", 22, 17.5, 16, 16, "ct-logo", "FAST");
      brandX = 41.5;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(17);
    pdf.setTextColor(16, 42, 67);
    pdf.text(orgName, brandX, 24.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.8);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Chittorgarh, Rajasthan, India  |  chittortech.in", brandX, 30);

    pdf.setDrawColor(23, 105, 170);
    pdf.setLineWidth(0.6);
    pdf.line(22, 37.5, w - 22, 37.5);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(16, 42, 67);
    pdf.text(meta.label.toUpperCase(), w / 2, 48, { align: "center" });

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`Ref No: ${doc.docRefNumber}`, 22, 58);
    pdf.text(`Issue Date: ${issueDateFmt}`, w - 22, 58, { align: "right" });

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

    const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 });
    const qrY = h - 54;
    pdf.addImage(qrDataUrl, "PNG", 22, qrY, 24, 24);
    pdf.setFontSize(7.5);
    pdf.setTextColor(82, 100, 116);
    pdf.text("Scan to verify online", 22, qrY + 28);
    pdf.text("verify.chittortech.in", 22, qrY + 32);

    drawAuthorizedSignatureBlock(pdf, {
      xRight: w - 22,
      locY: qrY,
      signatoryName,
      signatoryDesignation,
      orgName,
      issueDateFmt,
      hasSignatureFont,
    });
  }

  return Buffer.from(pdf.output("arraybuffer"));
}
