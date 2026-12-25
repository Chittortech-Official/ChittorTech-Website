"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  DOCUMENT_TYPES,
  RECIPIENT_CATEGORIES,
  formatDateIN,
  getTodayYmdIST,
  toYmdIST,
  computeCredentialStatus,
  computeInternshipStatus,
} from "@/lib/credentialConfig";
import { getCsrfHeaders } from "@/lib/adminClient";

function getAdminHeaders() {
  return getCsrfHeaders();
}

const CARD_STYLE = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "20px",
  boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
};

const INPUT_STYLE = {
  width: "100%",
  padding: "9px 12px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "0.84rem",
  color: "#0f172a",
  background: "#ffffff",
  outline: "none",
};

const LABEL_STYLE = {
  display: "block",
  fontSize: "0.75rem",
  fontWeight: 700,
  color: "#475569",
  marginBottom: "5px",
};

function triggerPdfDownload(blob, docRefNumber) {
  const safeRef = String(docRefNumber || "document")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = `ChittorTech_${safeRef}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export default function AdministrationHub() {
  const [subTab, setSubTab] = useState("overview");
  const [health, setHealth] = useState(null);
  const [recipients, setRecipients] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [settings, setSettings] = useState({
    signatoryName: "",
    signatoryDesignation: "",
    organizationName: "ChittorTech",
    disclaimer: "",
  });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [reinstateTarget, setReinstateTarget] = useState(null);
  const [reinstateReason, setReinstateReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [docForm, setDocForm] = useState({
    type: "ICC",
    recipientId: "",
    recipientFullName: "",
    recipientEmail: "",
    program: "",
    startDate: "",
    completionDate: "",
    totalHours: "",
    college: "",
    university: "",
    course: "",
    semester: "",
    academicYear: "",
    rollNumber: "",
    registrationNumber: "",
    designation: "",
    department: "",
    joiningDate: "",
    duration: "",
    workMode: "Remote",
    compensation: "",
    offerValidity: "",
    terms: "",
  });

  const [recForm, setRecForm] = useState({
    fullName: "",
    email: "",
    mobile: "",
    category: "Intern",
    college: "",
    university: "",
    course: "",
    semester: "",
    academicYear: "",
    rollNumber: "",
    registrationNumber: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAdminHeaders();
      const [hRes, rRes, dRes, sRes] = await Promise.all([
        fetch("/api/admin/credentials/health", { headers }).then((r) => r.json()).catch(() => null),
        fetch("/api/admin/credentials/recipients", { headers }).then((r) => r.json()).catch(() => null),
        fetch("/api/admin/credentials/documents", { headers }).then((r) => r.json()).catch(() => null),
        fetch("/api/admin/credentials/settings", { headers }).then((r) => r.json()).catch(() => null),
      ]);
      if (hRes) setHealth(hRes);
      if (rRes?.recipients) setRecipients(rRes.recipients);
      if (dRes?.documents) setDocuments(dRes.documents);
      if (sRes?.settings) setSettings(sRes.settings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/credentials/settings", {
        method: "PATCH",
        headers: getAdminHeaders(),
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      setNotice(
        json.success
          ? { type: "success", msg: "Signatory and organization settings saved." }
          : { type: "danger", msg: json.error || "Failed to save settings." }
      );
    } catch (err) {
      setNotice({ type: "danger", msg: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRecipient = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/credentials/recipients", {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(recForm),
      });
      const json = await res.json();
      if (json.success) {
        setNotice({ type: "success", msg: `Recipient registered: ${json.recipient.recipientId}` });
        setRecForm({ fullName: "", email: "", mobile: "", category: "Intern", college: "", university: "", course: "", semester: "", academicYear: "", rollNumber: "", registrationNumber: "" });
        loadAll();
      } else {
        setNotice({ type: "danger", msg: json.error || "Could not register recipient." });
      }
    } catch (err) {
      setNotice({ type: "danger", msg: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueDocument = async (e) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);

    const startYmd = toYmdIST(docForm.startDate);
    const completionYmd = toYmdIST(docForm.completionDate);
    if (startYmd && completionYmd && completionYmd < startYmd) {
      setNotice({ type: "danger", msg: "Completion date cannot be earlier than start date." });
      return;
    }
    if (docForm.type === "ICC" && completionYmd && completionYmd > getTodayYmdIST()) {
      setNotice({
        type: "danger",
        msg: "Internship Completion Certificate can only be issued on or after the internship completion date.",
      });
      return;
    }

    setBusy(true);
    try {
      const idempotencyKey = crypto.randomUUID ? crypto.randomUUID() : `idem_${Date.now()}`;
      const res = await fetch("/api/admin/credentials/documents", {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify({
          type: docForm.type,
          recipientId: docForm.recipientId,
          recipientFullName: docForm.recipientFullName,
          recipientEmail: docForm.recipientEmail,
          idempotencyKey,
          payload: {
            program: docForm.program,
            startDate: docForm.startDate,
            completionDate: docForm.completionDate,
            totalHours: docForm.totalHours,
            college: docForm.college,
            university: docForm.university,
            course: docForm.course,
            semester: docForm.semester,
            academicYear: docForm.academicYear,
            rollNumber: docForm.rollNumber,
            registrationNumber: docForm.registrationNumber,
            designation: docForm.designation,
            department: docForm.department,
            joiningDate: docForm.joiningDate,
            duration: docForm.duration,
            workMode: docForm.workMode,
            compensation: docForm.compensation,
            offerValidity: docForm.offerValidity,
            terms: docForm.terms,
          },
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setNotice({ type: "danger", msg: json.error || "Document issuance failed." });
        return;
      }

      const issuedDoc = json.document;
      const pdfRes = await fetch(`/api/admin/credentials/documents/${issuedDoc.docId}/pdf`, {
        headers: getAdminHeaders(),
      });
      if (pdfRes.ok) {
        const blob = await pdfRes.blob();
        triggerPdfDownload(blob, issuedDoc.docRefNumber);
        setNotice({ type: "success", msg: `Official document ${issuedDoc.docRefNumber} issued, archived, and PDF downloaded.` });
      } else {
        setNotice({ type: "success", msg: `Official document ${issuedDoc.docRefNumber} issued and archived on server.` });
      }
      loadAll();
    } catch (err) {
      setNotice({ type: "danger", msg: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (docId, status, extra = {}) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/credentials/documents/${docId}`, {
        method: "PATCH",
        headers: getAdminHeaders(),
        body: JSON.stringify({ status, ...extra }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setNotice({ type: "danger", msg: json?.error || "Status update failed." });
        return false;
      }
      await loadAll();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReinstate = async (e) => {
    e.preventDefault();
    if (!reinstateTarget) return;
    const reason = reinstateReason.trim();
    if (!reason) {
      setNotice({ type: "danger", msg: "Please enter a reinstatement reason." });
      return;
    }
    const ok = await handleStatusChange(reinstateTarget.id || reinstateTarget.docId, "active", {
      reinstatementReason: reason,
    });
    if (ok) {
      setNotice({
        type: "success",
        msg: `Credential ${reinstateTarget.docRefNumber} has been reinstated to Valid.`,
      });
      setReinstateTarget(null);
      setReinstateReason("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const id = deleteTarget.id || deleteTarget.docId;
      const res = await fetch(`/api/admin/credentials/documents/${id}`, {
        method: "DELETE",
        headers: getAdminHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setNotice({ type: "danger", msg: json?.error || "Permanent deletion failed." });
        return;
      }
      setNotice({
        type: "success",
        msg: `Revoked credential ${deleteTarget.docRefNumber} has been permanently deleted.`,
      });
      setDeleteTarget(null);
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async (doc) => {
    setNotice(null);
    const id = doc.id || doc.docId;
    const res = await fetch(`/api/admin/credentials/documents/${id}/pdf`, {
      headers: getAdminHeaders(),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      setNotice({
        type: "warning",
        msg: errJson?.error || "Original archived PDF is not available for this legacy document.",
      });
      return;
    }
    const blob = await res.blob();
    triggerPdfDownload(blob, doc.docRefNumber);
  };

  const navItems = [
    { id: "overview", label: "Overview", icon: "fa-chart-simple" },
    { id: "create", label: "Create Document", icon: "fa-file-circle-plus" },
    { id: "issued", label: "Issued Documents", icon: "fa-file-signature" },
    { id: "recipients", label: "Recipients", icon: "fa-user-graduate" },
    { id: "history", label: "Verification History", icon: "fa-clock-rotate-left" },
  ];

  const isOffer = docForm.type === "INT" || docForm.type === "EMP";
  const activeCount = documents.filter((d) => d.status === "active").length;
  const pendingCount = documents.filter((d) => d.status === "pending_pdf" || d.status === "draft").length;

  return (
    <div style={{ fontFamily: "'Plus Jakarta Sans', Inter, sans-serif", color: "#0f172a" }}>
      {/* Header Row */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "18px" }}>
        <div>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#0f172a" }}>
            Administration
          </h2>
          <p style={{ fontSize: "0.8rem", color: "#64748b", margin: "2px 0 0" }}>
            Manage official certificates, offer letters, recipients, and credential verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: "#ffffff",
            color: "#334155",
            fontSize: "0.8rem",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          <i className={`fa-solid fa-rotate ${loading ? "fa-spin" : ""}`}></i>
          <span>Refresh</span>
        </button>
      </div>

      {/* Sub-navigation Bar matching Admin Console */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", background: "#f1f5f9", padding: "5px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
        {navItems.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "7px 14px",
                borderRadius: "7px",
                border: "none",
                background: active ? "#ffffff" : "transparent",
                color: active ? "#2563eb" : "#475569",
                fontWeight: active ? 700 : 600,
                fontSize: "0.8rem",
                cursor: "pointer",
                boxShadow: active ? "0 1px 2px rgba(15,23,42,0.08)" : "none",
              }}
            >
              <i className={`fa-solid ${t.icon}`} style={{ fontSize: "0.75rem" }}></i>
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          style={{
            padding: "11px 16px",
            borderRadius: "8px",
            marginBottom: "18px",
            fontSize: "0.82rem",
            fontWeight: 600,
            background: notice.type === "success" ? "#f0fdf4" : notice.type === "warning" ? "#fffbeb" : "#fef2f2",
            border: `1px solid ${notice.type === "success" ? "#bbf7d0" : notice.type === "warning" ? "#fde68a" : "#fecaca"}`,
            color: notice.type === "success" ? "#166534" : notice.type === "warning" ? "#92400e" : "#991b1b",
          }}
        >
          {notice.msg}
        </div>
      )}

      {subTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
            {[
              { label: "Issued Documents", value: documents.length, icon: "fa-file-signature", color: "#2563eb", bg: "#eff6ff" },
              { label: "Active Credentials", value: activeCount, icon: "fa-circle-check", color: "#059669", bg: "#ecfdf5" },
              { label: "Pending Documents", value: pendingCount, icon: "fa-hourglass-half", color: "#d97706", bg: "#fffbeb" },
              { label: "Recipients", value: recipients.length, icon: "fa-user-graduate", color: "#4f46e5", bg: "#eef2ff" },
            ].map((stat) => (
              <div key={stat.label} style={{ ...CARD_STYLE, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748b" }}>{stat.label}</div>
                  <div style={{ fontSize: "1.65rem", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>{stat.value}</div>
                </div>
                <div style={{ width: "42px", height: "42px", borderRadius: "10px", background: stat.bg, color: stat.color, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <i className={`fa-solid ${stat.icon}`} style={{ fontSize: "1.05rem" }}></i>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "14px" }}>
            <div style={CARD_STYLE}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "12px" }}>Quick Actions</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <button type="button" onClick={() => setSubTab("create")} style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#2563eb", color: "#ffffff", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}>
                  <i className="fa-solid fa-plus me-1"></i> Create Document
                </button>
                <button type="button" onClick={() => setSubTab("recipients")} style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#334155", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}>
                  <i className="fa-solid fa-user-plus me-1"></i> Add Recipient
                </button>
              </div>
            </div>

            <div style={CARD_STYLE}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "8px" }}>System Health</h3>
              {health ? (
                <div style={{ fontSize: "0.82rem", color: "#334155", display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ display: "inline-block", padding: "3px 9px", borderRadius: "999px", fontSize: "0.7rem", fontWeight: 800, background: health.ok ? "#dcfce7" : "#fee2e2", color: health.ok ? "#166534" : "#991b1b" }}>
                    {health.ok ? "OPERATIONAL" : "UNAVAILABLE"}
                  </span>
                  <span>Database latency: <strong>{health.latencyMs}ms</strong></span>
                </div>
              ) : (
                <div style={{ fontSize: "0.82rem", color: "#64748b" }}>Status pending authorization.</div>
              )}
            </div>
          </div>

          <div style={CARD_STYLE}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "12px" }}>Recently Issued Documents</h3>
            {documents.length === 0 ? (
              <div style={{ fontSize: "0.82rem", color: "#64748b", padding: "12px 0" }}>No documents have been issued yet.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b" }}>
                      <th style={{ padding: "8px" }}>Reference No</th>
                      <th style={{ padding: "8px" }}>Recipient</th>
                      <th style={{ padding: "8px" }}>Type</th>
                      <th style={{ padding: "8px" }}>Status</th>
                      <th style={{ padding: "8px" }}>Issued</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.slice(0, 5).map((d) => (
                      <tr key={d.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 8px", fontWeight: 700 }}>{d.docRefNumber}</td>
                        <td style={{ padding: "10px 8px" }}>{d.recipientFullName}</td>
                        <td style={{ padding: "10px 8px" }}>{d.type}</td>
                        <td style={{ padding: "10px 8px" }}>{computeCredentialStatus(d)}</td>
                        <td style={{ padding: "10px 8px" }}>{formatDateIN(d.issuedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "create" && (
        <form onSubmit={handleIssueDocument} style={{ ...CARD_STYLE }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "16px" }}>Create &amp; Issue Document</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
            <div>
              <label style={LABEL_STYLE}>Document Type</label>
              <select style={INPUT_STYLE} value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}>
                {DOCUMENT_TYPES.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label style={LABEL_STYLE}>Recipient Full Name *</label>
              <input style={INPUT_STYLE} required value={docForm.recipientFullName} onChange={(e) => setDocForm({ ...docForm, recipientFullName: e.target.value })} />
            </div>
            <div>
              <label style={LABEL_STYLE}>Recipient Email</label>
              <input type="email" style={INPUT_STYLE} value={docForm.recipientEmail} onChange={(e) => setDocForm({ ...docForm, recipientEmail: e.target.value })} />
            </div>

            {isOffer ? (
              <>
                <div><label style={LABEL_STYLE}>Designation</label><input style={INPUT_STYLE} value={docForm.designation} onChange={(e) => setDocForm({ ...docForm, designation: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Department</label><input style={INPUT_STYLE} value={docForm.department} onChange={(e) => setDocForm({ ...docForm, department: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Joining Date</label><input type="date" style={INPUT_STYLE} value={docForm.joiningDate} onChange={(e) => setDocForm({ ...docForm, joiningDate: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Duration</label><input style={INPUT_STYLE} value={docForm.duration} onChange={(e) => setDocForm({ ...docForm, duration: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Work Mode</label><input style={INPUT_STYLE} value={docForm.workMode} onChange={(e) => setDocForm({ ...docForm, workMode: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Stipend / Compensation</label><input style={INPUT_STYLE} value={docForm.compensation} onChange={(e) => setDocForm({ ...docForm, compensation: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Offer Valid Until</label><input type="date" style={INPUT_STYLE} value={docForm.offerValidity} onChange={(e) => setDocForm({ ...docForm, offerValidity: e.target.value })} /></div>
                <div style={{ gridColumn: "1 / -1" }}><label style={LABEL_STYLE}>Terms &amp; Conditions</label><textarea rows={2} style={INPUT_STYLE} value={docForm.terms} onChange={(e) => setDocForm({ ...docForm, terms: e.target.value })} /></div>
              </>
            ) : (
              <>
                <div><label style={LABEL_STYLE}>Program / Specialization</label><input style={INPUT_STYLE} value={docForm.program} onChange={(e) => setDocForm({ ...docForm, program: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Start Date</label><input type="date" style={INPUT_STYLE} value={docForm.startDate} onChange={(e) => setDocForm({ ...docForm, startDate: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Completion Date</label><input type="date" style={INPUT_STYLE} value={docForm.completionDate} onChange={(e) => setDocForm({ ...docForm, completionDate: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Total Hours</label><input style={INPUT_STYLE} value={docForm.totalHours} onChange={(e) => setDocForm({ ...docForm, totalHours: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>College / Institution</label><input style={INPUT_STYLE} value={docForm.college} onChange={(e) => setDocForm({ ...docForm, college: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>University</label><input style={INPUT_STYLE} value={docForm.university} onChange={(e) => setDocForm({ ...docForm, university: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Academic Course</label><input style={INPUT_STYLE} value={docForm.course} onChange={(e) => setDocForm({ ...docForm, course: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Semester</label><input style={INPUT_STYLE} value={docForm.semester} onChange={(e) => setDocForm({ ...docForm, semester: e.target.value })} /></div>
                <div><label style={LABEL_STYLE}>Roll / Registration Number</label><input style={INPUT_STYLE} value={docForm.rollNumber} onChange={(e) => setDocForm({ ...docForm, rollNumber: e.target.value })} /></div>
              </>
            )}
          </div>

          <div style={{ marginTop: "20px" }}>
            <button type="submit" disabled={busy} style={{ padding: "10px 20px", borderRadius: "8px", border: "none", background: "#2563eb", color: "#ffffff", fontSize: "0.84rem", fontWeight: 700, cursor: "pointer" }}>
              {busy ? "Issuing..." : "Issue Official Document & Download PDF"}
            </button>
          </div>
        </form>
      )}

      {subTab === "issued" && (
        <div style={{ ...CARD_STYLE, overflowX: "auto" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 800, marginBottom: "14px" }}>Issued Documents</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b" }}>
                <th style={{ padding: "8px" }}>Reference No</th>
                <th style={{ padding: "8px" }}>Type</th>
                <th style={{ padding: "8px" }}>Recipient</th>
                <th style={{ padding: "8px" }}>Credential Status</th>
                <th style={{ padding: "8px" }}>Internship Status</th>
                <th style={{ padding: "8px" }}>Issued</th>
                <th style={{ padding: "8px" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {documents.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: "center", color: "#64748b", padding: "24px" }}>No documents issued yet.</td></tr>
              ) : documents.map((d) => {
                const credStatus = computeCredentialStatus(d);
                const internStatus = computeInternshipStatus(d);
                return (
                <tr key={d.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "10px 8px", fontWeight: 700 }}>{d.docRefNumber}</td>
                  <td style={{ padding: "10px 8px" }}>{d.type}</td>
                  <td style={{ padding: "10px 8px" }}>{d.recipientFullName}</td>
                  <td style={{ padding: "10px 8px" }}>
                    <span style={{ padding: "3px 8px", borderRadius: "999px", fontSize: "0.7rem", fontWeight: 700, background: credStatus === "Valid" ? "#dcfce7" : credStatus === "Revoked" ? "#fee2e2" : "#f1f5f9", color: credStatus === "Valid" ? "#166534" : credStatus === "Revoked" ? "#991b1b" : "#475569" }}>
                      {credStatus}
                    </span>
                  </td>
                  <td style={{ padding: "10px 8px" }}>{internStatus || "—"}</td>
                  <td style={{ padding: "10px 8px" }}>{formatDateIN(d.issuedAt)}</td>
                  <td style={{ padding: "10px 8px", display: "flex", gap: "6px" }}>
                    <button type="button" onClick={() => handleDownloadPdf(d)} style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "0.74rem", fontWeight: 700, cursor: "pointer" }}>PDF</button>
                    {d.verificationUrl && (
                      <button type="button" onClick={() => navigator.clipboard?.writeText(d.verificationUrl)} style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", fontSize: "0.74rem", fontWeight: 700, cursor: "pointer" }}>Copy Link</button>
                    )}
                    {d.status === "active" && (
                      <button type="button" onClick={() => handleStatusChange(d.id, "revoked")} style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#991b1b", fontSize: "0.74rem", fontWeight: 700, cursor: "pointer" }}>Revoke</button>
                    )}
                    {d.status === "revoked" && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReinstateTarget(d);
                            setReinstateReason("");
                          }}
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #bbf7d0", background: "#f0fdf4", color: "#166534", fontSize: "0.74rem", fontWeight: 700, cursor: "pointer" }}
                        >
                          Reinstate
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(d)}
                          style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "0.74rem", fontWeight: 700, cursor: "pointer" }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {subTab === "recipients" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px" }}>
          <form onSubmit={handleCreateRecipient} style={{ ...CARD_STYLE, display: "flex", flexDirection: "column", gap: "10px" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "4px" }}>Register Recipient</h3>
            <input style={INPUT_STYLE} placeholder="Full Name *" required value={recForm.fullName} onChange={(e) => setRecForm({ ...recForm, fullName: e.target.value })} />
            <input type="email" style={INPUT_STYLE} placeholder="Email *" required value={recForm.email} onChange={(e) => setRecForm({ ...recForm, email: e.target.value })} />
            <input style={INPUT_STYLE} placeholder="Mobile (optional)" value={recForm.mobile} onChange={(e) => setRecForm({ ...recForm, mobile: e.target.value })} />
            <select style={INPUT_STYLE} value={recForm.category} onChange={(e) => setRecForm({ ...recForm, category: e.target.value })}>
              {RECIPIENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input style={INPUT_STYLE} placeholder="College / Institution" value={recForm.college} onChange={(e) => setRecForm({ ...recForm, college: e.target.value })} />
            <input style={INPUT_STYLE} placeholder="University" value={recForm.university} onChange={(e) => setRecForm({ ...recForm, university: e.target.value })} />
            <button type="submit" disabled={busy} style={{ padding: "9px 16px", borderRadius: "8px", border: "none", background: "#2563eb", color: "#fff", fontSize: "0.82rem", fontWeight: 700, cursor: "pointer", marginTop: "6px" }}>
              Add Recipient
            </button>
          </form>

          <div style={{ ...CARD_STYLE, overflowX: "auto" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "12px" }}>Directory</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead><tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b" }}><th style={{ padding: "8px" }}>ID</th><th style={{ padding: "8px" }}>Name</th><th style={{ padding: "8px" }}>Category</th><th style={{ padding: "8px" }}>Email</th></tr></thead>
              <tbody>
                {recipients.length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: "center", color: "#64748b", padding: "20px" }}>No recipients registered yet.</td></tr>
                ) : recipients.map((r) => (
                  <tr key={r.id} style={{ borderBottom: "1px solid #f1f5f9" }}><td style={{ padding: "9px 8px", fontWeight: 700 }}>{r.recipientId}</td><td style={{ padding: "9px 8px" }}>{r.fullName}</td><td style={{ padding: "9px 8px" }}>{r.category}</td><td style={{ padding: "9px 8px" }}>{r.email}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "history" && (
        <div style={CARD_STYLE}>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 800, marginBottom: "6px" }}>Verification History</h3>
          <p style={{ fontSize: "0.82rem", color: "#64748b", margin: 0 }}>
            Public credential lookups are logged server-side without exposing recipient personal information or verification tokens.
          </p>
        </div>
      )}

      {reinstateTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reinstate-modal-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <form
            onSubmit={handleConfirmReinstate}
            style={{
              ...CARD_STYLE,
              width: "100%",
              maxWidth: "440px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <h3 id="reinstate-modal-title" style={{ fontSize: "1rem", fontWeight: 800, margin: 0, color: "#0f172a" }}>
              Reinstate Revoked Credential
            </h3>
            <p style={{ fontSize: "0.82rem", color: "#475569", margin: 0, lineHeight: 1.5 }}>
              Restore <strong>{reinstateTarget.docRefNumber}</strong> ({reinstateTarget.recipientFullName}) from{" "}
              <strong>Revoked</strong> to <strong>Valid</strong>? Previous revocation history will be preserved.
            </p>
            <div>
              <label htmlFor="reinstate-reason-input" style={LABEL_STYLE}>Reinstatement Reason *</label>
              <textarea
                id="reinstate-reason-input"
                rows={3}
                required
                placeholder="Enter reason for reinstating this credential..."
                style={INPUT_STYLE}
                value={reinstateReason}
                onChange={(e) => setReinstateReason(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setReinstateTarget(null);
                  setReinstateReason("");
                }}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#334155", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#15803d", color: "#ffffff", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}
              >
                {busy ? "Reinstating..." : "Confirm Reinstatement"}
              </button>
            </div>
          </form>
        </div>
      )}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(15, 23, 42, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              ...CARD_STYLE,
              width: "100%",
              maxWidth: "440px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <h3 id="delete-modal-title" style={{ fontSize: "1rem", fontWeight: 800, margin: 0, color: "#991b1b" }}>
              Permanently Delete Revoked Credential
            </h3>
            <p style={{ fontSize: "0.84rem", color: "#0f172a", margin: 0, lineHeight: 1.5 }}>
              You are about to permanently delete <strong>{deleteTarget.docRefNumber}</strong> for{" "}
              <strong>{deleteTarget.recipientFullName}</strong>.
            </p>
            <p style={{ fontSize: "0.8rem", color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", padding: "10px 12px", margin: 0, lineHeight: 1.45 }}>
              <strong>Warning:</strong> This action is irreversible. The credential record, archived PDF, verification indexes, and document verification history will be permanently removed.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#334155", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDelete}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#b91c1c", color: "#ffffff", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer" }}
              >
                {busy ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
