import React from "react";
import VerifyPortalClient from "@/components/verify/VerifyPortalClient";

export const metadata = {
  title: "Verify Credential | ChittorTech Official Verification Portal",
  description: "Verify official ChittorTech internship letters, completion certificates, and employment documents.",
  robots: { index: false, follow: false },
};

export default function VerifyPage() {
  return <VerifyPortalClient />;
}

