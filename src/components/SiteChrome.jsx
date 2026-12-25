"use client";

import React from "react";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Chatbot from "@/components/Chatbot";
import TrialModal from "@/components/TrialModal";
import SliderInitializer from "@/components/SliderInitializer";
import WhatsAppFloatingWidget from "@/components/WhatsAppFloatingWidget";
import AnalyticsTracker from "@/components/AnalyticsTracker";

/**
 * Separates the standalone Verification Portal (/verify, /verify/v/[token],
 * and verify.chittortech.in host rewrites) from the main ChittorTech marketing chrome
 * so zero marketing headers, footers, announcement strips, WhatsApp buttons,
 * Trust Center widgets, chatbots, modals, or tracking scripts mount on verification routes.
 */
export default function SiteChrome({ children }) {
  const pathname = usePathname() || "";
  const segments = useSelectedLayoutSegments();
  const isVerifyPortal =
    segments[0] === "verify" ||
    pathname === "/verify" ||
    pathname.startsWith("/verify/");

  if (isVerifyPortal) {
    return <main>{children}</main>;
  }

  return (
    <>
      <AnalyticsTracker />
      <SliderInitializer />
      <Header />
      <main>{children}</main>
      <Footer />
      <Chatbot />
      <TrialModal />
      <WhatsAppFloatingWidget />
    </>
  );
}
