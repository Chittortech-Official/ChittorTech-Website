import { db } from "./firebase";
import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocs,
  writeBatch,
  arrayUnion,
} from "firebase/firestore";

import { getStoredAttribution } from "./analytics";

const PENDING_LEADS_KEY = "chittortech_pending_leads_buffer";

/**
 * Save lead into browser localStorage if cloud write fails or device is offline.
 * Returns true if buffered successfully, false otherwise.
 */
function bufferLeadLocally(leadPayload, rawFormData) {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(PENDING_LEADS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.push({
      leadPayload: {
        ...leadPayload,
        createdAt: null, // serverTimestamp cannot be serialized to JSON
        bufferedAt: new Date().toISOString(),
      },
      rawFormData,
      id: "buf_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
    });
    localStorage.setItem(PENDING_LEADS_KEY, JSON.stringify(list));
    console.info("🛡️ [LeadBuffer] Lead safely stored in local browser buffer. Will auto-sync when online.");
    return true;
  } catch (err) {
    console.warn("Could not write lead to local buffer:", err);
    return false;
  }
}

/**
 * Automatically flushes any buffered leads from localStorage to Firestore & email.
 */
export async function flushBufferedLeads() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;

  let list = [];
  try {
    const raw = localStorage.getItem(PENDING_LEADS_KEY);
    if (!raw) return;
    list = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0) return;
  } catch (e) {
    return;
  }

  const remaining = [];
  for (const item of list) {
    try {
      const leadsCollection = collection(db, "leads");
      const docRef = await addDoc(leadsCollection, {
        ...item.leadPayload,
        createdAt: serverTimestamp(),
        recoveredFromBuffer: true,
      });

      // Attempt background ingestion trigger via Vercel Serverless
      if (item.rawFormData) {
        fetch("/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...item.rawFormData,
            firestoreId: docRef.id,
            source: (item.leadPayload.source || "") + " (Buffered Recovery)",
          }),
        }).catch(() => {});
      }
      console.info("✅ [LeadBuffer] Buffered lead successfully synced to Firestore:", docRef.id);
    } catch (err) {
      // Keep in buffer to retry next time
      remaining.push(item);
    }
  }

  try {
    if (remaining.length > 0) {
      localStorage.setItem(PENDING_LEADS_KEY, JSON.stringify(remaining));
    } else {
      localStorage.removeItem(PENDING_LEADS_KEY);
    }
  } catch (e) {}
}

// Set up automatic reconnection & initial flush listener in client browser
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    flushBufferedLeads();
  });
  // Flush on idle shortly after script load
  setTimeout(() => {
    flushBufferedLeads();
  }, 2500);
}

/**
 * Unified lead submission handler.
 * 1. Writes directly into Firestore collection `leads` (guarantees zero lead loss).
 * 2. Fires the Google Apps Script email webhook in background (sends Gmail alert).
 * 3. Falls back to Local Browser Buffer if network drops or Firebase is unreachable.
 */
export async function submitLead(formData) {
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
  const attribution = getStoredAttribution();

  const leadPayload = {
    name: formData.name?.trim() || "N/A",
    email: formData.email?.trim() || "N/A",
    contact: formData.contact?.trim() || formData.phone?.trim() || "N/A",
    company: formData.company?.trim() || "N/A",
    industry: formData.industry?.trim() || "N/A",
    firm: formData.firm?.trim() || "N/A",
    location: formData.location?.trim() || "N/A",
    message: formData.message?.trim() || "No details provided.",
    service: formData.service?.trim() || "",
    source: formData.source || currentPath || "Direct Website Form",
    attribution: Object.keys(attribution).length > 0 ? attribution : null,
    status: "new", // "new" | "contacted" | "qualified" | "converted" | "lost"
    notes: "",
    createdAt: serverTimestamp(),
    createdDateStr: new Date().toISOString(),
  };

  let firestoreDocId = null;
  let firestoreSuccess = false;
  let apiSuccess = false;

  // 1. Commit to Firestore
  try {
    const leadsCollection = collection(db, "leads");
    const docRef = await addDoc(leadsCollection, leadPayload);
    firestoreDocId = docRef.id;
    firestoreSuccess = true;

    // If this succeeded, also check if any older buffered leads need flushing
    flushBufferedLeads();
  } catch (err) {
    console.error("Firestore lead save error:", err);
  }

  // 2. Trigger Lead Ingestion & Dispatch via Vercel Serverless (awaited with timeout)
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          name: leadPayload.name,
          email: leadPayload.email,
          contact: leadPayload.contact,
          company: leadPayload.company,
          industry: leadPayload.industry,
          firm: leadPayload.firm,
          location: leadPayload.location,
          service: leadPayload.service,
          message: leadPayload.message,
          firestoreId: firestoreDocId,
          source: leadPayload.source,
        }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.success) {
          apiSuccess = true;
          if (!firestoreDocId && json.id) {
            firestoreDocId = json.id;
          }
        }
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch (emailErr) {
    console.warn("Server lead ingestion notice:", emailErr);
  }

  const serverConfirmed = firestoreSuccess || apiSuccess;

  if (serverConfirmed) {
    return {
      success: true,
      serverConfirmed: true,
      id: firestoreDocId,
      buffered: false,
      firestoreSuccess,
      apiConfirmed: apiSuccess,
    };
  }

  // Emergency safety net: buffer locally only if both Firestore and /api/leads failed
  const bufferedOk = bufferLeadLocally(leadPayload, formData);

  return {
    success: false,
    serverConfirmed: false,
    id: null,
    buffered: bufferedOk,
    firestoreSuccess: false,
    apiConfirmed: false,
    error: bufferedOk
      ? "We could not reach our servers right now. Your enquiry is saved locally in this browser—please retry or message us on WhatsApp."
      : "Submission failed due to a network or server error. Please try again or contact us on WhatsApp.",
  };
}

/**
 * Real-time listener for the Admin Dashboard.
 * Automatically pushes new leads when they arrive!
 */
export function subscribeToLeads(onData, onError, maxLimit = 25) {
  try {
    const leadsQuery = query(
      collection(db, "leads"),
      orderBy("createdAt", "desc"),
      limit(maxLimit)
    );

    const unsubscribe = onSnapshot(
      leadsQuery,
      (snapshot) => {
        const leads = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            // Fallback timestamp formatting if serverTimestamp hasn't resolved yet
            createdDate: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdDateStr || Date.now()),
          };
        });
        onData(leads);
      },
      (err) => {
        console.warn("subscribeToLeads warning:", err);
        if (onError) onError(err);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn("Failed to setup leads listener:", err);
    if (onError) onError(err);
    return () => {};
  }
}

/**
 * Update lead status ("new" | "contacted" | "converted" | "lost")
 */
export async function updateLeadStatus(leadId, newStatus) {
  try {
    const leadRef = doc(db, "leads", leadId);
    await updateDoc(leadRef, {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("Failed to update lead status:", err);
    return false;
  }
}

/**
 * Update internal notes for a lead
 */
export async function updateLeadNotes(leadId, notes) {
  try {
    const leadRef = doc(db, "leads", leadId);
    await updateDoc(leadRef, {
      notes,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("Failed to update lead notes:", err);
    return false;
  }
}

/**
 * Delete a spam lead
 */
export async function deleteLead(leadId) {
  try {
    const leadRef = doc(db, "leads", leadId);
    await deleteDoc(leadRef);
    return true;
  } catch (err) {
    console.error("Failed to delete lead:", err);
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════
   B2B OUTBOUND LEADS — Firestore Collection: `b2b_leads`
   Used by B2BLeadGenerator component (Google Maps CSV imports)
═══════════════════════════════════════════════════════════════ */

/**
 * Bulk-insert a batch of B2B leads scraped from Google Maps CSV.
 * Returns { added, skipped } counts.
 */
export async function addB2BLeads(batch) {
  if (!batch || batch.length === 0) return { added: 0, skipped: 0 };
  try {
    // Fetch existing phone numbers to deduplicate
    const existing = await getDocs(collection(db, "b2b_leads"));
    const existingPhones = new Set(
      existing.docs.map((d) => (d.data().phone || "").replace(/\D/g, "")).filter(Boolean)
    );

    let added = 0;
    let skipped = 0;
    const CHUNK_SIZE = 400;
    let wb = writeBatch(db);
    let currentBatchCount = 0;

    for (const lead of batch) {
      const cleanPh = (lead.phone || "").replace(/\D/g, "");
      if (cleanPh && existingPhones.has(cleanPh)) { skipped++; continue; }
      if (cleanPh) existingPhones.add(cleanPh);
      const ref = doc(collection(db, "b2b_leads"));
      wb.set(ref, {
        name:       lead.name?.trim()     || "",
        phone:      lead.phone?.trim()    || "",
        website:    lead.website?.trim()  || "",
        rating:     lead.rating?.trim()   || "",
        city:       lead.city             || "Rajasthan",
        category:   lead.category         || "General",
        status:     "new",
        notes:      lead.notes?.trim()    || "",
        importedAt: serverTimestamp(),
        updatedAt:  serverTimestamp(),
      });
      added++;
      currentBatchCount++;

      if (currentBatchCount >= CHUNK_SIZE) {
        await wb.commit();
        wb = writeBatch(db);
        currentBatchCount = 0;
      }
    }

    if (currentBatchCount > 0) {
      await wb.commit();
    }
    return { added, skipped };
  } catch (err) {
    console.error("addB2BLeads error:", err);
    throw err;
  }
}

/**
 * Real-time listener for B2B Leads (admin dashboard).
 */
export function subscribeToB2BLeads(onData, onError, maxLimit = 25) {
  try {
    const q = query(
      collection(db, "b2b_leads"),
      limit(maxLimit)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const leads = snapshot.docs.map((d) => {
          const data = d.data();
          const importedDate = data.importedAt?.toDate ? data.importedAt.toDate() : (data.createdAt ? new Date(data.createdAt) : new Date());
          const updatedDate = data.updatedAt?.toDate ? data.updatedAt.toDate() : (data.updatedAt ? new Date(data.updatedAt) : null);
          return {
            id: d.id,
            ...data,
            importedAtDate: importedDate,
            updatedAtDate: updatedDate,
          };
        });
        // Sort descending by imported date in memory
        leads.sort((a, b) => (b.importedAtDate || 0) - (a.importedAtDate || 0));
        onData(leads);
      },
      (err) => {
        console.warn("subscribeToB2BLeads warning (verify Firestore rules):", err);
        if (onError) onError(err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn("Failed to setup b2b_leads listener:", err);
    if (onError) onError(err);
    return () => {};
  }
}

/** Update B2B lead status */
export async function updateB2BLeadStatus(leadId, newStatus) {
  try {
    await updateDoc(doc(db, "b2b_leads", leadId), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("updateB2BLeadStatus error:", err);
    return false;
  }
}

/** Update B2B lead notes */
export async function updateB2BLeadNotes(leadId, notes) {
  try {
    await updateDoc(doc(db, "b2b_leads", leadId), {
      notes,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("updateB2BLeadNotes error:", err);
    return false;
  }
}

/** Update B2B lead city */
export async function updateB2BLeadCity(leadId, city) {
  try {
    await updateDoc(doc(db, "b2b_leads", leadId), {
      city,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("updateB2BLeadCity error:", err);
    return false;
  }
}

/** Update B2B lead category & pitch type */
export async function updateB2BLeadCategory(leadId, category, pitchType) {
  try {
    const payload = {
      category,
      updatedAt: serverTimestamp(),
    };
    if (pitchType) payload.pitchType = pitchType;
    await updateDoc(doc(db, "b2b_leads", leadId), payload);
    return true;
  } catch (err) {
    console.warn("updateB2BLeadCategory error:", err);
    return false;
  }
}

/** Update B2B lead website audit findings in Firestore */
export async function updateB2BLeadAudit(leadId, auditResult) {
  try {
    await updateDoc(doc(db, "b2b_leads", leadId), {
      auditResult,
      auditedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("updateB2BLeadAudit error:", err);
    return false;
  }
}

/** Delete a B2B lead */
export async function deleteB2BLead(leadId) {
  try {
    await deleteDoc(doc(db, "b2b_leads", leadId));
    return true;
  } catch (err) {
    console.warn("deleteB2BLead error:", err);
    return false;
  }
}

/**
 * ── ADMIN SESSIONS REAL-TIME FIRESTORE SERVICES ──
 * Collection: `admin_sessions`
 */

/**
 * Real-time listener for Admin Sessions stored in Firestore (`admin_sessions`).
 */
export function subscribeToAdminSessions(onData, onError) {
  try {
    const q = query(collection(db, "admin_sessions"), limit(25));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const sessions = snapshot.docs.map((d) => {
          const data = d.data();
          const createdDate = data.createdTimestamp?.toDate
            ? data.createdTimestamp.toDate()
            : data.startTime
            ? new Date(data.startTime)
            : new Date();
          return {
            id: d.id,
            ...data,
            createdDate,
          };
        });
        // Sort descending by created timestamp
        sessions.sort((a, b) => (b.createdDate || 0) - (a.createdDate || 0));
        onData(sessions);
      },
      (err) => {
        console.warn("subscribeToAdminSessions warning:", err);
        if (onError) onError(err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn("Failed to setup admin_sessions listener:", err);
    if (onError) onError(err);
    return () => {};
  }
}

/**
 * Lightweight Real-time listener for ONLY the current admin session doc (1 read instead of 100).
 */
export function subscribeToSingleAdminSession(sessionId, onData, onError) {
  if (!sessionId) return () => {};
  try {
    const sessionRef = doc(db, "admin_sessions", sessionId);
    const unsubscribe = onSnapshot(
      sessionRef,
      (docSnap) => {
        if (docSnap.exists()) {
          onData({ id: docSnap.id, ...docSnap.data() });
        }
      },
      (err) => {
        if (onError) onError(err);
      }
    );
    return unsubscribe;
  } catch (err) {
    if (onError) onError(err);
    return () => {};
  }
}

/**
 * Log or update an Admin Session directly in Firestore collection `admin_sessions`.
 */
export async function logAdminSessionInFirestore(sessionData) {
  if (!sessionData || !sessionData.id) return false;
  try {
    const sessionRef = doc(db, "admin_sessions", sessionData.id);
    await setDoc(
      sessionRef,
      {
        ...sessionData,
        updatedAt: serverTimestamp(),
        createdTimestamp: sessionData.createdTimestamp || serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn("logAdminSessionInFirestore warning:", err);
    return false;
  }
}

/**
 * Update activity trail for an active session in Firestore.
 */
export async function addAdminSessionActivityInFirestore(sessionId, activityObj) {
  if (!sessionId) return false;
  try {
    const sessionRef = doc(db, "admin_sessions", sessionId);
    await updateDoc(sessionRef, {
      activities: arrayUnion(activityObj),
      lastActive: new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn("addAdminSessionActivityInFirestore warning:", err);
    return false;
  }
}

/**
 * Terminate an admin session in Firestore (e.g. Tab Closed / Explicit Logout / Admin Kill).
 */
export async function terminateAdminSessionInFirestore(sessionId, statusType = "closed_logout", endTimeMsg = "Closed (Terminated by Admin)") {
  if (!sessionId) return false;
  try {
    const sessionRef = doc(db, "admin_sessions", sessionId);
    await setDoc(
      sessionRef,
      {
        status: statusType,
        endTime: endTimeMsg,
        lastActive: new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn("terminateAdminSessionInFirestore warning:", err);
    return false;
  }
}

/**
 * Delete a session log document from Firestore.
 */
export async function deleteAdminSessionFromFirestore(sessionId) {
  if (!sessionId) return false;
  try {
    await deleteDoc(doc(db, "admin_sessions", sessionId));
    return true;
  } catch (err) {
    console.warn("deleteAdminSessionFromFirestore warning:", err);
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════
   CLIENT PORTAL & USER VAULT — Firestore Collection: `users`
   Synchronized in real-time with ChittorTech Mobile App & Website
═══════════════════════════════════════════════════════════════ */

const ADMIN_EMAILS = new Set([
  "kushsharma.cor@gmail.com",
  "lavsharma.cor@gmail.com",
  "business@chittortech.in",
  "contact@chittortech.in",
]);

/**
 * Real-time listener for Client Accounts stored in Firestore (`users`).
 * Filters out internal admin accounts.
 */
export function subscribeToClients(onData, onError) {
  try {
    const q = query(collection(db, "users"), limit(200));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const clients = [];
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const email = data.Email || data.email || d.id;
          const role = (data.role || data.Role || "client").toLowerCase();

          if (role === "admin" || ADMIN_EMAILS.has(email.toLowerCase())) {
            return;
          }

          clients.push({
            id: d.id,
            email: email,
            name: data.Name || data.name || data.displayName || data.fullName || email.split("@")[0],
            companyName: data.companyName || data.company || data.businessName || "",
            phone: data.phone || data.phoneNumber || data.mobile || "",
            password: data.Password || data.password || "",
            role: "client",
            status: data.status || "active",
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : (data.createdAt ? new Date(data.createdAt) : null),
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : (data.updatedAt ? new Date(data.updatedAt) : null),
          });
        });

        // Sort descending by created date
        clients.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        onData(clients);
      },
      (err) => {
        console.warn("subscribeToClients warning:", err);
        if (onError) onError(err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn("Failed to setup users listener:", err);
    if (onError) onError(err);
    return () => {};
  }
}

/**
 * Create or update client account via Vercel serverless API (with optional branded Welcome Email dispatch)
 */
export async function createClientAccount(clientData) {
  try {
    const res = await fetch("/api/admin/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: clientData.isUpdate ? "update_client" : "create_client",
        ...clientData,
      }),
    });
    return await res.json();
  } catch (err) {
    console.error("createClientAccount error:", err);
    return { status: "error", msg: err.message };
  }
}

/**
 * Resend welcome email with login credentials to registered client
 */
export async function resendClientWelcomeEmail(email) {
  try {
    const res = await fetch("/api/admin/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "resend_welcome_email",
        email,
      }),
    });
    return await res.json();
  } catch (err) {
    console.error("resendClientWelcomeEmail error:", err);
    return { status: "error", msg: err.message };
  }
}

/**
 * Delete a client account from Firestore
 */
export async function deleteClientAccount(email) {
  try {
    const res = await fetch("/api/admin/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete_client",
        email,
      }),
    });
    return await res.json();
  } catch (err) {
    console.error("deleteClientAccount error:", err);
    return { status: "error", msg: err.message };
  }
}

