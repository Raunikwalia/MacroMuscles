// Minimal email sender using Resend (https://resend.com) over HTTPS.
// Configure with RESEND_API_KEY and EMAIL_FROM (e.g. "MacroMuscles <no-reply@yourdomain.com>").
// If not configured, emails are skipped and a warning is logged.

const RESEND_URL = 'https://api.resend.com/emails';

function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function sendEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) {
    console.warn(`[email] Not configured (RESEND_API_KEY / EMAIL_FROM). Skipped: "${subject}"`);
    return false;
  }
  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text, html })
    });
    if (!res.ok) {
      console.error('[email] Send failed:', res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('[email] Send error:', err.message);
    return false;
  }
}

module.exports = { sendEmail, isEmailConfigured };
