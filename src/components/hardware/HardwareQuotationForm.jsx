"use client";

import React, { useState, useRef } from "react";
import { submitLead } from "@/lib/leadService";
import { trackFormStart, trackGenerateLead } from "@/lib/analytics";
import { HARDWARE_SERVICES } from "@/lib/servicesConfig";
import { getOfficialWhatsAppUrl } from "@/lib/contactConfig";

export default function HardwareQuotationForm({ defaultCategory = "" }) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    equipmentCategory: defaultCategory || HARDWARE_SERVICES[0].name,
    quantity: "",
    location: "",
    installationRequired: "Yes — Installation & Setup Needed",
    maintenanceRequired: "Optional — Quote AMC Separately",
    requirements: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [statusType, setStatusType] = useState(""); // "success" | "warning" | "danger"
  const [statusMsg, setStatusMsg] = useState("");
  const formStartedRef = useRef(false);

  const handleChange = (e) => {
    if (!formStartedRef.current) {
      formStartedRef.current = true;
      trackFormStart("hardware_quotation_form");
    }
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setStatusMsg("");
    setStatusType("");

    if (!formData.name.trim() || !formData.email.trim() || !formData.mobile.trim() || !formData.location.trim()) {
      setStatusType("danger");
      setStatusMsg("Please fill in your name, email, phone number, and installation location.");
      setSubmitting(false);
      return;
    }

    const detailedMessage = [
      `[HARDWARE QUOTATION ENQUIRY]`,
      `Equipment Category: ${formData.equipmentCategory}`,
      `Quantity: ${formData.quantity || "To be discussed"}`,
      `Installation Location: ${formData.location}`,
      `Installation Needed: ${formData.installationRequired}`,
      `Maintenance / AMC: ${formData.maintenanceRequired}`,
      `Technical Requirements: ${formData.requirements || "None specified"}`,
    ].join("\n");

    const payload = {
      name: formData.name,
      email: formData.email,
      contact: formData.mobile,
      location: formData.location,
      industry: "Hardware Services",
      service: formData.equipmentCategory,
      message: detailedMessage,
      source: typeof window !== "undefined" ? window.location.pathname : "/hardware-services",
    };

    try {
      const result = await submitLead(payload);
      if (result?.success && result?.serverConfirmed) {
        setStatusType("success");
        setStatusMsg(
          "Thank you! Your hardware quotation enquiry has been received. Our team will review your specifications and respond shortly."
        );
        trackGenerateLead({
          formName: "hardware_quotation_form",
          serviceInterest: formData.equipmentCategory,
          leadSource: payload.source,
        });
        formStartedRef.current = false;
        setFormData((prev) => ({
          ...prev,
          name: "",
          email: "",
          mobile: "",
          quantity: "",
          location: "",
          requirements: "",
        }));
      } else if (result?.buffered) {
        setStatusType("warning");
        setStatusMsg(
          result.error ||
            "Unable to reach our servers right now. Your enquiry is saved locally—please retry or contact us on WhatsApp."
        );
      } else {
        setStatusType("danger");
        setStatusMsg(result?.error || "Submission failed. Please check your connection and try again.");
      }
    } catch (err) {
      console.error("Hardware quotation error:", err);
      setStatusType("danger");
      setStatusMsg("An unexpected error occurred while submitting your quotation request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const waUrl = getOfficialWhatsAppUrl(
    `Hello ChittorTech, I need a quotation for ${formData.equipmentCategory}${
      formData.quantity ? ` (Qty: ${formData.quantity})` : ""
    }${formData.location ? ` at ${formData.location}` : ""}.`
  );

  return (
    <div className="bg-white border rounded-4 shadow-sm p-4 p-md-5" id="hardware-quote">
      <div className="mb-4">
        <span className="badge bg-primary-subtle text-primary fw-bold px-3 py-2 rounded-pill mb-2">
          Enquiry-Based Quotation
        </span>
        <h3 className="fw-bold text-dark mb-1" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
          Request a Hardware Quotation
        </h3>
        <p className="text-muted small mb-0">
          Availability, specifications, and pricing are confirmed individually after assessing your project requirements.
        </p>
      </div>

      {statusMsg && (
        <div
          className={`alert alert-${statusType === "success" ? "success" : statusType === "warning" ? "warning" : "danger"} rounded-3 small fw-semibold`}
          role="alert"
        >
          {statusMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="row g-3">
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Full Name *</label>
          <input
            type="text"
            name="name"
            className="form-control"
            placeholder="Your full name"
            value={formData.name}
            onChange={handleChange}
            required
          />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Phone / WhatsApp *</label>
          <input
            type="tel"
            name="mobile"
            className="form-control"
            placeholder="+91 98765 43210"
            value={formData.mobile}
            onChange={handleChange}
            required
          />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Email Address *</label>
          <input
            type="email"
            name="email"
            className="form-control"
            placeholder="name@company.com"
            value={formData.email}
            onChange={handleChange}
            required
          />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Installation Location / City *</label>
          <input
            type="text"
            name="location"
            className="form-control"
            placeholder="e.g. Chittorgarh, Udaipur, Jaipur"
            value={formData.location}
            onChange={handleChange}
            required
          />
        </div>
        <div className="col-md-8">
          <label className="form-label small fw-semibold text-secondary">Equipment / Service Category</label>
          <select
            name="equipmentCategory"
            className="form-select"
            value={formData.equipmentCategory}
            onChange={handleChange}
          >
            {HARDWARE_SERVICES.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold text-secondary">Approx. Quantity</label>
          <input
            type="text"
            name="quantity"
            className="form-control"
            placeholder="e.g. 10 units / 1 site"
            value={formData.quantity}
            onChange={handleChange}
          />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Installation Requirements</label>
          <select
            name="installationRequired"
            className="form-select"
            value={formData.installationRequired}
            onChange={handleChange}
          >
            <option>Yes — Installation &amp; Setup Needed</option>
            <option>Supply Only (No Installation)</option>
            <option>Upgrade / Expansion of Existing Setup</option>
            <option>Site Assessment Needed</option>
          </select>
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold text-secondary">Maintenance / AMC Preference</label>
          <select
            name="maintenanceRequired"
            className="form-select"
            value={formData.maintenanceRequired}
            onChange={handleChange}
          >
            <option>Optional — Quote AMC Separately</option>
            <option>Yes — Include Annual Maintenance Contract</option>
            <option>One-Time Support / Diagnostics Only</option>
            <option>Not Required</option>
          </select>
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold text-secondary">Technical Requirements / Notes</label>
          <textarea
            name="requirements"
            rows={3}
            className="form-control"
            placeholder="Share specs, camera count, rack size, floor area, or software integration requirements..."
            value={formData.requirements}
            onChange={handleChange}
          />
        </div>
        <div className="col-12 d-flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary px-4 py-2 fw-bold rounded-3"
            style={{ background: "linear-gradient(135deg, #291fbc, #3b82f6)", border: "none" }}
          >
            {submitting ? "Submitting Enquiry..." : "Submit Quotation Request"}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-cta-location="hardware_quote_form"
            className="btn btn-outline-success px-4 py-2 fw-bold rounded-3"
          >
            <i className="fa-brands fa-whatsapp me-2"></i>Enquire on WhatsApp
          </a>
        </div>
      </form>
    </div>
  );
}

