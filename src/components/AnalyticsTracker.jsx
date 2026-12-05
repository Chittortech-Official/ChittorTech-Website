"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  captureAttribution,
  trackWhatsAppClick,
  trackPhoneClick,
  trackEmailClick,
} from "@/lib/analytics";

function inferCtaLocation(el) {
  if (!el) return "page_body";
  const explicit = el.getAttribute("data-cta-location");
  if (explicit) return explicit;
  if (el.closest(".dynamic-island-container, .whatsapp-chat-button, .floating-whatsapp")) return "floating_widget";
  if (el.closest("#chatbot-root, .chatbot-container")) return "ai_chatbot";
  if (el.closest("header, .ct-header, .ct-strip")) return "header";
  if (el.closest("footer, .footer-area")) return "footer";
  if (el.closest(".ct-hp-hero, .hero-section")) return "hero";
  return "page_body";
}

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const isFirstRender = useRef(true);

  // Capture attribution on entry and track SPA route changes without duplicating initial page_view
  useEffect(() => {
    captureAttribution();

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      try {
        window.gtag("event", "page_view", {
          page_path: pathname,
          page_location: window.location.origin + pathname,
          page_title: document.title,
        });
      } catch {
        // Ignore analytics errors
      }
    }
  }, [pathname]);

  // Global delegated click tracking for WhatsApp, tel:, and mailto: links (no PII sent)
  useEffect(() => {
    const handleClick = (e) => {
      const anchor = e.target?.closest?.("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      const location = inferCtaLocation(anchor);

      if (href.includes("wa.me/") || href.includes("api.whatsapp.com")) {
        trackWhatsAppClick(location);
      } else if (href.startsWith("tel:")) {
        trackPhoneClick(location);
      } else if (href.startsWith("mailto:")) {
        trackEmailClick(location);
      }
    };

    document.addEventListener("click", handleClick, { passive: true });
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}

