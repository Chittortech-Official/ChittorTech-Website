/**
 * ChittorTech — Administration & Credential Management Configuration
 * Shared constants, extensible document types, deterministic normalization,
 * and Firestore-compatible reference index key helpers.
 */

export const CREDENTIAL_COLLECTIONS = {
  RECIPIENTS: "cred_recipients",
  DOCUMENTS: "cred_documents",
  DOCUMENT_FILES: "cred_document_files",
  PUBLIC_INDEX: "cred_public_index",
  REF_INDEX: "cred_ref_index",
  COUNTERS: "cred_counters",
  IDEMPOTENCY: "cred_idempotency",
  TEMPLATES: "cred_templates",
  SETTINGS: "cred_settings",
  VERIFICATION_LOGS: "cred_verification_logs",
  AUDIT_LOGS: "cred_audit_logs",
  EMAIL_LOGS: "cred_email_logs",
  RATE_LIMITS: "cred_rate_limits",
};

export const DOCUMENT_TYPES = [
  {
    code: "INT",
    label: "Internship Offer Letter",
    layout: "portrait",
    category: "Offer Letter",
    prefix: "INT",
    description: "Official offer letter for selected interns detailing role, stipend, duration, and joining terms.",
  },
  {
    code: "ICC",
    label: "Internship Completion Certificate",
    layout: "landscape",
    category: "Certificate",
    prefix: "ICC",
    description: "Official completion certificate verifying internship program, hours, dates, and recipient academic details.",
  },
  {
    code: "EMP",
    label: "Employment / Placement Offer Letter",
    layout: "portrait",
    category: "Offer Letter",
    prefix: "EMP",
    description: "Official employment or placement offer letter with designation, compensation, department, and terms.",
  },
  {
    code: "CCC",
    label: "Course Completion Certificate",
    layout: "landscape",
    category: "Certificate",
    prefix: "CCC",
    description: "Certificate confirming successful completion of a structured training or technical course.",
  },
  {
    code: "CERT",
    label: "General Certificate",
    layout: "landscape",
    category: "Certificate",
    prefix: "CERT",
    description: "General appreciation, participation, or official recognition certificate issued by ChittorTech.",
  },
];

// Extensible future types (registered for architecture readiness, not yet active by default)
export const FUTURE_DOCUMENT_TYPES = [
  "EXP", // Experience Certificate
  "LOR", // Recommendation Letter
  "APP", // Appointment Letter
  "REL", // Relieving Letter
  "APC", // Appreciation Certificate
  "TRN", // Training Certificate
];

export const DOCUMENT_STATUS = {
  DRAFT: "draft",
  PENDING_PDF: "pending_pdf",
  ACTIVE: "active",
  REVOKED: "revoked",
  EXPIRED: "expired",
  SUPERSEDED: "superseded",
};

export const VERIFY_RESULT = {
  VERIFIED: "VERIFIED",
  RECORD_NOT_FOUND: "RECORD_NOT_FOUND",
  REVOKED: "REVOKED",
  EXPIRED: "EXPIRED",
  SUPERSEDED: "SUPERSEDED",
  INVALID_REQUEST: "INVALID_REQUEST",
  RATE_LIMITED: "RATE_LIMITED",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
};

export const RECIPIENT_CATEGORIES = [
  "Intern",
  "Student",
  "Employee",
  "Trainee",
  "Partner / Guest",
];

/**
 * Deterministic recipient name normalization used identically at issuance & verification.
 * Case-insensitive, NFKC Unicode normalization, trimmed, collapsed repeated spaces.
 * No fuzzy matching.
 */
export function normalizeRecipientName(raw = "") {
  return String(raw)
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Deterministic normalization for Recipient Registration / Verification IDs.
 */
export function normalizeVerificationId(raw = "") {
  return String(raw)
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase();
}

/**
 * Convert a human-readable document reference number (e.g., "CT/ICC/2026/0001")
 * into a Firestore-safe document ID key ("CT_ICC_2026_0001").
 */
export function toSafeRefKey(docRefNumber = "") {
  return String(docRefNumber)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function getDocumentTypeMeta(code) {
  return DOCUMENT_TYPES.find((d) => d.code === code) || DOCUMENT_TYPES[0];
}

export function getVerificationBaseUrl() {
  const configured = (process.env.NEXT_PUBLIC_VERIFICATION_URL || "").trim();
  if (!configured || configured.includes("localhost") || configured.includes("127.0.0.1")) {
    return "https://verify.chittortech.in";
  }
  return configured.replace(/\/$/, "");
}

/**
 * Format an ISO timestamp, YYYY-MM-DD, or DD/MM/YYYY string into DD/MM/YYYY (Asia/Kolkata).
 */
export function formatDateIN(input) {
  if (!input) return "";
  const raw = String(input).trim();
  if (!raw) return "";
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
  const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/**
 * Return today's YYYY-MM-DD date in Asia/Kolkata timezone.
 */
export function getTodayYmdIST(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Normalize YYYY-MM-DD or DD/MM/YYYY or ISO string to YYYY-MM-DD (Asia/Kolkata) for date-only comparison.
 */
export function toYmdIST(input) {
  if (!input) return "";
  const raw = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dmy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  return getTodayYmdIST(d);
}

/**
 * Compute independent Internship Status (Upcoming, Ongoing, Completed, Terminated).
 * Only applicable for Internship documents (ICC, INT).
 */
export function computeInternshipStatus(doc, now = new Date()) {
  if (!doc || (doc.type !== "ICC" && doc.type !== "INT")) return "";
  const explicit = doc.payload?.internshipStatus;
  if (explicit === "Terminated") return "Terminated";
  const today = getTodayYmdIST(now);
  const startYmd = toYmdIST(doc.payload?.startDate);
  const endYmd = toYmdIST(doc.payload?.completionDate);

  if (doc.type === "ICC") {
    if (!endYmd || endYmd <= today) return "Completed";
    if (startYmd && today >= startYmd) return "Ongoing";
    return "Upcoming";
  }

  // INT (Internship Offer Letter)
  if (explicit && ["Upcoming", "Ongoing", "Completed", "Terminated"].includes(explicit)) {
    return explicit;
  }
  if (endYmd && today > endYmd) return "Completed";
  if (startYmd && today >= startYmd) return "Ongoing";
  if (startYmd && today < startYmd) return "Upcoming";
  return "";
}

/**
 * Compute independent Credential Status (Pending, Valid, Revoked, Expired, Superseded).
 * Completion certificates (ICC, CCC, CERT) do NOT auto-expire when internship end date passes.
 * Offer letters (INT, EMP) expire based on explicit offer validity / validUntil.
 */
export function computeCredentialStatus(doc, now = new Date()) {
  if (!doc) return "Pending";
  if (doc.status === DOCUMENT_STATUS.REVOKED) return "Revoked";
  if (doc.status === DOCUMENT_STATUS.SUPERSEDED) return "Superseded";
  if (doc.status === DOCUMENT_STATUS.DRAFT || doc.status === DOCUMENT_STATUS.PENDING_PDF) return "Pending";
  if (doc.status === DOCUMENT_STATUS.EXPIRED) return "Expired";

  const isOffer = doc.type === "INT" || doc.type === "EMP";
  if (isOffer) {
    const expirySource = doc.validUntil || doc.payload?.offerValidity;
    const expiryYmd = toYmdIST(expirySource);
    if (expiryYmd && expiryYmd < getTodayYmdIST(now)) {
      return "Expired";
    }
  }
  return "Valid";
}

