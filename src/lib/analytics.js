"use client";

/**
 * ChittorTech GA4 & Marketing Attribution Utility
 * Measurement ID: G-CYREXRYVLN
 *
 * Privacy Rule: NEVER send PII (names, emails, phones, messages, tokens) to GA4.
 */

const ATTRIBUTION_STORAGE_KEY = "chittortech_utm_attribution_v1";

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
];

/**
 * Capture UTM parameters, gclid, landing page, and referrer into sessionStorage
 * so attribution survives internal Next.js App Router navigation.
 */
export function captureAttribution() {
  if (typeof window === "undefined") return {};
  try {
    const existingRaw = sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    const existing = existingRaw ? JSON.parse(existingRaw) : {};

    const params = new URLSearchParams(window.location.search);
    const updated = { ...existing };

    let hasNewUtm = false;
    for (const key of UTM_KEYS) {
      const val = params.get(key);
      if (val) {
        updated[key] = val.slice(0, 150);
        hasNewUtm = true;
      }
    }

    if (!updated.landing_page) {
      updated.landing_page = window.location.pathname || "/";
    }
    if (!updated.referrer && document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        if (refUrl.hostname !== window.location.hostname) {
          updated.referrer = refUrl.hostname;
        }
      } catch {
        // Ignore malformed referrer
      }
    }

    if (hasNewUtm || !existingRaw) {
      sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(updated));
    }
    return updated;
  } catch {
    return {};
  }
}

export function getStoredAttribution() {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : captureAttribution();
  } catch {
    return {};
  }
}

/**
 * Safe GA4 event dispatcher. Never throws or blocks UI/lead submission.
 */
export function trackEvent(eventName, params = {}) {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.gtag !== "function") return;
    const attribution = getStoredAttribution();
    const cleanParams = {
      page_path: window.location.pathname,
      ...attribution,
      ...params,
    };
    // Strip any undefined or empty values
    Object.keys(cleanParams).forEach((k) => {
      if (cleanParams[k] === undefined || cleanParams[k] === null || cleanParams[k] === "") {
        delete cleanParams[k];
      }
    });
    window.gtag("event", eventName, cleanParams);
  } catch {
    // Analytics must never interrupt user flows
  }
}

export function trackFormStart(formName) {
  trackEvent("form_start", { form_name: formName });
}

export function trackGenerateLead({ formName, serviceInterest, leadSource }) {
  trackEvent("generate_lead", {
    form_name: formName,
    service_interest: serviceInterest || "general",
    lead_source: leadSource || "website_form",
  });
}

export function trackDemoRequest({ serviceInterest }) {
  trackEvent("demo_request", {
    form_name: "demo_request_form",
    service_interest: serviceInterest || "general",
  });
}

export function trackWhatsAppClick(ctaLocation) {
  trackEvent("whatsapp_click", {
    cta_location: ctaLocation || "unknown",
  });
}

export function trackPhoneClick(ctaLocation) {
  trackEvent("phone_click", {
    cta_location: ctaLocation || "unknown",
  });
}

export function trackEmailClick(ctaLocation) {
  trackEvent("email_click", {
    cta_location: ctaLocation || "unknown",
  });
}

