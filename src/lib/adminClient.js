"use client";

export function getCsrfTokenFromCookie() {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("ct_admin_csrf="));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : "";
}

export function getCsrfHeaders(extra = {}) {
  const csrf = getCsrfTokenFromCookie();
  return {
    "Content-Type": "application/json",
    ...(csrf ? { "x-csrf-token": csrf } : {}),
    ...extra,
  };
}

