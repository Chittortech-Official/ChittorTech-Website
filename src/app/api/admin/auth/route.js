import crypto from "crypto";
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import nodemailer from "nodemailer";
import { checkPersistentRateLimit } from "@/lib/credentialService";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_CSRF_COOKIE,
  signAdminSession,
  verifyAdminSessionCookie,
  revokeAdminSession,
  buildSessionCookieOptions,
  buildCsrfCookieOptions,
  timingSafeEqualStr,
} from "@/lib/adminSession";

export async function GET(req) {
  const cookieVal = req.cookies?.get?.(ADMIN_SESSION_COOKIE)?.value || "";
  const verified = await verifyAdminSessionCookie(cookieVal);
  if (!verified.ok) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    csrfToken: verified.session.csrf,
  });
}

function getTransporter() {
  const smtpHost = (process.env.SMTP_HOST || "smtpout.secureserver.net").trim();
  const smtpPort = Number(String(process.env.SMTP_PORT || "465").trim()) || 465;
  const smtpSecureEnv = (process.env.SMTP_SECURE || "").trim().toLowerCase();
  const smtpSecure = smtpSecureEnv ? smtpSecureEnv === "true" : smtpPort === 465;
  const smtpUser = (process.env.SMTP_USER || "business@chittortech.in").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  const smtpFrom = (process.env.SMTP_FROM || "").trim() || `"ChittorTech Security" <${smtpUser}>`;

  if (!smtpPass) {
    throw new Error("Server SMTP_PASS environment variable is not configured.");
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { rejectUnauthorized: false },
  });

  return { transporter, smtpFrom, smtpUser };
}

// In-memory fallback for ultra-fast OTP verification
let localOtpCache = {
  otp: "",
  expiresAt: 0,
};

export async function POST(req) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16);

    const body = await req.json();
    const { action } = body;

    // ─── 1. VALIDATE ACCESS KEY & REQUEST 2FA OTP FOR WEB ADMIN PORTAL ───
    if (action === "admin_request_otp") {
      const rate = await checkPersistentRateLimit(`auth_req_${ipHash}`, 5, 10 * 60 * 1000);
      if (!rate.allowed) {
        return NextResponse.json(
          { status: "error", msg: "Too many OTP requests. Please wait 10 minutes and try again." },
          { status: 429 }
        );
      }
      const serverKey = process.env.ADMIN_ACCESS_KEY || "";
      if (!serverKey) {
        return NextResponse.json(
          { status: "error", msg: "Server ADMIN_ACCESS_KEY is not configured." },
          { status: 503 }
        );
      }
      const providedKey = String(body.accessKey || "").trim();
      if (!timingSafeEqualStr(providedKey, serverKey)) {
        return NextResponse.json(
          { status: "error", msg: "Incorrect access key." },
          { status: 401 }
        );
      }

      const otp = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

      localOtpCache = { otp, expiresAt };

      if (adminDb) {
        try {
          await adminDb.collection("admin_security").doc("otp_session").set({
            otp,
            expiresAt,
            createdAt: new Date(),
          });
        } catch (dbErr) {
          console.warn("Firestore OTP write notice:", dbErr.message);
        }
      }

      // Dispatch Clean Branded Web Admin OTP Email
      let delivered = false;
      let smtpFailureReason = "";
      try {
        const { transporter, smtpFrom } = getTransporter();
        const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ChittorTech Admin 2FA Code</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
    .container { max-width: 500px; margin: 24px auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 28px 24px; text-align: center; color: #ffffff; }
    .badge { display: inline-block; background: #2563eb; color: #fff; font-size: 11px; font-weight: 800; letter-spacing: 0.8px; padding: 4px 12px; border-radius: 20px; text-transform: uppercase; margin-bottom: 10px; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; }
    .content { padding: 30px 24px; text-align: center; }
    .desc { font-size: 13.5px; color: #475569; line-height: 1.6; margin: 0 0 16px; }
    .otp-box { background: #eff6ff; border: 2px dashed #2563eb; border-radius: 12px; padding: 18px 20px; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #1d4ed8; display: inline-block; margin: 12px 0 16px; font-family: 'Courier New', monospace; }
    .expiry { font-size: 12px; color: #dc2626; font-weight: 700; margin-bottom: 20px; }
    .security-note { font-size: 12px; color: #64748b; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 16px; text-align: left; }
    .footer { background: #f8fafc; padding: 16px 20px; text-align: center; font-size: 11.5px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">🌐 Web Admin Terminal</div>
      <h1>ChittorTech™ CRM Security</h1>
    </div>
    <div class="content">
      <p class="desc">A sign-in request was initiated on the <strong>ChittorTech Web Admin Dashboard</strong>. Use the 6-digit one-time code below to complete your authentication:</p>
      <div class="otp-box">${otp}</div>
      <div class="expiry">⏳ Valid for 5 minutes only</div>
      <div class="security-note">
        <strong>Security Notice:</strong> Never share this code. If you did not initiate this login request on chittortech.in, ignore this notice. Your account remains encrypted.
      </div>
    </div>
    <div class="footer">
      Official Security Dispatch · ChittorTech (chittortech.in)<br>
      Sender: business@chittortech.in
    </div>
  </div>
</body>
</html>`;

        await transporter.sendMail({
          from: smtpFrom,
          to: "kushsharma.cor@gmail.com, lavsharma.cor@gmail.com",
          subject: `🔐 ChittorTech Admin 2FA Code: ${otp}`,
          html: htmlBody,
        });
        delivered = true;
      } catch (mailErr) {
        smtpFailureReason = `${mailErr.code || "SMTP_ERROR"}: ${mailErr.message}`;
        console.error("SMTP 2FA dispatch error:", smtpFailureReason);
        // Resilient Fallback to Google Apps Script Email Engine
        try {
          const gasRes = await fetch(
            "https://script.google.com/macros/s/AKfycbw3HX0WJnCd93uFc3j8dxdH0g4h1HCOTgUwumb0akAUYjx211OalMmOl9Al96kV6OEU/exec",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: "ChittorTech Administrator",
                email: "kushsharma.cor@gmail.com",
                contact: "N/A",
                message: `Your ChittorTech Admin 2FA Code is: ${otp} (Valid for 5 minutes).`,
                source: "Admin Portal 2FA",
              }),
            }
          );
          if (gasRes.ok) {
            const gasText = await gasRes.text();
            if (!gasText.includes("<html") && !gasText.includes("error")) {
              delivered = true;
            }
          }
        } catch (gasErr) {
          console.error("Apps Script 2FA fallback error:", gasErr.message);
        }
      }

      if (!delivered) {
        return NextResponse.json(
          {
            status: "error",
            msg: "Unable to dispatch verification code email right now. Please verify mail transport configuration and retry.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        status: "success",
        msg: "Verification code sent to registered administrator email via business@chittortech.in.",
      });
    }

    // ─── 2. VERIFY 2FA OTP ───
    if (action === "admin_verify_otp") {
      const rate = await checkPersistentRateLimit(`auth_otp_${ipHash}`, 5, 10 * 60 * 1000);
      if (!rate.allowed) {
        return NextResponse.json(
          { status: "error", verified: false, msg: "Too many OTP verification attempts. Please wait 10 minutes." },
          { status: 429 }
        );
      }
      const entered = String(body.enteredOtp || "").trim();
      let storedOtp = localOtpCache.otp;
      let expiresAt = localOtpCache.expiresAt;

      if (adminDb) {
        try {
          const doc = await adminDb.collection("admin_security").doc("otp_session").get();
          if (doc.exists) {
            const data = doc.data();
            storedOtp = data.otp || storedOtp;
            expiresAt = data.expiresAt || expiresAt;
          }
        } catch (dbErr) {}
      }

      if (!storedOtp || Date.now() > expiresAt) {
        return NextResponse.json({
          status: "error",
          verified: false,
          msg: "Verification code expired or not found. Please request a new code.",
        });
      }

      if (storedOtp === entered) {
        localOtpCache = { otp: "", expiresAt: 0 };
        if (adminDb) {
          try {
            await adminDb.collection("admin_security").doc("otp_session").delete();
          } catch (e) {}
        }

        const signed = signAdminSession();
        const res = NextResponse.json({
          status: "success",
          verified: true,
          csrfToken: signed.csrfToken,
        });
        res.cookies.set(ADMIN_SESSION_COOKIE, signed.cookieValue, buildSessionCookieOptions());
        res.cookies.set(ADMIN_CSRF_COOKIE, signed.csrfToken, buildCsrfCookieOptions());
        return res;
      } else {
        return NextResponse.json({
          status: "error",
          verified: false,
          msg: "Incorrect verification code. Please check your email and try again.",
        });
      }
    }

    // ─── 3. LOGOUT & REVOKE SESSION ───
    if (action === "admin_logout") {
      const cookieVal = req.cookies?.get?.(ADMIN_SESSION_COOKIE)?.value || "";
      const verified = await verifyAdminSessionCookie(cookieVal);
      if (verified.ok) {
        await revokeAdminSession(verified.session.sid);
      }
      const res = NextResponse.json({ status: "success" });
      res.cookies.set(ADMIN_SESSION_COOKIE, "", buildSessionCookieOptions(0));
      res.cookies.set(ADMIN_CSRF_COOKIE, "", buildCsrfCookieOptions(0));
      return res;
    }

    // ─── 4. RECOVER MASTER ACCESS KEY ───
    if (action === "admin_recover_key") {
      const rate = await checkPersistentRateLimit(`auth_rec_${ipHash}`, 3, 15 * 60 * 1000);
      if (!rate.allowed) {
        return NextResponse.json(
          { status: "error", msg: "Too many key recovery attempts. Please wait 15 minutes." },
          { status: 429 }
        );
      }
      const rawEmail = (body.email || "").trim().toLowerCase();
      const authorizedAdmins = ["kushsharma.cor@gmail.com", "lavsharma.cor@gmail.com", "business@chittortech.in"];

      if (!authorizedAdmins.includes(rawEmail)) {
        return NextResponse.json({
          status: "error",
          msg: "Unauthorized email. Key recovery is restricted to registered admins.",
        });
      }

      const masterKey = process.env.ADMIN_ACCESS_KEY || "";
      if (!masterKey) {
        return NextResponse.json({
          status: "error",
          msg: "Server ADMIN_ACCESS_KEY is not configured.",
        }, { status: 503 });
      }

      try {
        const { transporter, smtpFrom } = getTransporter();
        await transporter.sendMail({
          from: smtpFrom,
          to: "kushsharma.cor@gmail.com, lavsharma.cor@gmail.com",
          subject: `🔑 ChittorTech Master Admin Key Recovery`,
          html: `<div style="font-family: -apple-system, sans-serif; padding: 24px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; max-width: 500px; margin: 20px auto;">
            <h2 style="color: #0f172a; margin-top: 0;">ChittorTech Admin Key Recovery</h2>
            <p style="color: #475569; font-size: 14px;">Your Master Admin Access Key for ChittorTech Web Portal is:</p>
            <div style="font-size: 30px; font-weight: bold; color: #1d4ed8; letter-spacing: 5px; padding: 12px 20px; background: #eff6ff; display: inline-block; border-radius: 8px; border: 1px dashed #2563eb; margin: 10px 0 16px;">${masterKey}</div>
            <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">Dispatched securely via business@chittortech.in on Vercel Serverless.</p>
          </div>`,
        });
      } catch (smtpErr) {
        console.warn("SMTP key recovery notice:", smtpErr.message);
      }

      return NextResponse.json({
        status: "success",
        msg: "Master Access Key has been dispatched to your email inbox.",
      });
    }

    return NextResponse.json({ status: "error", msg: "Invalid action." }, { status: 400 });
  } catch (error) {
    console.error("Vercel /api/admin/auth error:", error);
    return NextResponse.json({ status: "error", msg: error.message }, { status: 500 });
  }
}
