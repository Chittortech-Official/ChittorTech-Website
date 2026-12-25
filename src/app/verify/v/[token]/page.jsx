import React from "react";
import VerifyPortalClient from "@/components/verify/VerifyPortalClient";

export const metadata = {
  title: "QR Credential Verification | ChittorTech",
  robots: { index: false, follow: false },
};

export default async function VerifyTokenPage({ params }) {
  const { token } = await params;
  return <VerifyPortalClient initialToken={token} />;
}

