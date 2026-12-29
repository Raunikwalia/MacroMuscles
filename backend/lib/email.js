// Email sender. The first configured provider is used:
//   1. Brevo (https://brevo.com) over HTTPS: BREVO_API_KEY + EMAIL_FROM.
//      Works on hosts that block SMTP ports (e.g. Render's free plan).
//      The EMAIL_FROM address must be a verified sender in Brevo.
//   2. SMTP (e.g. Gmail): SMTP_USER + SMTP_PASS (+ optional SMTP_HOST/SMTP_PORT, default Gmail).
//      For Gmail, SMTP_PASS must be a 16-character App Password, not the account password.
//   3. Resend (https://resend.com) over HTTPS: RESEND_API_KEY + EMAIL_FROM (needs a verified domain).
// If none is configured, emails are skipped and a warning is logged.

const nodemailer = require('nodemailer');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const RESEND_URL = 'https://api.resend.com/emails';

let transporter = null;

function useBrevo() {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

function useSmtp() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function useResend() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function isEmailConfigured() {
  return useBrevo() || useSmtp() || useResend();
}

function fromAddress() {
  return process.env.EMAIL_FROM || `MacroMuscles <${process.env.SMTP_USER}>`;
}

function replyToAddress() {
  return process.env.SUPPORT_EMAIL || parseAddress(fromAddress()).email;
}

// "MacroMuscles <a@b.com>" -> { name: 'MacroMuscles', email: 'a@b.com' }
function parseAddress(value) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || '');
  if (match) return { name: match[1].replace(/^"|"$/g, '') || undefined, email: match[2].trim() };
  return { email: String(value || '').trim() };
}

async function sendViaBrevo({ to, subject, text, html }) {
  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      sender: parseAddress(fromAddress()),
      to: (Array.isArray(to) ? to : [to]).map((email) => ({ email })),
      replyTo: { email: replyToAddress() },
      subject,
      textContent: text,
      ...(html ? { htmlContent: html } : {})
    })
  });
  if (!res.ok) {
    console.error('[email] Brevo send failed:', res.status, await res.text());
    return false;
  }
  return true;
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

async function sendViaSmtp({ to, subject, text, html }) {
  await getTransporter().sendMail({ from: fromAddress(), replyTo: replyToAddress(), to, subject, text, html });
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
    console.warn(`[email] Not configured (BREVO_API_KEY, SMTP_USER/SMTP_PASS or RESEND_API_KEY). Skipped: "${message.subject}"`);
    return false;
  }
  try {
    if (useBrevo()) return await sendViaBrevo(message);
    if (useSmtp()) return await sendViaSmtp(message);
    return await sendViaResend(message);
  } catch (err) {
    console.error('[email] Send error:', err.message);
    return false;
  }
}

// Logs which provider is active at startup; for SMTP it also checks the login.
async function verifyEmail() {
  if (useBrevo()) {
    console.log(`[email] Using Brevo, sending as ${parseAddress(fromAddress()).email}`);
    return;
  }
  if (!useSmtp()) return;
  try {
    await getTransporter().verify();
    console.log(`[email] SMTP ready as ${process.env.SMTP_USER}`);
  } catch (err) {
    console.error('[email] SMTP login failed:', err.message);
  }
}

module.exports = { sendEmail, isEmailConfigured, verifyEmail };
