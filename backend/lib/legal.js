// Privacy Policy and Terms of Use pages, served by the backend at /privacy and /terms.
// Review these before launch: they describe what the app actually does as of this version.

const EFFECTIVE_DATE = 'December 18, 2026';

function supportEmail() {
  return process.env.SUPPORT_EMAIL || 'techsupport.macromuscles@gmail.com';
}

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · MacroMuscles</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 720px; margin: 0 auto; padding: 32px 20px 64px; line-height: 1.6; color: #1a1a1a; background: #fff; }
  h1 { font-size: 28px; margin-bottom: 4px; }
  h2 { font-size: 19px; margin-top: 32px; }
  .muted { color: #666; font-size: 14px; }
  a { color: #E53935; }
  li { margin-bottom: 6px; }
  @media (prefers-color-scheme: dark) { body { background: #000; color: #eee; } .muted { color: #999; } }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

function privacyPolicy() {
  const email = supportEmail();
  return page('Privacy Policy', `
<h1>Privacy Policy</h1>
<p class="muted">Effective ${EFFECTIVE_DATE}</p>

<p>This policy explains what information the MacroMuscles app ("MacroMuscles", "we", "us") collects, how it is used, and the choices you have. If you have questions, contact us at <a href="mailto:${email}">${email}</a>.</p>

<h2>Information we collect</h2>
<ul>
  <li><strong>Account information:</strong> your name, email address and password. Passwords are stored only as a secure one-way hash.</li>
  <li><strong>Profile and body information you enter:</strong> display name, bio, profile photo, height, weight, age, body measurements (such as weight, body fat, and waist size), and workout preferences.</li>
  <li><strong>Activity you log:</strong> workouts (including which muscle groups you trained), challenge results, personal bests, calorie and nutrition entries, goals, streaks and statistics.</li>
  <li><strong>Social content:</strong> workouts you share, captions, photos you attach, comments, likes, friend requests, and blocks and reports you make.</li>
</ul>
<p>We do not collect your location, contacts, or advertising identifiers, and we do not use third-party analytics or advertising trackers.</p>

<h2>How we use information</h2>
<ul>
  <li>To provide the app: storing your workouts, nutrition and progress, and showing your stats, streaks and achievements.</li>
  <li>To run the social features: showing your shared workouts to the people you choose (friends or everyone) and showing you theirs.</li>
  <li>To keep the community safe: reviewing reports and removing content or accounts that break our Terms of Use.</li>
  <li>To send account emails, such as password reset codes.</li>
</ul>
<p>We do not sell your personal information and do not share it with advertisers.</p>

<h2>Who can see your information</h2>
<ul>
  <li>Your health and body data (measurements, weight, nutrition, goals) is private to you.</li>
  <li>Your name, profile photo, bio and basic stats are visible to other signed-in users who view your profile, unless one of you has blocked the other.</li>
  <li>Shared workouts are visible according to the visibility you choose: friends only, or everyone.</li>
  <li>Your email address is never shown to other users.</li>
</ul>

<h2>Service providers</h2>
<p>We use service providers to run the app: cloud hosting for our servers and database, and an email delivery provider for account emails. They process data only on our behalf and only to provide those services.</p>

<h2>Data retention and deletion</h2>
<p>We keep your information for as long as your account exists. You can delete your account at any time in the app under <strong>Settings &rarr; Delete Account</strong>. This permanently deletes your account and the data associated with it, including your profile, workouts, nutrition logs, measurements, shared posts, comments and likes. You can also email us to request deletion.</p>

<h2>Security</h2>
<p>Data is sent over encrypted connections (HTTPS), passwords are hashed, and access to your private data requires you to be signed in. No system is perfectly secure, but we work to protect your information.</p>

<h2>Children</h2>
<p>MacroMuscles is not directed to children under 13, and we do not knowingly collect information from them. If you believe a child has created an account, contact us and we will delete it.</p>

<h2>Your rights</h2>
<p>Depending on where you live, you may have the right to access, correct, export or delete your personal information. Most of this can be done in the app; for anything else, email <a href="mailto:${email}">${email}</a>.</p>

<h2>Changes</h2>
<p>If we change this policy, we will update the effective date above and, for significant changes, notify you in the app.</p>
`);
}

function termsOfUse() {
  const email = supportEmail();
  return page('Terms of Use', `
<h1>Terms of Use</h1>
<p class="muted">Effective ${EFFECTIVE_DATE}</p>

<p>By creating an account or using MacroMuscles, you agree to these terms. If you do not agree, do not use the app.</p>

<h2>Health disclaimer</h2>
<p>MacroMuscles provides general fitness and nutrition information for educational purposes only. It is <strong>not medical advice</strong> and is not a substitute for advice from a doctor, dietitian or other qualified professional. Consult a professional before starting a new exercise program or diet, especially if you have a medical condition, are pregnant, or take medication. Stop exercising and seek help if you feel pain, dizziness or shortness of breath. You use the workouts, challenges and diet plans at your own risk.</p>

<h2>Your account</h2>
<ul>
  <li>You must be at least 13 years old to use the app.</li>
  <li>You are responsible for keeping your password secure and for activity on your account.</li>
  <li>You may delete your account at any time in Settings.</li>
</ul>

<h2>Community rules: zero tolerance for objectionable content</h2>
<p>There is no tolerance for objectionable content or abusive users. You may not post, share or send content that:</p>
<ul>
  <li>harasses, bullies, threatens or intimidates anyone;</li>
  <li>is hateful or discriminatory based on race, ethnicity, religion, gender, sexual orientation, disability or any other protected characteristic;</li>
  <li>is sexually explicit or contains nudity;</li>
  <li>depicts or promotes violence, self-harm, or eating disorders;</li>
  <li>is spam, a scam, or impersonates someone else;</li>
  <li>is illegal or infringes someone else's rights.</li>
</ul>
<p>You can report any post, comment or user from within the app, and block users so you no longer see each other. We review reports within 24 hours and will remove offending content and suspend or remove users who violate these rules. Content that receives multiple reports may be hidden automatically while it is reviewed.</p>

<h2>Your content</h2>
<p>You own the content you post. You give us permission to store and display it within the app so the app can work (for example, showing your shared workout to your friends). We may remove content that violates these terms.</p>

<h2>Availability and changes</h2>
<p>The app is provided "as is" without warranties. We may change, suspend or discontinue features at any time. To the fullest extent permitted by law, we are not liable for any indirect or consequential damages, or for any injury resulting from use of the workouts or diet plans in the app.</p>

<h2>Termination</h2>
<p>We may suspend or terminate accounts that violate these terms.</p>

<h2>Contact</h2>
<p>Questions or concerns: <a href="mailto:${email}">${email}</a>.</p>
`);
}

// Support page: the App Store "Support URL"
function supportPage() {
  const email = supportEmail();
  return page('Support', `
<h1>MacroMuscles Support</h1>
<p>Need help, found a bug, or have feedback? Email us at <a href="mailto:${email}">${email}</a> and we'll get back to you, usually within 2 business days.</p>

<h2>Common questions</h2>
<ul>
  <li><strong>I forgot my password.</strong> On the login screen tap <em>Forgot password</em> and enter your account email. We'll send a 6-digit code that works for 15 minutes. Check your spam folder if it doesn't arrive.</li>
  <li><strong>How are my calorie and macro targets set?</strong> From your body weight and goal (cut, maintain or bulk) in Diet &rarr; My Plan. You can edit them at any time.</li>
  <li><strong>Why didn't my workout update my streak or body map?</strong> A workout is saved when you finish it. Guided workouts count an exercise once you've done at least half of it. Make sure you're connected to the internet when you finish.</li>
  <li><strong>How do I report or block someone?</strong> Tap the &hellip; menu on a post, comment or profile and choose Report or Block. In the app you can also use Settings &rarr; Report a Safety Concern.</li>
  <li><strong>How do I delete my account?</strong> Settings &rarr; Delete Account. This permanently removes your account and all of your data.</li>
</ul>

<h2>Health notice</h2>
<p>MacroMuscles provides general fitness and nutrition information, not medical advice. Talk to a doctor before starting a new diet or exercise program.</p>

<p class="muted"><a href="/privacy">Privacy Policy</a> &middot; <a href="/terms">Terms of Use</a></p>
`);
}

module.exports = { privacyPolicy, termsOfUse, supportPage };
