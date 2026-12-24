// Email sender. Two providers, picked by which env vars are set:
//   1. SMTP (e.g. Gmail): SMTP_USER + SMTP_PASS (+ optional SMTP_HOST/SMTP_PORT, default Gmail).
//      For Gmail, SMTP_PASS must be a 16-character App Password, not the account password.
//   2. Resend (https://resend.com): RESEND_API_KEY + EMAIL_FROM (needs a verified domain).
// If neither is configured, emails are skipped and a warning is logged.

const nodemailer = require('nodemailer');

const RESEND_URL = 'https://api.resend.com/emails';

let transporter = null;

function useSmtp() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function useResend() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function isEmailConfigured() {
  return useSmtp() || useResend();
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS.replace(/\s+/g, '') }
    });
  }
  return transporter;
}

function fromAddress() {
  return process.env.EMAIL_FROM || `MacroMuscles <${process.env.SMTP_USER}>`;
}

async function sendViaSmtp({ to, subject, text, html }) {
  await getTransporter().sendMail({
    from: fromAddress(),
    replyTo: process.env.SUPPORT_EMAIL || process.env.SMTP_USER,
    to,
    subject,
    text,
    html
  });
  return true;
}

async function sendViaResend({ to, subject, text, html }) {
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text, html })
  });
  if (!res.ok) {
    console.error('[email] Resend send failed:', res.status, await res.text());
    return false;
  }
  return true;
}

async function sendEmail(message) {
  if (!isEmailConfigured()) {
    console.warn(`[email] Not configured (SMTP_USER/SMTP_PASS or RESEND_API_KEY/EMAIL_FROM). Skipped: "${message.subject}"`);
    return false;
  }
  try {
    return useSmtp() ? await sendViaSmtp(message) : await sendViaResend(message);
  } catch (err) {
    console.error('[email] Send error:', err.message);
    return false;
  }
}

// Checks the SMTP login at startup so a bad App Password shows up in the logs right away.
async function verifyEmail() {
  if (!useSmtp()) return;
  try {
    await getTransporter().verify();
    console.log(`[email] SMTP ready as ${process.env.SMTP_USER}`);
  } catch (err) {
    console.error('[email] SMTP login failed:', err.message);
  }
}

module.exports = { sendEmail, isEmailConfigured, verifyEmail };
