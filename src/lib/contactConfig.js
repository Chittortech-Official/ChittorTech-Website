/**
 * Centralized Official ChittorTech Business Contact Constants
 * Official WhatsApp Business Number: +91 75974 51057
 */

export const OFFICIAL_WHATSAPP_DISPLAY = "+91 75974 51057";
export const OFFICIAL_WHATSAPP_NUMBER = "917597451057";
export const OFFICIAL_WHATSAPP_URL = `https://wa.me/${OFFICIAL_WHATSAPP_NUMBER}`;

export function getOfficialWhatsAppUrl(prefilledMessage = "") {
  if (!prefilledMessage) return OFFICIAL_WHATSAPP_URL;
  return `${OFFICIAL_WHATSAPP_URL}?text=${encodeURIComponent(prefilledMessage)}`;
}

