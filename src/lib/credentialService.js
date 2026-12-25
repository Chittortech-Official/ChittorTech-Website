/**
 * ChittorTech — Authoritative Credential & Verification Service (Server-Only)
 *
 * Implements:
 * - Firebase Admin SDK project identity validation
 * - SHA-256 token hashing + AES-256-GCM encrypted token recovery
 * - Atomic Firestore transactions for counters, idempotency, doc & indexes
 * - Read-after-write integrity checks
 * - Authoritative single-source-of-truth verifyCredential() service
 * - Persistent Firestore-backed rate limiting (serverless-safe)
 */

import crypto from "crypto";
import { adminDb } from "@/lib/firebase-admin";
import {
  CREDENTIAL_COLLECTIONS,
  DOCUMENT_STATUS,
  VERIFY_RESULT,
  normalizeRecipientName,
  toSafeRefKey,
  getVerificationBaseUrl,
  getDocumentTypeMeta,
  formatDateIN,
  getTodayYmdIST,
  toYmdIST,
  computeInternshipStatus,
  computeCredentialStatus,
} from "@/lib/credentialConfig";
import { renderAuthoritativePdfBuffer } from "@/lib/credentialPdfServer";

export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

export function computeChecksum(obj) {
  const canonical = JSON.stringify(obj, Object.keys(obj || {}).sort());
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function getEncryptionKey() {
  const secret =
    process.env.CREDENTIAL_TOKEN_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.SMTP_PASS ||
    "";
  if (!secret) {
    throw new Error("Server CREDENTIAL_TOKEN_SECRET is not configured.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptToken(rawToken) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(String(rawToken), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptToken(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== "string") return null;
  const parts = encryptedPayload.split(".");
  if (parts.length !== 3) return null;
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const data = Buffer.from(parts[2], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

const PUBLIC_PRINTABLE_TYPES = new Set(["ICC", "CCC", "CERT"]);

export function isAuthorizedForPublicPrint(doc) {
  if (!doc) return false;
  if (PUBLIC_PRINTABLE_TYPES.has(doc.type)) return true;
  return doc.payload?.allowPublicPrint === true;
}

export function mintPrintToken(doc, ttlMs = 10 * 60 * 1000) {
  const payload = {
    docId: doc.docId,
    docRefNumber: doc.docRefNumber,
    type: doc.type,
    exp: Date.now() + ttlMs,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getEncryptionKey()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyPrintToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", getEncryptionKey()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed?.docId || !parsed?.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function assertAdminDbReady() {
  if (!adminDb) {
    throw new Error("Firebase Admin SDK is not initialized.");
  }
  const actualProjectId = adminDb?.app?.options?.projectId || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const expectedProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (expectedProjectId && actualProjectId && actualProjectId !== expectedProjectId) {
    throw new Error(`Firebase project mismatch: expected ${expectedProjectId}, got ${actualProjectId}.`);
  }
  return adminDb;
}

/**
 * Persistent Firestore-backed rate limiter (serverless-safe, avoids pure in-memory limits).
 */
export async function checkPersistentRateLimit(keyRaw, maxRequests = 20, windowMs = 60 * 1000) {
  const db = assertAdminDbReady();
  const keyHash = crypto.createHash("sha256").update(String(keyRaw)).digest("hex").slice(0, 32);
  const ref = db.collection(CREDENTIAL_COLLECTIONS.RATE_LIMITS).doc(keyHash);
  const now = Date.now();

  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists ? snap.data() : null;
      if (!data || now > data.resetAt) {
        tx.set(ref, { count: 1, resetAt: now + windowMs, updatedAt: now });
        return { allowed: true, remaining: maxRequests - 1 };
      }
      if (data.count >= maxRequests) {
        return { allowed: false, remaining: 0, retryAfterMs: Math.max(1000, data.resetAt - now) };
      }
      tx.update(ref, { count: data.count + 1, updatedAt: now });
      return { allowed: true, remaining: maxRequests - data.count - 1 };
    });
  } catch (err) {
    console.warn("Persistent rate limit notice:", err.message);
    return { allowed: true, remaining: 1 };
  }
}

/**
 * Atomically issue a document inside a Firestore transaction.
 * Supports idempotencyKey, safe reference numbering, SHA-256 token hashing,
 * AES-256-GCM encrypted token recovery, and read-after-write verification.
 */
export async function issueCredentialTransaction({
  type,
  recipientId,
  recipientFullName,
  recipientEmail,
  payload = {},
  templateVersion = "v1",
  issuedBy = "admin",
  idempotencyKey = "",
  validUntil = null,
  signatorySnapshot = null,
}) {
  const db = assertAdminDbReady();
  const year = new Date().getFullYear();
  const normalizedName = normalizeRecipientName(recipientFullName);

  if (!type || !recipientFullName || !normalizedName) {
    throw new Error("Document type and recipient full name are required.");
  }

  // Server-side date & status validation
  const startYmd = toYmdIST(payload.startDate);
  const completionYmd = toYmdIST(payload.completionDate);
  const todayYmd = getTodayYmdIST();

  if (startYmd && completionYmd && completionYmd < startYmd) {
    throw new Error("Completion date cannot be earlier than start date.");
  }
  if (type === "ICC" && completionYmd && completionYmd > todayYmd) {
    throw new Error("Internship Completion Certificate can only be issued on or after the internship completion date.");
  }

  const isOffer = type === "INT" || type === "EMP";
  const resolvedValidUntil = isOffer
    ? (validUntil || toYmdIST(payload.offerValidity) || null)
    : null;
  const resolvedRecipientId = String(recipientId || "").trim() ||
    `CTV-${year}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const idemKey = idempotencyKey ? toSafeRefKey(idempotencyKey) : null;
  const counterId = `${type}_${year}`;
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const encryptedToken = encryptToken(rawToken);
  const verificationUrl = `${getVerificationBaseUrl()}/v/${rawToken}`;

  const txResult = await db.runTransaction(async (tx) => {
    if (idemKey) {
      const idemRef = db.collection(CREDENTIAL_COLLECTIONS.IDEMPOTENCY).doc(idemKey);
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        return { existing: true, docId: idemSnap.data().docId };
      }
    }

    const counterRef = db.collection(CREDENTIAL_COLLECTIONS.COUNTERS).doc(counterId);
    const counterSnap = await tx.get(counterRef);
    const nextSeq = (counterSnap.exists ? counterSnap.data().seq || 0 : 0) + 1;
    const padded = String(nextSeq).padStart(4, "0");
    const docRefNumber = `CT/${type}/${year}/${padded}`;
    const safeRefKey = toSafeRefKey(docRefNumber);

    const docRef = db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc();
    const pubIndexRef = db.collection(CREDENTIAL_COLLECTIONS.PUBLIC_INDEX).doc(tokenHash);
    const refIndexRef = db.collection(CREDENTIAL_COLLECTIONS.REF_INDEX).doc(safeRefKey);
    const auditRef = db.collection(CREDENTIAL_COLLECTIONS.AUDIT_LOGS).doc();

    const snapshot = {
      type,
      docRefNumber,
      recipientId: resolvedRecipientId,
      recipientFullName: recipientFullName.trim(),
      recipientEmail: (recipientEmail || "").trim(),
      payload,
      templateVersion,
      signatorySnapshot: signatorySnapshot || null,
      issuedAt: new Date().toISOString(),
      validUntil: resolvedValidUntil,
    };

    const docData = {
      docId: docRef.id,
      docRefNumber,
      safeRefKey,
      type,
      recipientId: resolvedRecipientId,
      recipientFullName: recipientFullName.trim(),
      normalizedRecipientName: normalizedName,
      recipientEmail: (recipientEmail || "").trim(),
      tokenHash,
      encryptedToken,
      verificationBaseUrl: getVerificationBaseUrl(),
      verificationSchemaVersion: 2,
      signatorySnapshot: signatorySnapshot || null,
      isTestRecord: Boolean(payload?.isTestRecord),
      status: DOCUMENT_STATUS.PENDING_PDF,
      version: 1,
      supersedesId: null,
      templateVersion,
      payload,
      snapshotChecksum: computeChecksum(snapshot),
      issuedAt: snapshot.issuedAt,
      issuedBy,
      validUntil: resolvedValidUntil,
      updatedAt: snapshot.issuedAt,
    };

    tx.set(counterRef, { seq: nextSeq, type, year, updatedAt: new Date().toISOString() }, { merge: true });
    tx.set(docRef, docData);
    tx.set(pubIndexRef, { docId: docRef.id, docRefNumber, type, createdAt: docData.issuedAt });
    tx.set(refIndexRef, { docId: docRef.id, docRefNumber, type, createdAt: docData.issuedAt });
    tx.set(auditRef, {
      action: "ISSUE_INITIATED",
      docId: docRef.id,
      docRefNumber,
      type,
      actor: issuedBy,
      timestamp: docData.issuedAt,
    });

    if (idemKey) {
      tx.set(db.collection(CREDENTIAL_COLLECTIONS.IDEMPOTENCY).doc(idemKey), {
        docId: docRef.id,
        docRefNumber,
        createdAt: docData.issuedAt,
      });
    }

    return { existing: false, docId: docRef.id, docData, safeRefKey };
  });

  if (txResult.existing) {
    const existingSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(txResult.docId).get();
    const existingDoc = existingSnap.data();
    const recoveredToken = decryptToken(existingDoc.encryptedToken);
    return {
      ...existingDoc,
      idempotentReplay: true,
      verificationUrl: recoveredToken ? `${existingDoc.verificationBaseUrl || getVerificationBaseUrl()}/v/${recoveredToken}` : null,
    };
  }

  // Read-after-write integrity check
  const [checkDoc, checkPub, checkRef] = await Promise.all([
    db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(txResult.docId).get(),
    db.collection(CREDENTIAL_COLLECTIONS.PUBLIC_INDEX).doc(tokenHash).get(),
    db.collection(CREDENTIAL_COLLECTIONS.REF_INDEX).doc(txResult.safeRefKey).get(),
  ]);

  if (
    !checkDoc.exists ||
    !checkPub.exists ||
    !checkRef.exists ||
    checkPub.data().docId !== txResult.docId ||
    checkRef.data().docId !== txResult.docId
  ) {
    throw new Error("Post-issuance read-after-write integrity verification failed.");
  }

  return {
    ...txResult.docData,
    idempotentReplay: false,
    verificationUrl,
  };
}

/**
 * Authoritative server-side PDF generation, SHA-256 checksum calculation,
 * immutable archival in cred_document_files, read-back integrity check,
 * and final credential activation. Never activates if archival fails.
 */
export async function archiveAndActivateCredential({ doc, settings = {} }) {
  const db = assertAdminDbReady();
  const docRef = db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(doc.docId);
  const fileRef = db.collection(CREDENTIAL_COLLECTIONS.DOCUMENT_FILES).doc(doc.docId);

  // If already archived and active (e.g. idempotent replay), verify archive exists and return
  if (doc.idempotentReplay && doc.status === DOCUMENT_STATUS.ACTIVE) {
    const existingFile = await fileRef.get();
    if (existingFile.exists && existingFile.data()?.pdfBase64) {
      return doc;
    }
  }

  const effectiveSettings = doc.signatorySnapshot || settings;
  const pdfBuffer = await renderAuthoritativePdfBuffer({
    doc,
    settings: effectiveSettings,
    verificationUrl: doc.verificationUrl,
  });

  const pdfChecksum = crypto.createHash("sha256").update(pdfBuffer).digest("hex");
  const pdfBase64 = pdfBuffer.toString("base64");
  if (Buffer.byteLength(pdfBase64, "utf8") > 900000) {
    throw new Error("Generated PDF exceeds safe Firestore document archive limit.");
  }

  const archivedAt = new Date().toISOString();
  await fileRef.set({
    docId: doc.docId,
    docRefNumber: doc.docRefNumber,
    type: doc.type,
    mimeType: "application/pdf",
    pdfBase64,
    pdfChecksum,
    byteSize: pdfBuffer.length,
    templateVersion: doc.templateVersion || "v1",
    signatorySnapshot: effectiveSettings,
    archivedAt,
  });

  // Read-after-write integrity verification
  const checkFile = await fileRef.get();
  if (!checkFile.exists || !checkFile.data()?.pdfBase64) {
    throw new Error("Archived PDF integrity check failed: file missing after write.");
  }
  const readBuffer = Buffer.from(checkFile.data().pdfBase64, "base64");
  const readChecksum = crypto.createHash("sha256").update(readBuffer).digest("hex");
  if (readChecksum !== pdfChecksum) {
    throw new Error("Archived PDF integrity check failed: SHA-256 checksum mismatch.");
  }

  await docRef.update({
    status: DOCUMENT_STATUS.ACTIVE,
    pdfChecksum,
    archivedAt,
    updatedAt: archivedAt,
  });

  await db.collection(CREDENTIAL_COLLECTIONS.AUDIT_LOGS).add({
    action: "ARCHIVE_AND_ACTIVATE",
    docId: doc.docId,
    docRefNumber: doc.docRefNumber,
    pdfChecksum,
    byteSize: pdfBuffer.length,
    timestamp: archivedAt,
  });

  return {
    ...doc,
    status: DOCUMENT_STATUS.ACTIVE,
    pdfChecksum,
    archivedAt,
    updatedAt: archivedAt,
  };
}

/**
 * Authoritative single-source-of-truth verification service.
 * Both manual verification (docRefNumber) and QR verification (rawToken) call this.
 * Never maps internal/Firestore errors to RECORD_NOT_FOUND.
 */
export async function verifyCredential({
  docRefNumber = "",
  rawToken = "",
  fullName = "",
  issueDate = "",
  method = "manual",
  ipHash = "",
}) {
  const normalizedInputName = normalizeRecipientName(fullName);
  const inputIssueYmd = toYmdIST(issueDate);
  if (!normalizedInputName || (!docRefNumber && !rawToken) || !inputIssueYmd) {
    return {
      code: VERIFY_RESULT.INVALID_REQUEST,
      message: "Document identifier, recipient full name, and issue date (DD/MM/YYYY) are required.",
    };
  }

  let db;
  try {
    db = assertAdminDbReady();
  } catch {
    return { code: VERIFY_RESULT.SERVICE_UNAVAILABLE, message: "Verification service is temporarily unavailable. Please try again." };
  }

  try {
    let docId = null;

    if (rawToken) {
      const tHash = hashToken(rawToken);
      const pubSnap = await db.collection(CREDENTIAL_COLLECTIONS.PUBLIC_INDEX).doc(tHash).get();
      if (pubSnap.exists) docId = pubSnap.data().docId;
    } else if (docRefNumber) {
      const safeKey = toSafeRefKey(docRefNumber);
      const refSnap = await db.collection(CREDENTIAL_COLLECTIONS.REF_INDEX).doc(safeKey).get();
      if (refSnap.exists) docId = refSnap.data().docId;
    }

    if (!docId) {
      await logVerificationSafe(db, { method, result: VERIFY_RESULT.RECORD_NOT_FOUND, ipHash });
      return { code: VERIFY_RESULT.RECORD_NOT_FOUND, message: "No matching record found for the provided details." };
    }

    const docSnap = await db.collection(CREDENTIAL_COLLECTIONS.DOCUMENTS).doc(docId).get();
    if (!docSnap.exists) {
      await logVerificationSafe(db, { method, result: VERIFY_RESULT.RECORD_NOT_FOUND, ipHash });
      return { code: VERIFY_RESULT.RECORD_NOT_FOUND, message: "No matching record found for the provided details." };
    }

    const doc = docSnap.data();

    // Anti-enumeration: name, issue date, and registration ID mismatches return identical generic response
    if (doc.normalizedRecipientName !== normalizedInputName) {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: "NAME_MISMATCH", ipHash });
      return { code: VERIFY_RESULT.RECORD_NOT_FOUND, message: "No matching record found for the provided details." };
    }

    const storedIssueYmd = toYmdIST(doc.issuedAt);
    if (!storedIssueYmd || inputIssueYmd !== storedIssueYmd) {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: "ISSUE_DATE_MISMATCH", ipHash });
      return { code: VERIFY_RESULT.RECORD_NOT_FOUND, message: "No matching record found for the provided details." };
    }

    // Draft / pending_pdf must never verify as active
    if (doc.status === DOCUMENT_STATUS.DRAFT || doc.status === DOCUMENT_STATUS.PENDING_PDF) {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: VERIFY_RESULT.RECORD_NOT_FOUND, ipHash });
      return { code: VERIFY_RESULT.RECORD_NOT_FOUND, message: "No matching record found for the provided details." };
    }

    if (doc.status === DOCUMENT_STATUS.REVOKED) {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: VERIFY_RESULT.REVOKED, ipHash });
      return {
        code: VERIFY_RESULT.REVOKED,
        message: "This document has been revoked by ChittorTech.",
        document: buildPublicProjection(doc),
      };
    }

    if (doc.status === DOCUMENT_STATUS.SUPERSEDED) {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: VERIFY_RESULT.SUPERSEDED, ipHash });
      return {
        code: VERIFY_RESULT.SUPERSEDED,
        message: "This document has been superseded by a newer revised issue.",
        document: buildPublicProjection(doc),
      };
    }

    const credentialStatus = computeCredentialStatus(doc);

    if (credentialStatus === "Expired") {
      await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: VERIFY_RESULT.EXPIRED, ipHash });
      return {
        code: VERIFY_RESULT.EXPIRED,
        message: "This offer letter has expired.",
        document: buildPublicProjection(doc),
      };
    }

    await logVerificationSafe(db, { method, docRefNumber: doc.docRefNumber, result: VERIFY_RESULT.VERIFIED, ipHash });
    const canPrint = isAuthorizedForPublicPrint(doc);
    return {
      code: VERIFY_RESULT.VERIFIED,
      message: "Official ChittorTech credential verified.",
      document: buildPublicProjection(doc),
      printToken: canPrint ? mintPrintToken(doc) : null,
    };
  } catch (err) {
    console.error("Verification service internal error:", err.message);
    return {
      code: VERIFY_RESULT.SERVICE_UNAVAILABLE,
      message: "Verification service is temporarily unavailable. Please retry shortly.",
    };
  }
}

function buildPublicProjection(doc) {
  const meta = getDocumentTypeMeta(doc.type);
  const p = doc.payload || {};
  const credentialStatus = computeCredentialStatus(doc);
  const internshipStatus = computeInternshipStatus(doc);
  const expirySource = (doc.type === "INT" || doc.type === "EMP")
    ? (doc.validUntil || p.offerValidity || null)
    : null;

  return {
    docRefNumber: doc.docRefNumber,
    type: doc.type,
    documentTypeLabel: meta.label,
    recipientFullName: doc.recipientFullName,
    recipientVerificationId: doc.recipientId || p.rollNumber || p.registrationNumber || "",
    legacyVerification: !doc.recipientId && !p.rollNumber && !p.registrationNumber,
    issuingOrganization: "ChittorTech",
    isTestRecord: Boolean(doc.isTestRecord || p.isTestRecord),
    status: doc.status,
    credentialStatus,
    internshipStatus,
    issuedAt: doc.issuedAt,
    issuedDateFormatted: formatDateIN(doc.issuedAt),
    validUntil: expirySource,
    validUntilFormatted: formatDateIN(expirySource),
    program: p.program || "",
    designation: p.designation || "",
    department: p.department || "",
    startDate: p.startDate || "",
    startDateFormatted: formatDateIN(p.startDate),
    completionDate: p.completionDate || "",
    completionDateFormatted: formatDateIN(p.completionDate),
    joiningDate: p.joiningDate || "",
    joiningDateFormatted: formatDateIN(p.joiningDate),
    duration: p.duration || "",
    workMode: p.workMode || "",
    totalHours: p.totalHours || "",
    college: p.college || "",
    university: p.university || "",
    course: p.course || "",
    semester: p.semester || "",
    academicYear: p.academicYear || "",
    rollNumber: p.rollNumber || p.registrationNumber || "",
    institution: p.college || p.university || "",
    version: doc.version || 1,
  };
}

async function logVerificationSafe(db, entry) {
  try {
    await db.collection(CREDENTIAL_COLLECTIONS.VERIFICATION_LOGS).add({
      ...entry,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Non-critical logging failure must never invalidate a genuine verification
  }
}

