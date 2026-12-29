require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const db = require('./lib/db');
const { sendEmail, verifyEmail } = require('./lib/email');
const { privacyPolicy, termsOfUse, supportPage } = require('./lib/legal');
const { adminPage } = require('./lib/adminPage');
const { groupsForName, cleanGroups, isCardio } = require('./lib/muscles');
const {
  METRICS, GOAL_TYPES, WORKOUT_SPLITS, CARDIO_TYPES, DIET_PREFERENCES, REPORT_REASONS, VISIBILITIES, MEALS
} = require('./lib/constants');

const { query, one, insert, transaction, list } = db;

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const { JWT_SECRET, ADMIN_KEY, ADMIN_EMAIL } = process.env;
const DATABASE_URL = process.env.DATABASE_URL || process.env.MYSQL_URL;
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

if (!JWT_SECRET || !DATABASE_URL) {
  console.error('Missing required environment variables: JWT_SECRET and DATABASE_URL must be set.');
  process.exit(1);
}
if (JWT_SECRET.length < 32) {
  console.warn('Warning: JWT_SECRET should be a long random string (32+ characters).');
}

// How many distinct reports hide a post/comment automatically until reviewed
const AUTO_HIDE_REPORT_THRESHOLD = 3;
const MAX_POST_IMAGE_CHARS = 4 * 1024 * 1024;       // base64 data URI, ~3MB image
const MAX_PROFILE_PICTURE_CHARS = 1.5 * 1024 * 1024; // ~1MB image
const BCRYPT_ROUNDS = 12;

const app = express();
app.set('trust proxy', 1); // Render/Fly sit behind a proxy; needed for per-IP rate limits
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '6mb' }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Wrap async route handlers so rejected promises reach the error handler
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const isId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);
const dayDiff = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');
const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');
const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isDuplicate = (err) => err && err.code === 'ER_DUP_ENTRY';
const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

function num(value, { min = -Infinity, max = Infinity } = {}) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return NaN;
  return n;
}

function badRequest(res, message) {
  return res.status(400).json({ message });
}

function isImageDataUri(s) {
  return typeof s === 'string' && /^data:image\/(jpeg|jpg|png|webp|heic|heif);base64,/i.test(s);
}

function publicUser(user) {
  if (!user) return null;
  const { password, reset_code_hash, reset_code_expires, reset_attempts, banned, ...rest } = user;
  return rest;
}

// JSON columns normally arrive parsed; be tolerant of drivers/hosts that return text
function groups(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
}
const withGroups = (row) => ({ ...row, muscle_groups: groups(row.muscle_groups) });

// Streak shown to the user: it lapses if the last workout was before yesterday
function effectiveStreak(stats, today) {
  if (!stats || !stats.current_streak) return 0;
  const last = stats.last_workout_day || (stats.last_workout_date ? utcDay(new Date(stats.last_workout_date)) : null);
  if (!last) return 0;
  return dayDiff(last, today) <= 1 ? stats.current_streak : 0;
}

const PAIR = '((user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?))';

async function relationshipBetween(me, other) {
  if (String(me) === String(other)) return 'self';
  const link = await one(`SELECT user_id, status FROM friends WHERE ${PAIR} LIMIT 1`, [me, other, other, me]);
  if (!link || link.status === 'rejected') return 'none';
  if (link.status === 'accepted') return 'friends';
  return String(link.user_id) === String(me) ? 'outgoing' : 'incoming';
}

async function areFriends(a, b) {
  return Boolean(await one(`SELECT 1 AS ok FROM friends WHERE status = 'accepted' AND ${PAIR} LIMIT 1`, [a, b, b, a]));
}

// Accepted friends of a user: [{ id, name }]
async function getFriends(userId) {
  const rows = await query(
    `SELECT u._id AS id, u.name
       FROM friends f
       JOIN users u ON u._id = IF(f.user_id = ?, f.friend_id, f.user_id)
      WHERE f.status = 'accepted' AND (f.user_id = ? OR f.friend_id = ?)`,
    [userId, userId, userId]
  );
  const seen = new Set();
  return rows.filter((r) => (seen.has(r.id) ? false : seen.add(r.id)));
}

// Friend requests waiting for this user to answer
async function getPendingRequests(userId) {
  return query(
    `SELECT f._id AS id, u._id AS user_id, u.name, f.created_at
       FROM friends f
       JOIN users u ON u._id = f.user_id
      WHERE f.friend_id = ? AND f.status = 'pending'
      ORDER BY f.created_at DESC`,
    [userId]
  );
}

async function deleteFriendship(a, b) {
  await query(`DELETE FROM friends WHERE ${PAIR}`, [a, b, b, a]);
}

// IDs of every user that `userId` has blocked or been blocked by
async function getHiddenUserIds(userId) {
  const rows = await query('SELECT blocker_id, blocked_id FROM blocks WHERE blocker_id = ? OR blocked_id = ?', [userId, userId]);
  return rows.map((b) => (String(b.blocker_id) === String(userId) ? b.blocked_id : b.blocker_id));
}

async function isBlockedEitherWay(a, b) {
  return Boolean(await one(
    'SELECT 1 AS ok FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1',
    [a, b, b, a]
  ));
}

const userExists = async (id) => Boolean(await one('SELECT 1 AS ok FROM users WHERE _id = ?', [id]));
const getPost = (id) => one('SELECT * FROM shared_workouts WHERE _id = ?', [id]);
const getStats = (userId) => one('SELECT * FROM user_statistics WHERE user_id = ?', [userId]);

// Can `me` see this shared post?
async function canViewPost(me, post) {
  if (!post || post.hidden) return false;
  if (String(post.user_id) === String(me)) return true;
  if (await isBlockedEitherWay(me, post.user_id)) return false;
  if (post.visibility === 'public') return true;
  if (post.visibility === 'friends') return areFriends(me, post.user_id);
  return false;
}

// Removes posts with their likes, comments and comment likes
async function deletePosts(postIds, conn) {
  if (!postIds.length) return;
  const ids = list(postIds);
  await query(
    'DELETE FROM comment_likes WHERE comment_id IN (SELECT _id FROM workout_comments WHERE shared_workout_id IN (?))',
    [ids], conn
  );
  await query('DELETE FROM workout_comments WHERE shared_workout_id IN (?)', [ids], conn);
  await query('DELETE FROM workout_likes WHERE shared_workout_id IN (?)', [ids], conn);
  await query('DELETE FROM shared_workouts WHERE _id IN (?)', [ids], conn);
}

async function getCommentsForPost(postId, currentUserId, excludeUserIds) {
  const rows = await query(
    `SELECT c._id AS id, c.user_id, u.name AS user_name, c.comment, c.created_at,
            rc._id AS reply_id, ru.name AS reply_user_name,
            (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c._id) AS likes_count,
            EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c._id AND cl.user_id = ?) AS is_liked
       FROM workout_comments c
       JOIN users u ON u._id = c.user_id
       LEFT JOIN workout_comments rc ON rc._id = c.reply_to
       LEFT JOIN users ru ON ru._id = rc.user_id
      WHERE c.shared_workout_id = ? AND c.hidden = 0 AND c.user_id NOT IN (?)
      ORDER BY c.created_at ASC`, // oldest first, like a conversation
    [currentUserId, postId, list(excludeUserIds)]
  );
  return rows.map((c) => ({
    id: c.id,
    user_id: c.user_id,
    user_name: c.user_name,
    comment: c.comment,
    reply_to: c.reply_id || null,
    replyTo: c.reply_id && c.reply_user_name ? { user_name: c.reply_user_name } : null,
    likesCount: Number(c.likes_count) || 0,
    isLiked: Boolean(Number(c.is_liked)),
    created_at: c.created_at
  }));
}

function buildAchievements(stats) {
  const s = stats || {};
  const achievements = [];
  const streak = s.longest_streak || 0;
  const workouts = s.total_workouts || 0;
  if (streak >= 7) achievements.push({ type: 'streak', level: 'bronze', description: '7-day streak!' });
  if (streak >= 30) achievements.push({ type: 'streak', level: 'silver', description: '30-day streak!' });
  if (streak >= 100) achievements.push({ type: 'streak', level: 'gold', description: '100-day streak!' });
  if (workouts >= 10) achievements.push({ type: 'workouts', level: 'bronze', description: '10 workouts!' });
  if (workouts >= 50) achievements.push({ type: 'workouts', level: 'silver', description: '50 workouts!' });
  if (workouts >= 200) achievements.push({ type: 'workouts', level: 'gold', description: '200 workouts!' });
  return achievements;
}

const BADGES = [
  { id: 'first_workout', name: 'First Workout', description: 'Complete your first workout', icon: 'trophy', color: '#f39c12', test: (s) => s.total_workouts >= 1 },
  { id: 'consistency', name: 'Consistency', description: 'Work out 3 days in a row', icon: 'flame', color: '#E53935', test: (s) => s.longest_streak >= 3 },
  { id: 'week_warrior', name: 'Week Warrior', description: 'Work out 7 days in a row', icon: 'calendar', color: '#8e44ad', test: (s) => s.longest_streak >= 7 },
  { id: 'ten_workouts', name: 'Dedicated', description: 'Complete 10 workouts', icon: 'barbell', color: '#0097e6', test: (s) => s.total_workouts >= 10 },
  { id: 'fifty_workouts', name: 'Machine', description: 'Complete 50 workouts', icon: 'medal', color: '#44bd32', test: (s) => s.total_workouts >= 50 },
  { id: 'ten_hours', name: 'Ten Hours', description: 'Train for 10 hours in total', icon: 'time', color: '#00a8a8', test: (s) => s.total_workout_time >= 600 },
  { id: 'calorie_crusher', name: 'Calorie Crusher', description: 'Burn 10,000 calories', icon: 'flash', color: '#e67e22', test: (s) => s.total_calories_burned >= 10000 }
];

function buildBadges(stats) {
  const s = {
    total_workouts: 0, longest_streak: 0, total_workout_time: 0, total_calories_burned: 0,
    ...(stats || {})
  };
  return BADGES.map(({ test, ...badge }) => ({ ...badge, earned: Boolean(test(s)) }));
}

function computeLevel(stats) {
  if (!stats) return { level: 1, experience_points: 0 };
  const experience_points =
    (stats.total_workouts || 0) * 100 +
    (stats.total_workout_time || 0) * 2 +
    Math.floor((stats.total_calories_burned || 0) / 10) +
    (stats.longest_streak || 0) * 20;
  return { level: Math.floor(experience_points / 1000) + 1, experience_points };
}

// ---------------------------------------------------------------------------
// Rate limits
// ---------------------------------------------------------------------------

const limitMessage = { message: 'Too many attempts. Please wait a few minutes and try again.' };
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: limitMessage });
const resetLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: limitMessage });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests. Slow down a little.' } });
// Per account (all write routes sit behind auth), so people sharing a carrier/gym IP don't throttle each other.
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => (req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip)), message: { message: 'You are doing that too often. Try again in a minute.' } });

app.use('/api', apiLimiter);

// ---------------------------------------------------------------------------
// Auth middleware
// ---------------------------------------------------------------------------

const authenticateToken = ah(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'No Token Provided' });

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Invalid Token' });
  }

  // Make sure the account still exists and is not suspended
  const user = isId(String(payload.id)) ? await one('SELECT _id, name, banned FROM users WHERE _id = ?', [String(payload.id)]) : null;
  if (!user) return res.status(401).json({ message: 'Invalid Token' });
  if (user.banned) return res.status(401).json({ message: 'This account has been suspended.' });

  req.user = { id: String(user._id), name: user.name };
  next();
});

// For routes like /api/x/:userId that only ever return the caller's own data
function selfOnly(req, res, next) {
  if (req.params.userId !== req.user.id) {
    return res.status(403).json({ message: 'You can only access your own data' });
  }
  next();
}

function requireAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];
  if (!ADMIN_KEY) return res.status(404).json({ message: 'Not found' });
  const a = Buffer.from(String(key || ''));
  const b = Buffer.from(ADMIN_KEY);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  next();
}

// ---------------------------------------------------------------------------
// Public pages
// ---------------------------------------------------------------------------

app.get('/', (req, res) => res.type('text').send('MacroMuscles API'));
app.get('/privacy', (req, res) => res.type('html').send(privacyPolicy()));
app.get('/terms', (req, res) => res.type('html').send(termsOfUse()));
app.get('/support', (req, res) => res.type('html').send(supportPage()));
app.get('/admin', (req, res) => res.type('html').send(adminPage()));
// commit: the deployed git commit (Render sets RENDER_GIT_COMMIT), to confirm which build is live
app.get('/api/health', (req, res) => res.json({
  status: 'ok',
  message: 'Server is running',
  commit: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || null,
  features: ['food-log']
}));

// ---------------------------------------------------------------------------
// Public auth routes
// ---------------------------------------------------------------------------

app.post('/api/register', authLimiter, ah(async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!name || !email || !password) return badRequest(res, 'All fields are required');
  if (name.length > 50) return badRequest(res, 'Name must be 50 characters or fewer');
  if (!isEmail(email)) return badRequest(res, 'Please enter a valid email address');
  if (password.length < 8) return badRequest(res, 'Password must be at least 8 characters');
  if (password.length > 128) return badRequest(res, 'Password is too long');
  if (req.body.accepted_terms !== true) {
    return badRequest(res, 'You must agree to the Terms of Use and Privacy Policy');
  }

  if (await one('SELECT 1 AS ok FROM users WHERE email = ?', [email])) return badRequest(res, 'Email already in use');

  const hash = await hashPassword(password);
  let userId;
  try {
    userId = await transaction(async (conn) => {
      const id = await insert('users', { name, email, password: hash, accepted_terms_at: new Date() }, conn);
      await insert('user_profiles', { user_id: id, display_name: name, avatar_initial: name[0].toUpperCase() }, conn);
      return id;
    });
  } catch (err) {
    if (isDuplicate(err)) return badRequest(res, 'Email already in use');
    throw err;
  }

  res.status(201).json({ message: 'User registered successfully', userId });
}));

app.post('/api/login', authLimiter, ah(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!email || !password) return badRequest(res, 'Email and password are required');

  const user = await one('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  if (user.banned) return res.status(401).json({ message: 'This account has been suspended.' });

  const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ message: 'Login successful', user: publicUser(user), token });
}));

// Step 1: email a 6-digit reset code. Always answers the same way so it can't be
// used to discover which emails have accounts.
app.post('/api/forgot-password', resetLimiter, ah(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!email || !isEmail(email)) return badRequest(res, 'Please enter a valid email address.');

  const genericReply = { message: 'If an account exists for that email, we sent a 6-digit reset code. It expires in 15 minutes.' };

  const user = await one('SELECT _id, banned FROM users WHERE email = ?', [email]);
  if (!user || user.banned) return res.json(genericReply);

  const code = String(crypto.randomInt(100000, 1000000));
  await query(
    'UPDATE users SET reset_code_hash = ?, reset_code_expires = ?, reset_attempts = 0 WHERE _id = ?',
    [await bcrypt.hash(code, 10), new Date(Date.now() + 15 * 60 * 1000), user._id]
  );

  const sent = await sendEmail({
    to: email,
    subject: 'Your MacroMuscles password reset code',
    text: `Your MacroMuscles password reset code is ${code}\n\nIt expires in 15 minutes. If you didn't ask to reset your password, you can ignore this email.`,
    html: `<p>Your MacroMuscles password reset code is</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in 15 minutes. If you didn't ask to reset your password, you can ignore this email.</p>`
  });
  if (!sent && !IS_PROD) {
    console.log(`[dev] Password reset code for ${email}: ${code}`);
  }

  res.json(genericReply);
}));

// Step 2: set a new password using the code
app.post('/api/reset-password', resetLimiter, ah(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = String(req.body.code || '').trim();
  const newPassword = typeof req.body.new_password === 'string' ? req.body.new_password : '';
  const invalid = () => badRequest(res, 'That code is invalid or has expired. Request a new one.');

  if (!email || !/^\d{6}$/.test(code)) return invalid();
  if (newPassword.length < 8) return badRequest(res, 'Password must be at least 8 characters');
  if (newPassword.length > 128) return badRequest(res, 'Password is too long');

  const user = await one('SELECT _id, reset_code_hash, reset_code_expires, reset_attempts FROM users WHERE email = ?', [email]);
  if (!user || !user.reset_code_hash || !user.reset_code_expires || new Date(user.reset_code_expires) < new Date()) {
    return invalid();
  }
  if (user.reset_attempts >= 5) {
    await query('UPDATE users SET reset_code_hash = NULL, reset_code_expires = NULL WHERE _id = ?', [user._id]);
    return invalid();
  }

  const ok = await bcrypt.compare(code, user.reset_code_hash);
  if (!ok) {
    await query('UPDATE users SET reset_attempts = reset_attempts + 1 WHERE _id = ?', [user._id]);
    return invalid();
  }

  await query(
    'UPDATE users SET password = ?, reset_code_hash = NULL, reset_code_expires = NULL, reset_attempts = 0 WHERE _id = ?',
    [await hashPassword(newPassword), user._id]
  );

  res.json({ message: 'Your password has been reset. You can now log in.' });
}));

// ---------------------------------------------------------------------------
// Admin moderation (protected by ADMIN_KEY; use the /admin page)
// ---------------------------------------------------------------------------

app.get('/api/admin/reports', requireAdmin, ah(async (req, res) => {
  const status = ['open', 'actioned', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const rows = await query(
    `SELECT r.*,
            ru._id AS ru_id, ru.name AS ru_name, ru.email AS ru_email,
            tu._id AS tu_id, tu.name AS tu_name, tu.email AS tu_email, tu.banned AS tu_banned
       FROM reports r
       LEFT JOIN users ru ON ru._id = r.reporter_id
       LEFT JOIN users tu ON tu._id = r.target_user_id
      WHERE r.status = ?
      ORDER BY r.createdAt DESC
      LIMIT 200`,
    [status]
  );

  const withContent = await Promise.all(rows.map(async ({ ru_id, ru_name, ru_email, tu_id, tu_name, tu_email, tu_banned, ...r }) => {
    let content = null;
    if (r.target_type === 'post') {
      const post = await one('SELECT caption, image_url, hidden FROM shared_workouts WHERE _id = ?', [r.target_id]);
      if (post) content = { caption: post.caption, has_image: Boolean(post.image_url), image_url: post.image_url, hidden: post.hidden };
    } else if (r.target_type === 'comment') {
      const comment = await one('SELECT `comment`, hidden FROM workout_comments WHERE _id = ?', [r.target_id]);
      if (comment) content = { comment: comment.comment, hidden: comment.hidden };
    }
    return {
      ...r,
      reporter_id: ru_id ? { _id: ru_id, name: ru_name, email: ru_email } : null,
      target_user_id: tu_id ? { _id: tu_id, name: tu_name, email: tu_email, banned: Boolean(tu_banned) } : null,
      content
    };
  }));

  res.json(withContent);
}));

app.post('/api/admin/reports/:id', requireAdmin, ah(async (req, res) => {
  const { action } = req.body;
  if (!isId(req.params.id)) return badRequest(res, 'Invalid report id');
  if (!['dismiss', 'remove', 'ban'].includes(action)) return badRequest(res, 'Action must be dismiss, remove or ban');

  const report = await one('SELECT * FROM reports WHERE _id = ?', [req.params.id]);
  if (!report) return res.status(404).json({ message: 'Report not found' });

  const contentTable = report.target_type === 'post' ? 'shared_workouts' : report.target_type === 'comment' ? 'workout_comments' : null;
  if ((action === 'remove' || action === 'ban') && contentTable) {
    await query('UPDATE ?? SET hidden = 1 WHERE _id = ?', [contentTable, report.target_id]);
  }
  if (action === 'ban' && report.target_user_id) {
    await query('UPDATE users SET banned = 1 WHERE _id = ?', [report.target_user_id]);
    await query('UPDATE shared_workouts SET hidden = 1 WHERE user_id = ?', [report.target_user_id]);
    await query('UPDATE workout_comments SET hidden = 1 WHERE user_id = ?', [report.target_user_id]);
  }
  if (action === 'dismiss' && contentTable) {
    // Un-hide content that was auto-hidden by reports
    await query('UPDATE ?? SET hidden = 0 WHERE _id = ?', [contentTable, report.target_id]);
  }

  // Resolve every open report about the same item
  await query(
    "UPDATE reports SET status = ? WHERE target_type = ? AND target_id = ? AND status = 'open'",
    [action === 'dismiss' ? 'dismissed' : 'actioned', report.target_type, report.target_id]
  );

  res.json({ message: `Report ${action === 'dismiss' ? 'dismissed' : 'actioned'}` });
}));

// ---------------------------------------------------------------------------
// Everything below requires a signed-in user
// ---------------------------------------------------------------------------

app.use('/api', authenticateToken);

// ----- Account -----

app.get('/api/me', ah(async (req, res) => {
  const user = await one('SELECT * FROM users WHERE _id = ?', [req.user.id]);
  res.json(publicUser(user));
}));

app.post('/api/account/password', authLimiter, ah(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    return badRequest(res, 'Current and new password are required');
  }
  if (new_password.length < 8) return badRequest(res, 'New password must be at least 8 characters');
  if (new_password.length > 128) return badRequest(res, 'New password is too long');

  const user = await one('SELECT password FROM users WHERE _id = ?', [req.user.id]);
  if (!(await bcrypt.compare(current_password, user.password))) {
    return badRequest(res, 'Current password is incorrect');
  }
  await query('UPDATE users SET password = ? WHERE _id = ?', [await hashPassword(new_password), req.user.id]);
  res.json({ message: 'Password changed successfully' });
}));

// Permanently delete the account and everything tied to it
app.delete('/api/account', ah(async (req, res) => {
  const me = req.user.id;

  await transaction(async (conn) => {
    // Keep like/comment counters right on other people's posts
    await query(
      `UPDATE shared_workouts s
         JOIN (SELECT shared_workout_id, COUNT(*) AS n FROM workout_likes WHERE user_id = ? GROUP BY shared_workout_id) l
           ON l.shared_workout_id = s._id
          SET s.likes_count = GREATEST(s.likes_count - l.n, 0)
        WHERE s.user_id <> ?`,
      [me, me], conn
    );
    await query(
      `UPDATE shared_workouts s
         JOIN (SELECT shared_workout_id, COUNT(*) AS n FROM workout_comments WHERE user_id = ? GROUP BY shared_workout_id) c
           ON c.shared_workout_id = s._id
          SET s.comments_count = GREATEST(s.comments_count - c.n, 0)
        WHERE s.user_id <> ?`,
      [me, me], conn
    );

    const myPostIds = (await query('SELECT _id FROM shared_workouts WHERE user_id = ?', [me], conn)).map((p) => p._id);
    await deletePosts(myPostIds, conn);

    await query(
      'DELETE FROM comment_likes WHERE user_id = ? OR comment_id IN (SELECT _id FROM workout_comments WHERE user_id = ?)',
      [me, me], conn
    );
    await query('DELETE FROM workout_comments WHERE user_id = ?', [me], conn);
    await query('DELETE FROM workout_likes WHERE user_id = ?', [me], conn);
    for (const table of ['workout_history', 'challenge_progress', 'daily_nutrition', 'food_logs', 'user_goals', 'personal_bests',
      'user_statistics', 'user_profiles', 'body_measurements']) {
      await query('DELETE FROM ?? WHERE user_id = ?', [table, me], conn);
    }
    await query('DELETE FROM friends WHERE user_id = ? OR friend_id = ?', [me, me], conn);
    await query('DELETE FROM blocks WHERE blocker_id = ? OR blocked_id = ?', [me, me], conn);
    await query('DELETE FROM reports WHERE reporter_id = ?', [me], conn);
    await query('DELETE FROM users WHERE _id = ?', [me], conn);
  });

  res.json({ message: 'Your account and all associated data have been deleted.' });
}));

// ----- Workout history -----

app.post('/api/workout-history', writeLimiter, ah(async (req, res) => {
  const workoutType = typeof req.body.workout_type === 'string' ? req.body.workout_type.trim().slice(0, 100) : '';
  const duration = num(req.body.duration, { min: 0, max: 1440 });
  const calories = num(req.body.calories_burned, { min: 0, max: 20000 });
  if (!workoutType || duration === undefined) return badRequest(res, 'Missing required fields');
  if (Number.isNaN(duration) || Number.isNaN(calories)) return badRequest(res, 'Invalid duration or calories');

  // Prefer the muscles the client says were trained; otherwise infer from the workout name.
  let muscleGroups = cleanGroups(req.body.muscle_groups);
  if (!muscleGroups.length) muscleGroups = groupsForName(workoutType);

  const id = await insert('workout_history', {
    user_id: req.user.id,
    workout_type: workoutType,
    duration,
    calories_burned: calories || 0,
    muscle_groups: muscleGroups,
    completed_at: new Date()
  });
  res.status(201).json({ message: 'Workout history saved successfully', id });
}));

app.get('/api/workout-history/:userId', selfOnly, ah(async (req, res) => {
  const history = await query(
    'SELECT * FROM workout_history WHERE user_id = ? ORDER BY completed_at DESC LIMIT 1000',
    [req.user.id]
  );
  res.json(history.map(withGroups));
}));

// Delete one of your own workouts (e.g. a mistaken "Log muscles" entry).
// Rolls back the totals it added and removes any feed post made from it.
app.delete('/api/workout-history/:id', writeLimiter, ah(async (req, res) => {
  if (!isId(req.params.id)) return badRequest(res, 'Invalid workout id');
  const workout = await one('SELECT * FROM workout_history WHERE _id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!workout) return res.status(404).json({ message: 'Workout not found' });

  await transaction(async (conn) => {
    await query('DELETE FROM workout_history WHERE _id = ?', [workout._id], conn);
    await query(
      `UPDATE user_statistics
          SET total_workouts = GREATEST(total_workouts - 1, 0),
              total_calories_burned = GREATEST(total_calories_burned - ?, 0),
              total_workout_time = GREATEST(total_workout_time - ?, 0)
        WHERE user_id = ?`,
      [workout.calories_burned || 0, workout.duration || 0, req.user.id], conn
    );
    const posts = await query('SELECT _id FROM shared_workouts WHERE workout_id = ? AND user_id = ?', [workout._id, req.user.id], conn);
    await deletePosts(posts.map((p) => p._id), conn);
  });
  res.json({ message: 'Workout deleted' });
}));

// Recent training sessions (workouts + challenges) with the muscles they hit.
// The client turns these into "days since trained" using the phone's own calendar day.
app.get('/api/muscle-recovery', ah(async (req, res) => {
  const since = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000);
  const [workouts, challenges] = await Promise.all([
    query('SELECT workout_type, muscle_groups, completed_at FROM workout_history WHERE user_id = ? AND completed_at >= ?', [req.user.id, since]),
    query('SELECT challenge_name, muscle_groups, completed_at FROM challenge_progress WHERE user_id = ? AND completed_at >= ?', [req.user.id, since])
  ]);
  const sessions = [
    ...workouts.map((w) => {
      const muscles = groups(w.muscle_groups);
      return { name: w.workout_type, completed_at: w.completed_at, muscle_groups: muscles.length ? muscles : groupsForName(w.workout_type) };
    }),
    ...challenges.map((c) => {
      const muscles = groups(c.muscle_groups);
      return { name: c.challenge_name, completed_at: c.completed_at, muscle_groups: muscles.length ? muscles : groupsForName(c.challenge_name) };
    })
  ].filter((x) => x.muscle_groups.length)
    .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
  res.json({ sessions });
}));

// ----- Challenges -----

app.post('/api/challenge-progress', writeLimiter, ah(async (req, res) => {
  const name = typeof req.body.challenge_name === 'string' ? req.body.challenge_name.trim().slice(0, 100) : '';
  const duration = num(req.body.duration, { min: 0, max: 100000 });
  const distance = num(req.body.distance, { min: 0, max: 100000 });
  const speed = num(req.body.speed, { min: 0, max: 1000 });
  if (!name || duration === undefined) return badRequest(res, 'Missing required fields');
  if ([duration, distance, speed].some(Number.isNaN)) return badRequest(res, 'Invalid numbers');

  const id = await insert('challenge_progress', {
    user_id: req.user.id,
    challenge_name: name,
    duration,
    distance: distance ?? null,
    speed: speed ?? null,
    muscle_groups: groupsForName(name),
    completed_at: new Date()
  });

  // Stand-alone cardio (swim, sprint, cycle) keeps the streak alive, e.g. on a rest day.
  // Strength challenges like the plank are part of a regular workout day, so they don't.
  let currentStreak;
  if (isCardio(name)) {
    const today = isDay(req.body.local_date) ? req.body.local_date : utcDay();
    currentStreak = await recordTrainingDay(req.user.id, today);
  }
  res.status(201).json({ message: 'Challenge progress saved successfully', id, current_streak: currentStreak });
}));

app.get('/api/challenge-progress/:userId', selfOnly, ah(async (req, res) => {
  const progress = await query(
    'SELECT * FROM challenge_progress WHERE user_id = ? ORDER BY completed_at DESC LIMIT 1000',
    [req.user.id]
  );
  res.json(progress.map(withGroups));
}));

app.get('/api/challenge-progress/:userId/:challengeName', selfOnly, ah(async (req, res) => {
  const progress = await query(
    'SELECT * FROM challenge_progress WHERE user_id = ? AND challenge_name = ? ORDER BY completed_at DESC LIMIT 500',
    [req.user.id, req.params.challengeName]
  );
  res.json(progress.map(withGroups));
}));

// ----- Nutrition -----

app.post('/api/nutrition/daily', ah(async (req, res) => {
  const { date } = req.body;
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  const target = num(req.body.target_calories, { min: 0, max: 20000 });
  const consumed = num(req.body.consumed_calories, { min: 0, max: 50000 });
  if (Number.isNaN(target) || Number.isNaN(consumed)) return badRequest(res, 'Invalid calories');

  const day = new Date(date);
  await query(
    `INSERT INTO daily_nutrition (_id, user_id, \`date\`, target_calories, consumed_calories)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE target_calories = VALUES(target_calories), consumed_calories = VALUES(consumed_calories)`,
    [db.newId(), req.user.id, day, target ?? 1900, consumed ?? 0]
  );
  const doc = await one('SELECT _id FROM daily_nutrition WHERE user_id = ? AND `date` = ?', [req.user.id, day]);
  res.status(201).json({ message: 'Daily nutrition saved successfully', id: doc._id });
}));

app.get('/api/nutrition/daily/:userId/:date', selfOnly, ah(async (req, res) => {
  const { date } = req.params;
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  const doc = await one('SELECT * FROM daily_nutrition WHERE user_id = ? AND `date` = ?', [req.user.id, new Date(date)]);
  res.json(doc || { user_id: req.user.id, date, target_calories: 1900, consumed_calories: 0 });
}));

app.get('/api/nutrition/weekly/:userId', selfOnly, ah(async (req, res) => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 7);
  const docs = await query(
    'SELECT * FROM daily_nutrition WHERE user_id = ? AND `date` BETWEEN ? AND ? ORDER BY `date` ASC',
    [req.user.id, start, end]
  );
  res.json(docs);
}));

// ----- Food log -----
// Each entry is one food on one local calendar day ('YYYY-MM-DD'). The day's calorie
// total is mirrored into daily_nutrition.consumed_calories so older screens stay right.

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

async function currentTargetCalories(userId) {
  const goal = await one(
    'SELECT target_calories FROM user_goals WHERE user_id = ? AND is_active = 1 ORDER BY createdAt DESC LIMIT 1',
    [userId]
  );
  return goal?.target_calories || 1900;
}

async function dayTotals(userId, day) {
  const row = await one(
    `SELECT COALESCE(SUM(calories), 0) AS calories, COALESCE(SUM(protein), 0) AS protein,
            COALESCE(SUM(carbs), 0) AS carbs, COALESCE(SUM(fat), 0) AS fat
       FROM food_logs WHERE user_id = ? AND day = ?`,
    [userId, day]
  );
  return { calories: round1(row.calories), protein: round1(row.protein), carbs: round1(row.carbs), fat: round1(row.fat) };
}

async function syncDailyCalories(userId, day) {
  const totals = await dayTotals(userId, day);
  await query(
    `INSERT INTO daily_nutrition (_id, user_id, \`date\`, target_calories, consumed_calories)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE consumed_calories = VALUES(consumed_calories)`,
    [db.newId(), userId, new Date(day), await currentTargetCalories(userId), totals.calories]
  );
  return totals;
}

app.get('/api/food-log/recent', ah(async (req, res) => {
  const rows = await query(
    'SELECT name, meal, calories, protein, carbs, fat FROM food_logs WHERE user_id = ? ORDER BY createdAt DESC LIMIT 100',
    [req.user.id]
  );
  const seen = new Set();
  const recent = [];
  for (const r of rows) {
    const key = r.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(r);
    if (recent.length >= 12) break;
  }
  res.json(recent);
}));

// Per-day totals for a range ending at `end` (default today, UTC): { days: [{ date, calories, ..., target }] }
app.get('/api/food-log/:userId/summary', selfOnly, ah(async (req, res) => {
  const end = isDay(req.query.end) ? req.query.end : utcDay();
  const count = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 31);
  const dates = [];
  for (let i = count - 1; i >= 0; i--) {
    dates.push(utcDay(new Date(Date.parse(`${end}T00:00:00Z`) - i * 86400000)));
  }
  const [totals, targets, fallback] = await Promise.all([
    query(
      `SELECT day, SUM(calories) AS calories, SUM(protein) AS protein, SUM(carbs) AS carbs, SUM(fat) AS fat
         FROM food_logs WHERE user_id = ? AND day IN (?) GROUP BY day`,
      [req.user.id, dates]
    ),
    query(
      'SELECT `date`, target_calories FROM daily_nutrition WHERE user_id = ? AND `date` BETWEEN ? AND ?',
      [req.user.id, new Date(dates[0]), new Date(end)]
    ),
    currentTargetCalories(req.user.id)
  ]);
  const byDay = new Map(totals.map((t) => [t.day, t]));
  const targetByDay = new Map(targets.map((t) => [utcDay(new Date(t.date)), t.target_calories]));
  res.json({
    days: dates.map((date) => {
      const t = byDay.get(date) || {};
      return {
        date,
        calories: round1(t.calories), protein: round1(t.protein), carbs: round1(t.carbs), fat: round1(t.fat),
        target: targetByDay.get(date) || fallback
      };
    })
  });
}));

app.get('/api/food-log/:userId/:date', selfOnly, ah(async (req, res) => {
  const { date } = req.params;
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  const [entries, totals, daily] = await Promise.all([
    query(
      'SELECT _id, meal, name, calories, protein, carbs, fat, createdAt FROM food_logs WHERE user_id = ? AND day = ? ORDER BY createdAt ASC',
      [req.user.id, date]
    ),
    dayTotals(req.user.id, date),
    one('SELECT target_calories FROM daily_nutrition WHERE user_id = ? AND `date` = ?', [req.user.id, new Date(date)])
  ]);
  res.json({ date, entries, totals, target_calories: daily?.target_calories || (await currentTargetCalories(req.user.id)) });
}));

app.post('/api/food-log', writeLimiter, ah(async (req, res) => {
  const { date, meal } = req.body;
  const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
  const calories = num(req.body.calories, { min: 0, max: 10000 });
  const protein = num(req.body.protein, { min: 0, max: 1000 });
  const carbs = num(req.body.carbs, { min: 0, max: 1000 });
  const fat = num(req.body.fat, { min: 0, max: 1000 });
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  if (!MEALS.includes(meal)) return badRequest(res, 'Meal must be breakfast, lunch, dinner or snacks');
  if (!name) return badRequest(res, 'Please enter a food name');
  if (calories === undefined) return badRequest(res, 'Please enter the calories');
  if ([calories, protein, carbs, fat].some(Number.isNaN)) return badRequest(res, 'Please enter valid numbers');

  const id = await insert('food_logs', {
    user_id: req.user.id, day: date, meal, name,
    calories: round1(calories), protein: round1(protein), carbs: round1(carbs), fat: round1(fat)
  });
  const totals = await syncDailyCalories(req.user.id, date);
  res.status(201).json({ message: 'Food logged', id, totals });
}));

app.delete('/api/food-log/:id', writeLimiter, ah(async (req, res) => {
  if (!isId(req.params.id)) return badRequest(res, 'Invalid entry id');
  const entry = await one('SELECT _id, day FROM food_logs WHERE _id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!entry) return res.status(404).json({ message: 'Entry not found' });
  await query('DELETE FROM food_logs WHERE _id = ?', [entry._id]);
  const totals = await syncDailyCalories(req.user.id, entry.day);
  res.json({ message: 'Entry removed', totals });
}));

// ----- Goals -----

app.post('/api/goals', ah(async (req, res) => {
  const { goal_type } = req.body;
  const target = num(req.body.target_calories, { min: 0, max: 20000 });
  if (!goal_type) return badRequest(res, 'Goal type is required');
  if (!GOAL_TYPES.includes(goal_type)) return badRequest(res, 'Invalid data');
  if (Number.isNaN(target)) return badRequest(res, 'Invalid target calories');

  const id = await transaction(async (conn) => {
    await query('UPDATE user_goals SET is_active = 0 WHERE user_id = ?', [req.user.id], conn);
    return insert('user_goals', { user_id: req.user.id, goal_type, target_calories: target ?? 1900, is_active: true }, conn);
  });
  res.status(201).json({ message: 'Goal created successfully', id });
}));

app.get('/api/goals/:userId', selfOnly, ah(async (req, res) => {
  const goal = await one(
    'SELECT * FROM user_goals WHERE user_id = ? AND is_active = 1 ORDER BY createdAt DESC LIMIT 1',
    [req.user.id]
  );
  res.json(goal || { user_id: req.user.id, goal_type: 'maintain_health', target_calories: 1900, is_active: true });
}));

// ----- Profile -----

const PROFILE_FIELDS = ['display_name', 'avatar_initial', 'height', 'weight', 'age', 'workout_split', 'include_cardio', 'cardio_type', 'diet_preference', 'bio', 'recovery_days'];

// Inserts the profile row if missing, otherwise updates only the given fields
async function upsertProfile(userId, fields) {
  const columns = Object.keys(fields);
  if (!columns.length) {
    await query('INSERT IGNORE INTO user_profiles (_id, user_id) VALUES (?, ?)', [db.newId(), userId]);
    return;
  }
  await query(
    `INSERT INTO user_profiles (_id, user_id, ${columns.map((c) => `\`${c}\``).join(', ')})
     VALUES (?, ?, ${columns.map(() => '?').join(', ')})
     ON DUPLICATE KEY UPDATE ${columns.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
    [db.newId(), userId, ...columns.map((c) => fields[c])]
  );
}

app.post('/api/profile', ah(async (req, res) => {
  const update = {};
  for (const field of PROFILE_FIELDS) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }
  for (const [field, max] of [['height', 300], ['weight', 700], ['age', 120]]) {
    if (update[field] !== undefined && update[field] !== null) {
      const n = num(update[field], { min: 0, max });
      if (Number.isNaN(n)) return badRequest(res, `Invalid ${field}`);
      update[field] = n ?? null;
    }
  }
  if (update.display_name !== undefined && update.display_name !== null) update.display_name = String(update.display_name).trim().slice(0, 50);
  if (update.avatar_initial !== undefined && update.avatar_initial !== null) update.avatar_initial = String(update.avatar_initial).slice(0, 1);
  if (update.bio !== undefined) {
    update.bio = update.bio === null ? '' : String(update.bio).trim();
    if (update.bio.length > 300) return badRequest(res, 'Invalid data');
  }
  if (update.include_cardio !== undefined) update.include_cardio = update.include_cardio === true || update.include_cardio === 'true' || update.include_cardio === 1;
  if (update.workout_split !== undefined && !WORKOUT_SPLITS.includes(update.workout_split)) return badRequest(res, 'Invalid data');
  if (update.cardio_type !== undefined && !CARDIO_TYPES.includes(update.cardio_type)) return badRequest(res, 'Invalid data');
  if (update.diet_preference !== undefined && !DIET_PREFERENCES.includes(update.diet_preference)) return badRequest(res, 'Invalid data');
  if (update.recovery_days !== undefined && ![2, 3, 4].includes(Number(update.recovery_days))) {
    return badRequest(res, 'Recovery time must be 2, 3 or 4 days');
  }
  if (update.recovery_days !== undefined) update.recovery_days = Number(update.recovery_days);

  await upsertProfile(req.user.id, update);

  // Keep the account name in sync with the display name
  if (update.display_name) await query('UPDATE users SET name = ? WHERE _id = ?', [update.display_name, req.user.id]);

  res.json({ message: 'Profile updated successfully' });
}));

// Profile picture: anyone signed in (and not blocked) can view; only you can change yours
app.get('/api/profile/picture/:userId', ah(async (req, res) => {
  const { userId } = req.params;
  if (!isId(userId)) return badRequest(res, 'Invalid user id');
  if (userId !== req.user.id && (await isBlockedEitherWay(req.user.id, userId))) {
    return res.json({ profile_picture: null });
  }
  const profile = await one('SELECT profile_picture FROM user_profiles WHERE user_id = ?', [userId]);
  res.json({ profile_picture: profile?.profile_picture || null });
}));

app.post('/api/profile/picture', writeLimiter, ah(async (req, res) => {
  const { image_base64 } = req.body;
  if (image_base64 !== null) {
    if (!isImageDataUri(image_base64)) return badRequest(res, 'Please choose a JPEG, PNG or WebP image');
    if (image_base64.length > MAX_PROFILE_PICTURE_CHARS) return badRequest(res, 'Image is too large');
  }
  await upsertProfile(req.user.id, { profile_picture: image_base64 });
  res.json({ message: image_base64 ? 'Profile picture updated' : 'Profile picture removed' });
}));

app.get('/api/profile/level/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  res.json(computeLevel(await getStats(req.params.userId)));
}));

app.get('/api/profile/badges/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  const all = buildBadges(await getStats(req.params.userId));
  res.json({ badges: all.filter((b) => b.earned), all });
}));

app.get('/api/profile/:userId', selfOnly, ah(async (req, res) => {
  const profile = await one('SELECT * FROM user_profiles WHERE user_id = ?', [req.user.id]);
  if (!profile) return res.status(404).json({ message: 'Profile not found' });
  res.json(profile);
}));

// ----- Personal bests -----

app.post('/api/personal-bests', ah(async (req, res) => {
  const name = typeof req.body.exercise_name === 'string' ? req.body.exercise_name.trim().slice(0, 100) : '';
  const weight = num(req.body.weight, { min: 0, max: 2000 });
  const reps = num(req.body.reps, { min: 0, max: 10000 });
  if (!name || weight === undefined) return badRequest(res, 'Missing required fields');
  if (Number.isNaN(weight) || Number.isNaN(reps)) return badRequest(res, 'Invalid weight or reps');
  const dateAchieved = req.body.date_achieved ? new Date(req.body.date_achieved) : new Date();
  if (Number.isNaN(dateAchieved.getTime())) return badRequest(res, 'Invalid date');

  // When reps isn't sent, the previous reps value is kept
  await query(
    `INSERT INTO personal_bests (_id, user_id, exercise_name, weight, reps, date_achieved)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE weight = VALUES(weight), reps = COALESCE(VALUES(reps), reps), date_achieved = VALUES(date_achieved)`,
    [db.newId(), req.user.id, name, weight, reps ?? null, dateAchieved]
  );
  res.json({ message: 'Personal best saved successfully' });
}));

app.get('/api/personal-bests/:userId', selfOnly, ah(async (req, res) => {
  res.json(await query('SELECT * FROM personal_bests WHERE user_id = ? ORDER BY weight DESC', [req.user.id]));
}));

// ----- Statistics & achievements -----

app.get('/api/achievements/:userId', selfOnly, ah(async (req, res) => {
  res.json(buildAchievements(await getStats(req.user.id)));
}));

app.get('/api/statistics/:userId', selfOnly, ah(async (req, res) => {
  const today = isDay(req.query.today) ? req.query.today : utcDay();
  const stats = await getStats(req.user.id);
  if (!stats) {
    return res.json({
      user_id: req.user.id,
      total_workouts: 0,
      total_calories_burned: 0,
      total_workout_time: 0,
      longest_streak: 0,
      current_streak: 0,
      last_workout_date: null
    });
  }
  res.json({ ...stats, current_streak: effectiveStreak(stats, today) });
}));

// Called after each workout. Streaks use the user's local calendar day (local_date).
// Marks `today` (the user's local 'YYYY-MM-DD') as a training day and updates the streak:
// same day keeps it, the next day adds 1, a gap resets it to 1.
// countAsWorkout also adds to the workout/calorie/time totals; cardio challenges only keep the streak.
async function recordTrainingDay(userId, today, { countAsWorkout = false, duration = 0, calories = 0 } = {}) {
  const stats = (await getStats(userId)) || {};

  const lastDay = stats.last_workout_day || (stats.last_workout_date ? utcDay(new Date(stats.last_workout_date)) : null);
  let streak;
  if (!lastDay) streak = 1;
  else {
    const diff = dayDiff(lastDay, today);
    if (diff <= 0) streak = Math.max(stats.current_streak || 0, 1); // same day: no change
    else if (diff === 1) streak = (stats.current_streak || 0) + 1;  // consecutive day
    else streak = 1;                                                 // streak broken
  }

  const next = {
    total_workouts: (stats.total_workouts || 0) + (countAsWorkout ? 1 : 0),
    total_calories_burned: (stats.total_calories_burned || 0) + (countAsWorkout ? calories || 0 : 0),
    total_workout_time: (stats.total_workout_time || 0) + (countAsWorkout ? duration || 0 : 0),
    current_streak: streak,
    longest_streak: Math.max(stats.longest_streak || 0, streak),
    last_workout_date: new Date(),
    last_workout_day: !lastDay || dayDiff(lastDay, today) >= 0 ? today : lastDay
  };
  const columns = Object.keys(next);
  await query(
    `INSERT INTO user_statistics (_id, user_id, ${columns.join(', ')})
     VALUES (?, ?, ${columns.map(() => '?').join(', ')})
     ON DUPLICATE KEY UPDATE ${columns.map((c) => `${c} = VALUES(${c})`).join(', ')}`,
    [db.newId(), userId, ...columns.map((c) => next[c])]
  );
  return streak;
}

app.post('/api/statistics/update', writeLimiter, ah(async (req, res) => {
  const duration = num(req.body.workout_duration, { min: 0, max: 1440 });
  const calories = num(req.body.calories_burned, { min: 0, max: 20000 });
  if (Number.isNaN(duration) || Number.isNaN(calories)) return badRequest(res, 'Invalid duration or calories');
  const today = isDay(req.body.local_date) ? req.body.local_date : utcDay();
  const streak = await recordTrainingDay(req.user.id, today, { countAsWorkout: true, duration, calories });

  res.json({ message: 'Statistics updated successfully', current_streak: streak });
}));

// ----- Body measurements -----

app.post('/api/body-measurements', writeLimiter, ah(async (req, res) => {
  const { metric } = req.body;
  if (!METRICS.includes(metric)) return badRequest(res, 'Unknown measurement');
  const value = num(req.body.value, { min: 0, max: 1000 });
  if (value === undefined || Number.isNaN(value)) return badRequest(res, 'Please enter a valid number');

  const id = await insert('body_measurements', { user_id: req.user.id, metric, value, measured_at: new Date() });

  // Weight also updates the profile so BMI and other screens stay in sync
  if (metric === 'weight') {
    await query('UPDATE user_profiles SET weight = ? WHERE user_id = ?', [value, req.user.id]);
  }
  res.status(201).json({ message: 'Measurement saved', id });
}));

// Returns { weight: [{ value, measured_at }, ...newest first], ... }
app.get('/api/body-measurements/:userId', selfOnly, ah(async (req, res) => {
  const entries = await query(
    'SELECT metric, `value`, measured_at FROM body_measurements WHERE user_id = ? ORDER BY measured_at DESC LIMIT 1000',
    [req.user.id]
  );
  const byMetric = {};
  for (const metric of METRICS) byMetric[metric] = [];
  for (const e of entries) {
    if (byMetric[e.metric] && byMetric[e.metric].length < 30) byMetric[e.metric].push({ value: e.value, measured_at: e.measured_at });
  }
  const profile = await one('SELECT height FROM user_profiles WHERE user_id = ?', [req.user.id]);
  res.json({ measurements: byMetric, height: profile?.height || null });
}));

// ----- Users & friends -----

app.get('/api/users/search', ah(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) return badRequest(res, 'Search query must be at least 2 characters');

  const hidden = await getHiddenUserIds(req.user.id);
  // Name: partial match. Email: exact match only, so emails can't be harvested.
  const users = await query(
    `SELECT _id, name FROM users
      WHERE _id NOT IN (?) AND banned = 0
        AND (LOWER(name) LIKE ? OR email = ?)
      LIMIT 20`,
    [list([...hidden, req.user.id]), `%${escapeLike(q.slice(0, 50).toLowerCase())}%`, normalizeEmail(q)]
  );

  res.json(users.map((u) => ({ _id: u._id, id: u._id, name: u.name })));
}));

async function createFriendRequest(me, friendId) {
  if (!isId(friendId)) return { status: 400, message: 'Invalid user' };
  if (friendId === me) return { status: 400, message: 'Cannot send a friend request to yourself' };

  const friend = await one('SELECT _id, banned FROM users WHERE _id = ?', [friendId]);
  if (!friend || friend.banned) return { status: 404, message: 'User not found' };
  if (await isBlockedEitherWay(me, friendId)) return { status: 404, message: 'User not found' };

  const existing = await one(`SELECT * FROM friends WHERE ${PAIR} LIMIT 1`, [me, friendId, friendId, me]);

  if (existing) {
    if (existing.status === 'accepted') return { status: 400, message: 'You are already friends' };
    if (existing.status === 'pending') {
      if (String(existing.user_id) === me) return { status: 400, message: 'Friend request already sent' };
      // They already asked us: accept it
      await query("UPDATE friends SET status = 'accepted', updated_at = ? WHERE _id = ?", [new Date(), existing._id]);
      return { status: 200, message: 'You are now friends', relationship: 'friends' };
    }
    // Previously rejected: start over
    await query('DELETE FROM friends WHERE _id = ?', [existing._id]);
  }

  const now = new Date();
  try {
    await insert('friends', { user_id: me, friend_id: friendId, status: 'pending', created_at: now, updated_at: now });
  } catch (err) {
    if (isDuplicate(err)) return { status: 400, message: 'Friend request already sent' };
    throw err;
  }
  return { status: 201, message: 'Friend request sent', relationship: 'outgoing' };
}

app.post('/api/friends/request', writeLimiter, ah(async (req, res) => {
  const result = await createFriendRequest(req.user.id, String(req.body.friend_id || ''));
  res.status(result.status).json({ message: result.message, relationship: result.relationship });
}));

app.get('/api/friends/requests/:userId', selfOnly, ah(async (req, res) => {
  const hidden = (await getHiddenUserIds(req.user.id)).map(String);
  const requests = await getPendingRequests(req.user.id);
  res.json(requests.filter((r) => !hidden.includes(String(r.user_id))));
}));

app.put('/api/friends/request/:requestId', ah(async (req, res) => {
  const { requestId } = req.params;
  const { status } = req.body;
  if (!isId(requestId)) return badRequest(res, 'Invalid request id');
  if (!['accepted', 'rejected'].includes(status)) return badRequest(res, 'Status must be accepted or rejected');

  const request = await one('SELECT * FROM friends WHERE _id = ?', [requestId]);
  // Only the person who received the request can answer it
  if (!request || String(request.friend_id) !== req.user.id || request.status !== 'pending') {
    return res.status(404).json({ message: 'Friend request not found' });
  }
  await query('UPDATE friends SET status = ?, updated_at = ? WHERE _id = ?', [status, new Date(), requestId]);
  res.json({ message: `Friend request ${status}` });
}));

app.get('/api/friends/:userId', selfOnly, ah(async (req, res) => {
  const hidden = (await getHiddenUserIds(req.user.id)).map(String);
  const friends = await getFriends(req.user.id);
  res.json(friends.filter((f) => !hidden.includes(String(f.id))));
}));

// Remove a friend, cancel a sent request, or decline a received one
app.delete('/api/friends/:friendId', ah(async (req, res) => {
  const { friendId } = req.params;
  if (!isId(friendId)) return badRequest(res, 'Invalid user id');
  await deleteFriendship(req.user.id, friendId);
  res.json({ message: 'Friend removed' });
}));

// "Follow" in the app is a friend request, so nobody sees friends-only posts without consent
app.post('/api/social/follow', writeLimiter, ah(async (req, res) => {
  const result = await createFriendRequest(req.user.id, String(req.body.target_user_id || ''));
  if (result.status === 400 && /already/.test(result.message)) {
    return res.json({ message: result.message, relationship: await relationshipBetween(req.user.id, req.body.target_user_id) });
  }
  res.status(result.status).json({ message: result.message, relationship: result.relationship });
}));

app.delete('/api/social/follow', ah(async (req, res) => {
  const target = String(req.body.target_user_id || '');
  if (!isId(target)) return badRequest(res, 'Invalid user id');
  await deleteFriendship(req.user.id, target);
  res.json({ message: 'Removed', relationship: 'none' });
}));

app.get('/api/users/profile/:userId', ah(async (req, res) => {
  const { userId } = req.params;
  if (!isId(userId)) return badRequest(res, 'Invalid user id');
  if (userId !== req.user.id && (await isBlockedEitherWay(req.user.id, userId))) {
    return res.status(404).json({ message: 'User not found' });
  }

  const user = await one('SELECT _id, name, createdAt, banned FROM users WHERE _id = ?', [userId]);
  if (!user || user.banned) return res.status(404).json({ message: 'User not found' });

  const [profile, stats, friendsRow, workoutsRow, relationship] = await Promise.all([
    one('SELECT bio, profile_picture FROM user_profiles WHERE user_id = ?', [userId]),
    getStats(userId),
    one("SELECT COUNT(*) AS n FROM friends WHERE status = 'accepted' AND (user_id = ? OR friend_id = ?)", [userId, userId]),
    one('SELECT COUNT(*) AS n FROM workout_history WHERE user_id = ?', [userId]),
    relationshipBetween(req.user.id, userId)
  ]);
  const friendsCount = Number(friendsRow.n) || 0;

  res.json({
    id: user._id,
    name: user.name,
    bio: profile?.bio || '',
    joinDate: user.createdAt,
    followersCount: friendsCount,
    followingCount: friendsCount,
    friendsCount,
    workoutsCount: Number(workoutsRow.n) || 0,
    profileImage: profile?.profile_picture || null,
    relationship,
    isFollowing: relationship === 'friends' || relationship === 'outgoing',
    stats: stats
      ? {
          total_workouts: stats.total_workouts,
          total_workout_time: stats.total_workout_time,
          total_calories_burned: stats.total_calories_burned,
          longest_streak: stats.longest_streak,
          current_streak: effectiveStreak(stats, utcDay())
        }
      : {},
    achievements: buildBadges(stats).filter((b) => b.earned)
  });
}));

// Workout list on someone's profile: visible to yourself and your friends
app.get('/api/users/workouts/:userId', ah(async (req, res) => {
  const { userId } = req.params;
  if (!isId(userId)) return badRequest(res, 'Invalid user id');
  const allowed = userId === req.user.id ||
    (!(await isBlockedEitherWay(req.user.id, userId)) && (await areFriends(req.user.id, userId)));
  if (!allowed) return res.json([]);

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const workouts = await query(
    `SELECT _id, workout_type, duration, calories_burned, completed_at
       FROM workout_history WHERE user_id = ?
      ORDER BY completed_at DESC LIMIT ? OFFSET ?`,
    [userId, limit, offset]
  );
  res.json(workouts);
}));

// ----- Social feed -----

app.post('/api/social/share', writeLimiter, ah(async (req, res) => {
  const { workout_id, image_base64 } = req.body;
  const caption = typeof req.body.caption === 'string' ? req.body.caption.trim() : '';
  const visibility = VISIBILITIES.includes(req.body.visibility) ? req.body.visibility : 'friends';

  if (!isId(workout_id)) return badRequest(res, 'A workout is required');
  if (caption.length > 500) return badRequest(res, 'Caption must be 500 characters or fewer');

  const workout = await one('SELECT _id FROM workout_history WHERE _id = ? AND user_id = ?', [workout_id, req.user.id]);
  if (!workout) return res.status(404).json({ message: 'Workout not found' });

  const data = { user_id: req.user.id, workout_id, caption, visibility, created_at: new Date() };
  if (image_base64) {
    if (!isImageDataUri(image_base64)) return badRequest(res, 'Please attach a JPEG, PNG or WebP image');
    if (image_base64.length > MAX_POST_IMAGE_CHARS) return badRequest(res, 'Image is too large (max ~3MB)');
    data.image_url = image_base64;
  }

  const id = await insert('shared_workouts', data);
  res.status(201).json({ message: 'Workout shared successfully', id });
}));

app.get('/api/social/feed/:userId', selfOnly, ah(async (req, res) => {
  const me = req.user.id;
  const [friends, hidden] = await Promise.all([getFriends(me), getHiddenUserIds(me)]);
  const hiddenSet = new Set(hidden.map(String));
  const friendIds = friends.map((f) => f.id).filter((id) => !hiddenSet.has(String(id)));

  const posts = await query(
    `SELECT s._id AS id, s.user_id, u.name AS user_name, s.caption, s.image_url, s.visibility,
            w.workout_type, w.duration, w.calories_burned, s.likes_count, s.comments_count, s.created_at,
            EXISTS(SELECT 1 FROM workout_likes l WHERE l.shared_workout_id = s._id AND l.user_id = ?) AS user_liked
       FROM shared_workouts s
       JOIN users u ON u._id = s.user_id AND u.banned = 0
       JOIN workout_history w ON w._id = s.workout_id
      WHERE s.hidden = 0
        AND s.user_id NOT IN (?)
        AND (s.user_id = ?
             OR (s.user_id IN (?) AND s.visibility IN ('friends', 'public'))
             OR s.visibility = 'public')
      ORDER BY s.created_at DESC
      LIMIT 50`,
    [me, list(hidden), me, list(friendIds)]
  );

  res.json(posts.map((p) => ({
    id: p.id,
    user_id: p.user_id,
    user_name: p.user_name,
    is_own: String(p.user_id) === me,
    caption: p.caption,
    image_url: p.image_url,
    visibility: p.visibility,
    workout_type: p.workout_type,
    duration: p.duration,
    calories_burned: p.calories_burned,
    likes_count: Math.max(p.likes_count || 0, 0),
    comments_count: Math.max(p.comments_count || 0, 0),
    user_liked: Boolean(Number(p.user_liked)),
    created_at: p.created_at
  })));
}));

// Delete your own post
app.delete('/api/social/post/:postId', ah(async (req, res) => {
  const { postId } = req.params;
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await one('SELECT _id FROM shared_workouts WHERE _id = ? AND user_id = ?', [postId, req.user.id]);
  if (!post) return res.status(404).json({ message: 'Post not found' });
  await transaction((conn) => deletePosts([postId], conn));
  res.json({ message: 'Post deleted' });
}));

app.post('/api/social/like', ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await getPost(postId);
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  try {
    await insert('workout_likes', { user_id: req.user.id, shared_workout_id: postId, created_at: new Date() });
  } catch (err) {
    if (isDuplicate(err)) return res.json({ message: 'Already liked' });
    throw err;
  }
  await query('UPDATE shared_workouts SET likes_count = likes_count + 1 WHERE _id = ?', [postId]);
  res.json({ message: 'Workout liked successfully' });
}));

app.delete('/api/social/like', ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const result = await query('DELETE FROM workout_likes WHERE user_id = ? AND shared_workout_id = ?', [req.user.id, postId]);
  if (result.affectedRows) {
    await query('UPDATE shared_workouts SET likes_count = likes_count - 1 WHERE _id = ? AND likes_count > 0', [postId]);
  }
  res.json({ message: 'Like removed successfully' });
}));

app.post('/api/social/comment', writeLimiter, ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  const text = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  if (!text) return badRequest(res, 'Comment cannot be empty');
  if (text.length > 1000) return badRequest(res, 'Comment must be 1000 characters or fewer');

  const post = await getPost(postId);
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  const replyTo = isId(req.body.reply_to) ? req.body.reply_to : null;
  await insert('workout_comments', { user_id: req.user.id, shared_workout_id: postId, comment: text, reply_to: replyTo, created_at: new Date() });
  await query('UPDATE shared_workouts SET comments_count = comments_count + 1 WHERE _id = ?', [postId]);
  res.status(201).json({ message: 'Comment added successfully' });
}));

app.get('/api/social/comments/:sharedWorkoutId', ah(async (req, res) => {
  const postId = req.params.sharedWorkoutId;
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await getPost(postId);
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  const hidden = await getHiddenUserIds(req.user.id);
  const comments = await getCommentsForPost(postId, req.user.id, hidden);
  res.json(comments.map((c) => ({
    ...c,
    is_own: String(c.user_id) === req.user.id,
    can_delete: String(c.user_id) === req.user.id || String(post.user_id) === req.user.id
  })));
}));

// Comment likes (registered before /comment/:commentId so "like" isn't read as an id)
app.post('/api/social/comment/like', ah(async (req, res) => {
  const commentId = String(req.body.comment_id || '');
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  await query(
    `INSERT IGNORE INTO comment_likes (comment_id, user_id, created_at)
     SELECT _id, ?, ? FROM workout_comments WHERE _id = ? AND hidden = 0`,
    [req.user.id, new Date(), commentId]
  );
  res.json({ message: 'Comment liked successfully' });
}));

app.delete('/api/social/comment/like', ah(async (req, res) => {
  const commentId = String(req.body.comment_id || '');
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  await query('DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, req.user.id]);
  res.json({ message: 'Comment unliked successfully' });
}));

// Delete a comment: its author or the post's owner can do this
app.delete('/api/social/comment/:commentId', ah(async (req, res) => {
  const { commentId } = req.params;
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  const comment = await one('SELECT _id, user_id, shared_workout_id FROM workout_comments WHERE _id = ?', [commentId]);
  if (!comment) return res.status(404).json({ message: 'Comment not found' });
  const post = await one('SELECT user_id FROM shared_workouts WHERE _id = ?', [comment.shared_workout_id]);
  const allowed = String(comment.user_id) === req.user.id || (post && String(post.user_id) === req.user.id);
  if (!allowed) return res.status(403).json({ message: 'You can only delete your own comments' });

  await transaction(async (conn) => {
    await query('DELETE FROM comment_likes WHERE comment_id = ?', [commentId], conn);
    await query('DELETE FROM workout_comments WHERE _id = ?', [commentId], conn);
    await query(
      'UPDATE shared_workouts SET comments_count = comments_count - 1 WHERE _id = ? AND comments_count > 0',
      [comment.shared_workout_id], conn
    );
  });
  res.json({ message: 'Comment deleted' });
}));

// ----- Blocking -----

app.get('/api/blocks', ah(async (req, res) => {
  const blocks = await query(
    `SELECT u._id AS id, u.name, b.createdAt AS blocked_at
       FROM blocks b JOIN users u ON u._id = b.blocked_id
      WHERE b.blocker_id = ?
      ORDER BY b.createdAt DESC`,
    [req.user.id]
  );
  res.json(blocks);
}));

app.post('/api/blocks', writeLimiter, ah(async (req, res) => {
  const target = String(req.body.user_id || '');
  if (!isId(target)) return badRequest(res, 'Invalid user id');
  if (target === req.user.id) return badRequest(res, 'You cannot block yourself');
  if (!(await userExists(target))) return res.status(404).json({ message: 'User not found' });

  await query('INSERT IGNORE INTO blocks (_id, blocker_id, blocked_id) VALUES (?, ?, ?)', [db.newId(), req.user.id, target]);
  // Blocking also ends any friendship or pending request
  await deleteFriendship(req.user.id, target);
  res.json({ message: 'User blocked. You will no longer see each other\'s posts or comments.' });
}));

app.delete('/api/blocks/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  await query('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [req.user.id, req.params.userId]);
  res.json({ message: 'User unblocked' });
}));

// ----- Reporting -----

app.post('/api/reports', writeLimiter, ah(async (req, res) => {
  const { target_type, target_id } = req.body;
  const reason = typeof req.body.reason === 'string' ? req.body.reason : 'other';
  const details = typeof req.body.details === 'string' ? req.body.details.trim().slice(0, 1000) : '';
  if (!['post', 'comment', 'user'].includes(target_type)) return badRequest(res, 'Invalid report type');
  if (!isId(target_id)) return badRequest(res, 'Invalid item');
  if (!REPORT_REASONS.includes(reason)) return badRequest(res, 'Invalid data');

  let targetUserId;
  let preview = '';
  if (target_type === 'post') {
    const post = await one('SELECT user_id, caption FROM shared_workouts WHERE _id = ?', [target_id]);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    targetUserId = post.user_id;
    preview = post.caption || '(no caption)';
  } else if (target_type === 'comment') {
    const comment = await one('SELECT user_id, `comment` FROM workout_comments WHERE _id = ?', [target_id]);
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    targetUserId = comment.user_id;
    preview = comment.comment;
  } else {
    if (!(await userExists(target_id))) return res.status(404).json({ message: 'User not found' });
    targetUserId = target_id;
  }
  if (String(targetUserId) === req.user.id) return badRequest(res, 'You cannot report yourself');

  try {
    await insert('reports', { reporter_id: req.user.id, target_type, target_id, target_user_id: targetUserId, reason, details });
  } catch (err) {
    if (isDuplicate(err)) return res.json({ message: 'Thanks, you already reported this. We\'re reviewing it.' });
    throw err;
  }

  // Auto-hide content with several independent reports until an admin reviews it
  if (target_type !== 'user') {
    const row = await one(
      "SELECT COUNT(*) AS n FROM reports WHERE target_type = ? AND target_id = ? AND status = 'open'",
      [target_type, target_id]
    );
    if (Number(row.n) >= AUTO_HIDE_REPORT_THRESHOLD) {
      const table = target_type === 'post' ? 'shared_workouts' : 'workout_comments';
      await query('UPDATE ?? SET hidden = 1 WHERE _id = ?', [table, target_id]);
    }
  }

  if (ADMIN_EMAIL) {
    sendEmail({
      to: ADMIN_EMAIL,
      subject: `[MacroMuscles] New ${target_type} report: ${reason}`,
      text: `A ${target_type} was reported for "${reason}".\n\nContent: ${preview}\nDetails: ${details || '(none)'}\n\nReview it at your server's /admin page within 24 hours.`
    });
  }

  res.status(201).json({ message: 'Thanks for reporting. We review every report within 24 hours.' });
}));

// ---------------------------------------------------------------------------
// 404 and error handling
// ---------------------------------------------------------------------------

app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

const INVALID_DATA_ERRORS = new Set([
  'ER_DATA_TOO_LONG', 'ER_TRUNCATED_WRONG_VALUE', 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD',
  'ER_WARN_DATA_OUT_OF_RANGE', 'ER_BAD_NULL_ERROR', 'ER_INVALID_JSON_TEXT', 'ER_DUP_ENTRY'
]);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That upload is too large' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (INVALID_DATA_ERRORS.has(err.code)) return res.status(400).json({ message: 'Invalid data' });
  console.error('Server error:', err);
  res.status(500).json({ message: 'Server error' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

if (require.main === module) {
  db.connect(DATABASE_URL);
  db.ensureSchema()
    .then(() => {
      console.log('Connected to MySQL');
      app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
      verifyEmail();
    })
    .catch((err) => {
      console.error('Error connecting to MySQL:', err.message);
      process.exit(1);
    });
}

module.exports = app;
