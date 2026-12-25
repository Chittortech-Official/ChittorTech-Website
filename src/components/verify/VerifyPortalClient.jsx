"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import {
  VERIFY_RESULT,
  formatDateIN,
  getDocumentTypeMeta,
  formatDocRefInput,
  formatIssueDateInput,
} from "@/lib/credentialConfig";
import "./verify-portal.css";

function buildResultRows(doc) {
  if (!doc) return [];
  const docTypeLabel = doc.documentTypeLabel || getDocumentTypeMeta(doc.type).label;
  const issueDate = doc.issuedDateFormatted || formatDateIN(doc.issuedAt);
  const validityStatus = doc.credentialStatus || (doc.status ? doc.status.toUpperCase() : "");
  const org = doc.issuingOrganization || "ChittorTech";

  if (doc.type === "ICC") {
    return [
      ["Document Type", docTypeLabel],
      ["Document Reference Number", doc.docRefNumber],
      ["Recipient Full Name", doc.recipientFullName],
      ["Recipient Verification ID", doc.recipientVerificationId],
      ["Internship Program", doc.program],
      ["Internship Start Date", doc.startDateFormatted || formatDateIN(doc.startDate)],
      ["Internship End Date", doc.completionDateFormatted || formatDateIN(doc.completionDate)],
      ["Completed Internship Hours", doc.totalHours],
      ["College or Institution", doc.college],
      ["University", doc.university],
      ["Academic Course", doc.course],
      ["Semester", doc.semester],
      ["Roll or Registration Number", doc.rollNumber],
      ["Internship Status", doc.internshipStatus],
      ["Certificate Issue Date", issueDate],
      ["Certificate Validity Status", validityStatus],
      ["Issuing Organization", org],
    ].filter(([, val]) => Boolean(val));
  }

  if (doc.type === "INT") {
    return [
      ["Document Type", docTypeLabel],
      ["Document Reference Number", doc.docRefNumber],
      ["Recipient Full Name", doc.recipientFullName],
      ["Recipient Verification ID", doc.recipientVerificationId],
      ["Designation / Role", doc.designation || doc.program],
      ["Department", doc.department],
      ["Joining Date", doc.joiningDateFormatted || formatDateIN(doc.joiningDate)],
      ["Duration", doc.duration],
      ["Work Mode", doc.workMode],
      ["Internship Status", doc.internshipStatus],
      ["Offer Issue Date", issueDate],
      ["Offer Valid Until", doc.validUntilFormatted || formatDateIN(doc.validUntil)],
      ["Credential Validity Status", validityStatus],
      ["Issuing Organization", org],
    ].filter(([, val]) => Boolean(val));
  }

  if (doc.type === "EMP") {
    return [
      ["Document Type", docTypeLabel],
      ["Document Reference Number", doc.docRefNumber],
      ["Recipient Full Name", doc.recipientFullName],
      ["Recipient Verification ID", doc.recipientVerificationId],
      ["Designation", doc.designation],
      ["Department", doc.department],
      ["Joining Date", doc.joiningDateFormatted || formatDateIN(doc.joiningDate)],
      ["Work Mode", doc.workMode],
      ["Offer Issue Date", issueDate],
      ["Offer Valid Until", doc.validUntilFormatted || formatDateIN(doc.validUntil)],
      ["Credential Validity Status", validityStatus],
      ["Issuing Organization", org],
    ].filter(([, val]) => Boolean(val));
  }

  if (doc.type === "CCC") {
    return [
      ["Document Type", docTypeLabel],
      ["Document Reference Number", doc.docRefNumber],
      ["Recipient Full Name", doc.recipientFullName],
      ["Recipient Verification ID", doc.recipientVerificationId],
      ["Course / Program", doc.program],
      ["Start Date", doc.startDateFormatted || formatDateIN(doc.startDate)],
      ["Completion Date", doc.completionDateFormatted || formatDateIN(doc.completionDate)],
      ["Completed Hours", doc.totalHours],
      ["Certificate Issue Date", issueDate],
      ["Certificate Validity Status", validityStatus],
      ["Issuing Organization", org],
    ].filter(([, val]) => Boolean(val));
  }

  return [
    ["Document Type", docTypeLabel],
    ["Document Reference Number", doc.docRefNumber],
    ["Recipient Full Name", doc.recipientFullName],
    ["Recipient Verification ID", doc.recipientVerificationId],
    ["Program / Recognition", doc.program],
    ["Certificate Issue Date", issueDate],
    ["Certificate Validity Status", validityStatus],
    ["Issuing Organization", org],
  ].filter(([, val]) => Boolean(val));
}

const STATUS_CONFIG = {
  VERIFIED: {
    border: "#15803d",
    bg: "#f0fdf4",
    color: "#14532d",
    label: "DOCUMENT VERIFIED",
    modalTitle: "Verification Successful",
    modalSub: "This document has been verified against official ChittorTech records.",
    kind: "success",
  },
  REVOKED: {
    border: "#b91c1c",
    bg: "#fef2f2",
    color: "#7f1d1d",
    label: "DOCUMENT REVOKED",
    modalTitle: "Document Revoked",
    modalSub: "This credential has been officially revoked by ChittorTech.",
    kind: "danger",
  },
  EXPIRED: {
    border: "#b45309",
    bg: "#fffbeb",
    color: "#78350f",
    label: "OFFER LETTER EXPIRED",
    modalTitle: "Offer Letter Expired",
    modalSub: "The validity period for this offer letter has elapsed.",
    kind: "warning",
  },
  SUPERSEDED: {
    border: "#1466a8",
    bg: "#f1f7fc",
    color: "#1466a8",
    label: "DOCUMENT SUPERSEDED",
    modalTitle: "Document Superseded",
    modalSub: "This document has been replaced by a newer revised issue.",
    kind: "info",
  },
  RECORD_NOT_FOUND: {
    border: "#b91c1c",
    bg: "#fef2f2",
    color: "#7f1d1d",
    label: "VERIFICATION FAILED",
    modalTitle: "No Matching Record Found",
    modalSub: "The entered details do not match our official records. Please check and try again.",
    kind: "danger",
  },
  RATE_LIMITED: {
    border: "#b45309",
    bg: "#fffbeb",
    color: "#78350f",
    label: "RATE LIMIT REACHED",
    modalTitle: "Too Many Verification Attempts",
    modalSub: "Please wait a minute before trying again.",
    kind: "warning",
  },
  SERVICE_UNAVAILABLE: {
    border: "#b91c1c",
    bg: "#fef2f2",
    color: "#7f1d1d",
    label: "SERVICE TEMPORARILY UNAVAILABLE",
    modalTitle: "Verification Service Unavailable",
    modalSub: "A temporary technical issue occurred. Your document was not marked invalid — please retry.",
    kind: "danger",
  },
  INVALID_REQUEST: {
    border: "#b45309",
    bg: "#fffbeb",
    color: "#78350f",
    label: "INVALID DETAILS",
    modalTitle: "Invalid Verification Details",
    modalSub: "Please verify all required fields including Issue Date (DD/MM/YYYY).",
    kind: "warning",
  },
};

export default function VerifyPortalClient({ initialToken = "" }) {
  const isQrMode = Boolean(initialToken);
  const [docRefNumber, setDocRefNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [validationError, setValidationError] = useState("");
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [printState, setPrintState] = useState(null); // null | "loading" | "success" | "error"
  const [printError, setPrintError] = useState("");
  const [printErrorCode, setPrintErrorCode] = useState("");

  const modalCardRef = useRef(null);
  const shieldRingRef = useRef(null);
  const checkPathRef = useRef(null);
  const statusIconRef = useRef(null);
  const resultSectionRef = useRef(null);
  const abortRef = useRef(null);
  const printModalCardRef = useRef(null);
  const printIconRef = useRef(null);
  const printCheckRef = useRef(null);
  const printAbortRef = useRef(null);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (printAbortRef.current) printAbortRef.current.abort();
    };
  }, []);

  // GSAP Document Retrieval Modal animations
  useEffect(() => {
    if (!printState) return undefined;
    if (printModalCardRef.current) printModalCardRef.current.focus();

    const reduced = prefersReducedMotion();
    const ctx = gsap.context(() => {
      if (!reduced && printModalCardRef.current) {
        gsap.fromTo(
          printModalCardRef.current,
          { opacity: 0, y: 14, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: "power2.out" }
        );
      }

      if (printState === "loading" && !reduced && printIconRef.current) {
        gsap.to(printIconRef.current, {
          y: -4,
          duration: 0.75,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }

      if (printState === "success" && printCheckRef.current) {
        const len = printCheckRef.current.getTotalLength ? printCheckRef.current.getTotalLength() : 40;
        if (reduced) {
          gsap.set(printCheckRef.current, { strokeDasharray: len, strokeDashoffset: 0 });
        } else {
          gsap.fromTo(
            printCheckRef.current,
            { strokeDasharray: len, strokeDashoffset: len },
            { strokeDashoffset: 0, duration: 0.5, ease: "power2.out", delay: 0.08 }
          );
        }
      }
    });

    const onKeyDown = (ev) => {
      if (ev.key === "Escape" && printState !== "loading") {
        setPrintState(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      ctx.revert();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [printState]);

  // GSAP modal & state animations
  useEffect(() => {
    if (!modalOpen) return undefined;

    if (modalCardRef.current) {
      modalCardRef.current.focus();
    }

    const reduced = prefersReducedMotion();
    const ctx = gsap.context(() => {
      if (!reduced && modalCardRef.current) {
        gsap.fromTo(
          modalCardRef.current,
          { opacity: 0, y: 14, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: "power2.out" }
        );
      }

      if (loading && !reduced && shieldRingRef.current) {
        gsap.to(shieldRingRef.current, {
          rotate: 360,
          duration: 1.8,
          repeat: -1,
          ease: "none",
          transformOrigin: "50% 50%",
        });
      }

      if (!loading && result?.code === VERIFY_RESULT.VERIFIED && checkPathRef.current) {
        const len = checkPathRef.current.getTotalLength ? checkPathRef.current.getTotalLength() : 40;
        if (reduced) {
          gsap.set(checkPathRef.current, { strokeDasharray: len, strokeDashoffset: 0 });
        } else {
          gsap.fromTo(
            checkPathRef.current,
            { strokeDasharray: len, strokeDashoffset: len },
            { strokeDashoffset: 0, duration: 0.5, ease: "power2.out", delay: 0.08 }
          );
        }
      }

      if (!loading && result && result.code !== VERIFY_RESULT.VERIFIED && !reduced && statusIconRef.current) {
        gsap.fromTo(
          statusIconRef.current,
          { scale: 0.8, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(1.6)" }
        );
      }
    });

    const onKeyDown = (ev) => {
      if (ev.key === "Escape" && !loading) {
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      ctx.revert();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modalOpen, loading, result]);

  // Auto-close success modal and smoothly scroll to result table
  useEffect(() => {
    if (!loading && modalOpen && result?.code === VERIFY_RESULT.VERIFIED) {
      const timer = setTimeout(() => {
        setModalOpen(false);
        if (resultSectionRef.current) {
          resultSectionRef.current.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "nearest",
          });
        }
      }, 1450);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [loading, modalOpen, result]);

  const validateInputs = () => {
    if (!isQrMode && !docRefNumber.trim()) {
      return "Please enter the Document Reference Number.";
    }
    if (!fullName.trim()) {
      return "Please enter the Recipient Full Name.";
    }
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(issueDate.trim())) {
      return "Please enter Document Issue Date in DD/MM/YYYY format (e.g. 20/12/2026).";
    }
    const [dd, mm, yyyy] = issueDate.trim().split("/").map(Number);
    const probe = new Date(yyyy, mm - 1, dd);
    if (
      probe.getFullYear() !== yyyy ||
      probe.getMonth() !== mm - 1 ||
      probe.getDate() !== dd
    ) {
      return "Please enter a valid calendar date in DD/MM/YYYY format.";
    }
    return "";
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (loading) return;

    const errMsg = validateInputs();
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    setValidationError("");
    setLoading(true);
    setResult(null);
    setPrintState(null);
    setPrintError("");
    setPrintErrorCode("");
    setModalOpen(true);

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(
          isQrMode
            ? {
                token: initialToken,
                fullName: fullName.trim(),
                issueDate: issueDate.trim(),
              }
            : {
                docRefNumber: docRefNumber.trim(),
                fullName: fullName.trim(),
                issueDate: issueDate.trim(),
              }
        ),
      });
      const json = await res.json().catch(() => null);
      if (!json) {
        setResult({
          code: VERIFY_RESULT.SERVICE_UNAVAILABLE,
          message: "Verification service is temporarily unavailable. Please retry.",
        });
      } else {
        setResult(json);
      }
    } catch (err) {
      setResult({
        code: VERIFY_RESULT.SERVICE_UNAVAILABLE,
        message:
          err?.name === "AbortError"
            ? "Verification request timed out. Please check your connection and retry."
            : "Unable to reach the verification service. Please check your connection and try again.",
      });
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleSavePdf = async () => {
    if (!result?.printToken || printState === "loading") return;

    setPrintState("loading");
    setPrintError("");
    setPrintErrorCode("");

    if (printAbortRef.current) printAbortRef.current.abort();
    const controller = new AbortController();
    printAbortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 45000);

    try {
      const res = await fetch("/api/verify/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ printToken: result.printToken }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!res.ok || !contentType.includes("application/pdf")) {
        const errJson = await res.json().catch(() => null);
        setPrintErrorCode(errJson?.code || "");
        setPrintError(
          errJson?.error || "Unable to retrieve the official document right now. Please retry."
        );
        setPrintState("error");
        return;
      }

      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        setPrintError("Retrieved document was empty. Please retry.");
        setPrintState("error");
        return;
      }

      const safeRef = String(result.document?.docRefNumber || "document")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const filename = `ChittorTech_${safeRef}.pdf`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

      setPrintState("success");
    } catch (err) {
      setPrintError(
        err?.name === "AbortError"
          ? "Document retrieval timed out. Please check your connection and retry."
          : "Unable to connect to the document server. Please retry."
      );
      setPrintState("error");
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const st = result ? STATUS_CONFIG[result.code] || STATUS_CONFIG.RECORD_NOT_FOUND : null;

  return (
    <div className="vp-root">
      {/* Section 1: Top Utility Bar */}
      <div className="vp-topbar">
        <div className="vp-container vp-topbar-inner">
          <div className="vp-topbar-left">
            <a href="mailto:contact@chittortech.in">
              <i className="fa-solid fa-envelope" aria-hidden="true"></i>
              <span>contact@chittortech.in</span>
            </a>
          </div>
        </div>
      </div>

      {/* Section 2: Main Header */}
      <header className="vp-header">
        <div className="vp-container vp-header-inner">
          <a href="https://chittortech.in/" className="vp-brand">
            <img src="/assets/images/ct-logo.png" alt="ChittorTech Logo" />
            <span>ChittorTech</span>
          </a>
        </div>
      </header>

      {/* Section 3: Graphical Banner */}
      <section className="vp-banner">
        <div className="vp-container vp-banner-inner">
          <div className="vp-banner-copy">
            <h1 className="vp-banner-title">Document Verification</h1>
            <p className="vp-banner-sub">Verify authenticity online</p>
          </div>
          <div className="vp-banner-art" aria-hidden="true">
            <svg viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="26" y="16" width="96" height="84" rx="5" fill="#DCEBFB" stroke="#93C5FD" strokeWidth="1.5" />
              <rect x="36" y="10" width="96" height="88" rx="5" fill="#FFFFFF" stroke="#1466A8" strokeWidth="2.2" />
              <rect x="46" y="20" width="76" height="10" rx="2" fill="#EBF4FC" />
              <rect x="52" y="23" width="38" height="4" rx="1.5" fill="#1466A8" />
              <line x1="48" y1="42" x2="104" y2="42" stroke="#2377BC" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="48" y1="52" x2="94" y2="52" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="48" y1="62" x2="86" y2="62" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="48" y1="80" x2="78" y2="80" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M106 72L101 88L108 84L115 88L110 72" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.2" strokeLinejoin="round" />
              <circle cx="108" cy="64" r="10" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.8" />
              <circle cx="136" cy="78" r="24" fill="#F1F7FC" stroke="#1466A8" strokeWidth="2.4" />
              <circle cx="136" cy="78" r="18" fill="#FFFFFF" stroke="#DCE3EA" strokeWidth="1.5" />
              <path d="M127.5 78.5L133.5 84.5L145.5 72" stroke="#15803D" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="153" y1="95" x2="165" y2="107" stroke="#1466A8" strokeWidth="4.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* Section 4 + 5 + 6: Breadcrumb, Form Panel & Concise Instruction */}
      <main className="vp-main">
        <div className="vp-container">
          <div className="vp-breadcrumb">
            <i className="fa-solid fa-house" style={{ fontSize: "12px" }} aria-hidden="true"></i>
            <Link href="/">Home</Link>
            <span>/</span>
            <span>Document Verification</span>
          </div>

          <div className="vp-panel">
            <div className="vp-panel-head">Verify Document</div>

            <form className="vp-form" onSubmit={handleSubmit} noValidate>
              {isQrMode && (
                <div className="vp-qr-note">
                  QR verification identifier detected. Enter the remaining document details below to complete verification.
                </div>
              )}

              <div className={`vp-form-grid ${isQrMode ? "qr-only" : ""}`}>
                {!isQrMode && (
                  <div className="vp-field">
                    <label htmlFor="vp-ref">Document Reference Number *</label>
                    <input
                      id="vp-ref"
                      type="text"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="e.g. CT/ICC/2026/0001"
                      value={docRefNumber}
                      onChange={(e) => setDocRefNumber((prev) => formatDocRefInput(e.target.value, prev))}
                      required
                    />
                  </div>
                )}

                <div className="vp-field">
                  <label htmlFor="vp-name">Recipient Full Name *</label>
                  <input
                    id="vp-name"
                    type="text"
                    placeholder="Enter recipient full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="vp-field">
                  <label htmlFor="vp-issuedate">Document Issue Date (DD/MM/YYYY) *</label>
                  <input
                    id="vp-issuedate"
                    type="text"
                    inputMode="numeric"
                    placeholder="DD/MM/YYYY"
                    maxLength={10}
                    value={issueDate}
                    onChange={(e) => setIssueDate((prev) => formatIssueDateInput(e.target.value, prev))}
                    required
                  />
                </div>

                <div className="vp-form-actions">
                  <button type="submit" className="vp-submit-btn" disabled={loading}>
                    {loading ? "Verifying..." : "Verify Document"}
                  </button>
                </div>
              </div>

              {validationError && (
                <p className="vp-field-error" role="alert">
                  {validationError}
                </p>
              )}
            </form>

            <p className="vp-instruction">Enter the details exactly as provided on your official document.</p>

            {result && st && (
              <div id="vp-result-section" ref={resultSectionRef} className="vp-result" style={{ background: st.bg }} aria-live="polite">
                <div className="vp-result-status" style={{ borderLeftColor: st.border }}>
                  <div className="vp-result-title" style={{ color: st.color }}>{st.label}</div>
                  <div className="vp-result-msg">{result.message}</div>
                </div>

                {result.document?.isTestRecord && (
                  <div
                    role="status"
                    style={{
                      marginTop: "12px",
                      padding: "9px 12px",
                      background: "#fffbeb",
                      border: "1px solid #f59e0b",
                      borderRadius: "4px",
                      color: "#92400e",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                  >
                    TEST DOCUMENT — NOT VALID FOR OFFICIAL USE
                  </div>
                )}

                {result.document && (
                  <div className="vp-result-table-wrap">
                    <table className="vp-result-table">
                      <tbody>
                        {buildResultRows(result.document).map(([label, value]) => (
                          <tr key={label}>
                            <th>{label}</th>
                            <td>{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {result.code === VERIFY_RESULT.SERVICE_UNAVAILABLE && (
                  <button type="button" className="vp-retry-btn" onClick={handleSubmit}>
                    Retry Verification
                  </button>
                )}

                {result.code === VERIFY_RESULT.VERIFIED && result.printToken && (
                  <div className="vp-print-btn-wrap">
                    <button
                      type="button"
                      className="vp-print-btn"
                      disabled={printState === "loading"}
                      onClick={handleSavePdf}
                    >
                      <i className="fa-solid fa-download" aria-hidden="true"></i>
                      <span>Save PDF</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* GSAP Verification Modal Overlay */}
      {modalOpen && (
        <div className="vp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="vp-modal-heading">
          <div className="vp-modal-card" ref={modalCardRef} tabIndex={-1} aria-live="polite">
            {loading ? (
              <>
                <div className="vp-modal-icon-wrap" aria-hidden="true">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <circle
                      ref={shieldRingRef}
                      cx="32"
                      cy="32"
                      r="28"
                      stroke="#1466A8"
                      strokeWidth="3"
                      strokeDasharray="44 18"
                      strokeLinecap="round"
                    />
                    <path
                      d="M32 15L45 20.5V31.5C45 39.8 39.4 46.8 32 49.5C24.6 46.8 19 39.8 19 31.5V20.5L32 15Z"
                      fill="#F1F7FC"
                      stroke="#1466A8"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M27.5 32.5L30.5 35.5L37 29"
                      stroke="#2377BC"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h2 id="vp-modal-heading" className="vp-modal-title">Verifying Your Details</h2>
                <p className="vp-modal-sub">Please wait while we verify your document against official records.</p>
              </>
            ) : result?.code === VERIFY_RESULT.VERIFIED ? (
              <>
                <div className="vp-modal-icon-wrap" aria-hidden="true">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <circle cx="32" cy="32" r="28" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.8" />
                    <path
                      ref={checkPathRef}
                      d="M21 32.5L28.5 40L43.5 24.5"
                      stroke="#15803D"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h2 id="vp-modal-heading" className="vp-modal-title" style={{ color: "#14532d" }}>
                  {st.modalTitle}
                </h2>
                <p className="vp-modal-sub">{st.modalSub}</p>
                <div className="vp-modal-actions">
                  <button
                    type="button"
                    className="vp-modal-close-btn"
                    onClick={() => {
                      setModalOpen(false);
                      resultSectionRef.current?.scrollIntoView({
                        behavior: prefersReducedMotion() ? "auto" : "smooth",
                        block: "nearest",
                      });
                    }}
                  >
                    View Verified Details
                  </button>
                </div>
              </>
            ) : st ? (
              <>
                <div className="vp-modal-icon-wrap" ref={statusIconRef} aria-hidden="true">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <circle
                      cx="32"
                      cy="32"
                      r="28"
                      fill={st.bg}
                      stroke={st.border}
                      strokeWidth="2.8"
                    />
                    {st.kind === "warning" || st.kind === "info" ? (
                      <>
                        <line x1="32" y1="20" x2="32" y2="36" stroke={st.border} strokeWidth="3.8" strokeLinecap="round" />
                        <circle cx="32" cy="43" r="2.5" fill={st.border} />
                      </>
                    ) : (
                      <>
                        <line x1="23" y1="23" x2="41" y2="41" stroke={st.border} strokeWidth="3.6" strokeLinecap="round" />
                        <line x1="41" y1="23" x2="23" y2="41" stroke={st.border} strokeWidth="3.6" strokeLinecap="round" />
                      </>
                    )}
                  </svg>
                </div>
                <h2 id="vp-modal-heading" className="vp-modal-title" style={{ color: st.color }}>
                  {st.modalTitle}
                </h2>
                <p className="vp-modal-sub">{st.modalSub}</p>
                <div className="vp-modal-actions">
                  {result?.code === VERIFY_RESULT.SERVICE_UNAVAILABLE && (
                    <button type="button" className="vp-modal-close-btn" onClick={() => handleSubmit()}>
                      Retry Verification
                    </button>
                  )}
                  <button
                    type="button"
                    className="vp-modal-close-btn"
                    style={{ background: "#ffffff", color: "#263746", borderColor: "#cbd5e1" }}
                    onClick={() => setModalOpen(false)}
                  >
                    Close
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* GSAP Document Retrieval & Print Modal Overlay */}
      {printState && (
        <div className="vp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="vp-print-modal-heading">
          <div className="vp-modal-card" ref={printModalCardRef} tabIndex={-1} aria-live="polite">
            {printState === "loading" ? (
              <>
                <div className="vp-modal-icon-wrap" ref={printIconRef} aria-hidden="true">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <rect x="16" y="10" width="32" height="42" rx="4" fill="#F1F7FC" stroke="#1466A8" strokeWidth="2.4" />
                    <line x1="23" y1="22" x2="41" y2="22" stroke="#2377BC" strokeWidth="2.5" strokeLinecap="round" />
                    <line x1="23" y1="30" x2="38" y2="30" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
                    <line x1="23" y1="38" x2="34" y2="38" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
                    <circle cx="44" cy="44" r="10" fill="#1466A8" />
                    <path d="M44 39V47M44 47L40.5 43.5M44 47L47.5 43.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <h2 id="vp-print-modal-heading" className="vp-modal-title">Retrieving Official Document</h2>
                <p className="vp-modal-sub">Please wait while we securely retrieve your verified document.</p>
              </>
            ) : printState === "success" ? (
              <>
                <div className="vp-modal-icon-wrap" aria-hidden="true">
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <circle cx="32" cy="32" r="28" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.8" />
                    <path
                      ref={printCheckRef}
                      d="M21 32.5L28.5 40L43.5 24.5"
                      stroke="#15803D"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h2 id="vp-print-modal-heading" className="vp-modal-title" style={{ color: "#14532d" }}>
                  PDF Ready — Download Started
                </h2>
                <p className="vp-modal-sub">Your verified document has been retrieved successfully.</p>
                <div className="vp-modal-actions">
                  <button
                    type="button"
                    className="vp-modal-close-btn"
                    onClick={() => setPrintState(null)}
                  >
                    Close
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="vp-modal-icon-wrap" aria-hidden="true">
                  {printErrorCode === "ORIGINAL_UNAVAILABLE" ? (
                    <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                      <circle cx="32" cy="32" r="28" fill="#FFFBEB" stroke="#B45309" strokeWidth="2.8" />
                      <line x1="32" y1="20" x2="32" y2="36" stroke="#B45309" strokeWidth="3.8" strokeLinecap="round" />
                      <circle cx="32" cy="43" r="2.5" fill="#B45309" />
                    </svg>
                  ) : (
                    <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                      <circle cx="32" cy="32" r="28" fill="#FEF2F2" stroke="#B91C1C" strokeWidth="2.8" />
                      <line x1="23" y1="23" x2="41" y2="41" stroke="#B91C1C" strokeWidth="3.6" strokeLinecap="round" />
                      <line x1="41" y1="23" x2="23" y2="41" stroke="#B91C1C" strokeWidth="3.6" strokeLinecap="round" />
                    </svg>
                  )}
                </div>
                <h2
                  id="vp-print-modal-heading"
                  className="vp-modal-title"
                  style={{ color: printErrorCode === "ORIGINAL_UNAVAILABLE" ? "#78350f" : "#7f1d1d" }}
                >
                  {printErrorCode === "ORIGINAL_UNAVAILABLE"
                    ? "Original Document Unavailable"
                    : "Document Retrieval Failed"}
                </h2>
                <p className="vp-modal-sub">{printError || "Unable to retrieve the official document."}</p>
                <div className="vp-modal-actions">
                  {printErrorCode !== "ORIGINAL_UNAVAILABLE" && (
                    <button type="button" className="vp-modal-close-btn" onClick={handleSavePdf}>
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    className="vp-modal-close-btn"
                    style={{ background: "#ffffff", color: "#263746", borderColor: "#cbd5e1" }}
                    onClick={() => setPrintState(null)}
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Section 7: Corporate Footer */}
      <footer className="vp-footer">
        <div className="vp-container vp-footer-grid">
          <div className="vp-footer-col">
            <h2 className="vp-footer-head">Contact Information</h2>
            <ul className="vp-footer-list">
              <li className="vp-footer-item">
                <i className="fa-solid fa-location-dot vp-footer-icon" aria-hidden="true"></i>
                <span>Chittorgarh, Rajasthan, India</span>
              </li>
              <li>
                <a href="mailto:business@chittortech.in">
                  <i className="fa-solid fa-envelope vp-footer-icon" aria-hidden="true"></i>
                  <span>business@chittortech.in</span>
                </a>
              </li>
              <li>
                <a href="mailto:contact@chittortech.in">
                  <i className="fa-solid fa-envelope vp-footer-icon" aria-hidden="true"></i>
                  <span>contact@chittortech.in</span>
                </a>
              </li>
            </ul>
          </div>

          <div className="vp-footer-col">
            <h2 className="vp-footer-head">Organization Details</h2>
            <ul className="vp-footer-list">
              <li className="vp-footer-item">
                <i className="fa-solid fa-building vp-footer-icon" aria-hidden="true"></i>
                <span>ChittorTech (Proprietorship)</span>
              </li>
              <li className="vp-footer-item">
                <i className="fa-solid fa-file-invoice vp-footer-icon" aria-hidden="true"></i>
                <span>GSTIN: 08OTWPS1188A1ZV</span>
              </li>
              <li className="vp-footer-item">
                <i className="fa-solid fa-passport vp-footer-icon" aria-hidden="true"></i>
                <span>IEC: OTWPS1188A</span>
              </li>
              <li className="vp-footer-item">
                <i className="fa-solid fa-award vp-footer-icon" aria-hidden="true"></i>
                <span>iStart Rajasthan — QRate Score: 40</span>
              </li>
            </ul>
          </div>

          <div className="vp-footer-col">
            <h2 className="vp-footer-head">Quick Links</h2>
            <ul className="vp-footer-list">
              <li>
                <a href="https://chittortech.in/about-us">
                  <i className="fa-solid fa-circle-info vp-footer-icon" aria-hidden="true"></i>
                  <span>About Us</span>
                </a>
              </li>
              <li>
                <a href="https://chittortech.in/trust-center">
                  <i className="fa-solid fa-shield vp-footer-icon" aria-hidden="true"></i>
                  <span>Trust Center</span>
                </a>
              </li>
              <li>
                <a href="https://chittortech.in/privacy-policy">
                  <i className="fa-solid fa-file-contract vp-footer-icon" aria-hidden="true"></i>
                  <span>Privacy Policy</span>
                </a>
              </li>
              <li>
                <a href="https://chittortech.in/contact-us">
                  <i className="fa-solid fa-headset vp-footer-icon" aria-hidden="true"></i>
                  <span>Contact Us</span>
                </a>
              </li>
            </ul>
          </div>

          <div className="vp-footer-col">
            <h2 className="vp-footer-head">Official Social Links</h2>
            <ul className="vp-footer-list">
              <li>
                <a href="https://www.linkedin.com/company/chittortech" target="_blank" rel="noopener noreferrer">
                  <i className="fa-brands fa-linkedin-in vp-footer-icon" aria-hidden="true"></i>
                  <span>LinkedIn</span>
                </a>
              </li>
              <li>
                <a href="https://github.com/sharmakush2003" target="_blank" rel="noopener noreferrer">
                  <i className="fa-brands fa-github vp-footer-icon" aria-hidden="true"></i>
                  <span>GitHub</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="vp-copyright">
          <div className="vp-container vp-copyright-inner">
            © {new Date().getFullYear()} ChittorTech. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
