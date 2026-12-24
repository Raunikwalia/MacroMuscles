require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const { sendEmail, verifyEmail } = require('./lib/email');
const { privacyPolicy, termsOfUse } = require('./lib/legal');
const { adminPage } = require('./lib/adminPage');
const { groupsForName, cleanGroups, isCardio } = require('./lib/muscles');

// Models
const User = require('./models/User');
const UserProfile = require('./models/UserProfile');
const WorkoutHistory = require('./models/WorkoutHistory');
const ChallengeProgress = require('./models/ChallengeProgress');
const DailyNutrition = require('./models/DailyNutrition');
const UserGoal = require('./models/UserGoal');
const PersonalBest = require('./models/PersonalBest');
const UserStatistics = require('./models/UserStatistics');
const Friend = require('./models/Friend');
const SharedWorkout = require('./models/SharedWorkout');
const WorkoutLike = require('./models/WorkoutLike');
const WorkoutComment = require('./models/WorkoutComment');
const Block = require('./models/Block');
const Report = require('./models/Report');
const BodyMeasurement = require('./models/BodyMeasurement');

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const { JWT_SECRET, MONGODB_URI, ADMIN_KEY, ADMIN_EMAIL } = process.env;
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

if (!JWT_SECRET || !MONGODB_URI) {
  console.error('Missing required environment variables: JWT_SECRET and MONGODB_URI must be set.');
  process.exit(1);
}
if (JWT_SECRET.length < 32) {
  console.warn('Warning: JWT_SECRET should be a long random string (32+ characters).');
}

// How many distinct reports hide a post/comment automatically until reviewed
const AUTO_HIDE_REPORT_THRESHOLD = 3;
const MAX_POST_IMAGE_CHARS = 4 * 1024 * 1024;       // base64 data URI, ~3MB image
const MAX_PROFILE_PICTURE_CHARS = 1.5 * 1024 * 1024; // ~1MB image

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
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');
const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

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
  const { password, reset_code_hash, reset_code_expires, reset_attempts, banned, __v, ...rest } =
    user.toObject ? user.toObject() : user;
  return rest;
}

// Streak shown to the user: it lapses if the last workout was before yesterday
function effectiveStreak(stats, today) {
  if (!stats || !stats.current_streak) return 0;
  const last = stats.last_workout_day || (stats.last_workout_date ? utcDay(new Date(stats.last_workout_date)) : null);
  if (!last) return 0;
  return dayDiff(last, today) <= 1 ? stats.current_streak : 0;
}

async function relationshipBetween(me, other) {
  if (String(me) === String(other)) return 'self';
  const link = await Friend.findOne({
    $or: [
      { user_id: me, friend_id: other },
      { user_id: other, friend_id: me }
    ]
  }).lean();
  if (!link || link.status === 'rejected') return 'none';
  if (link.status === 'accepted') return 'friends';
  return String(link.user_id) === String(me) ? 'outgoing' : 'incoming';
}

// Can `me` see this shared post?
async function canViewPost(me, post) {
  if (!post || post.hidden) return false;
  if (String(post.user_id) === String(me)) return true;
  if (await Block.isBlockedEitherWay(me, post.user_id)) return false;
  if (post.visibility === 'public') return true;
  if (post.visibility === 'friends') return Friend.areFriends(me, post.user_id);
  return false;
}

function buildAchievements(stats) {
  const s = stats || {};
  const list = [];
  const streak = s.longest_streak || 0;
  const workouts = s.total_workouts || 0;
  if (streak >= 7) list.push({ type: 'streak', level: 'bronze', description: '7-day streak!' });
  if (streak >= 30) list.push({ type: 'streak', level: 'silver', description: '30-day streak!' });
  if (streak >= 100) list.push({ type: 'streak', level: 'gold', description: '100-day streak!' });
  if (workouts >= 10) list.push({ type: 'workouts', level: 'bronze', description: '10 workouts!' });
  if (workouts >= 50) list.push({ type: 'workouts', level: 'silver', description: '50 workouts!' });
  if (workouts >= 200) list.push({ type: 'workouts', level: 'gold', description: '200 workouts!' });
  return list;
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
  const user = await User.findById(payload.id).select('_id name banned').lean();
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
app.get('/admin', (req, res) => res.type('html').send(adminPage()));
app.get('/api/health', (req, res) => res.json({ status: 'ok', message: 'Server is running' }));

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

  const existingUser = await User.findOne({ email }).lean();
  if (existingUser) return badRequest(res, 'Email already in use');

  const user = new User({ name, email, password, accepted_terms_at: new Date() });
  await user.save();

  await UserProfile.create({
    user_id: user._id,
    display_name: name,
    avatar_initial: name[0].toUpperCase()
  });

  res.status(201).json({ message: 'User registered successfully', userId: user._id });
}));

app.post('/api/login', authLimiter, ah(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!email || !password) return badRequest(res, 'Email and password are required');

  const user = await User.findOne({ email });
  if (!user || !(await user.comparePassword(password))) {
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

  const user = await User.findOne({ email });
  if (!user || user.banned) return res.json(genericReply);

  const code = String(crypto.randomInt(100000, 1000000));
  user.reset_code_hash = await bcrypt.hash(code, 10);
  user.reset_code_expires = new Date(Date.now() + 15 * 60 * 1000);
  user.reset_attempts = 0;
  await user.save();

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

  const user = await User.findOne({ email });
  if (!user || !user.reset_code_hash || !user.reset_code_expires || user.reset_code_expires < new Date()) {
    return invalid();
  }
  if (user.reset_attempts >= 5) {
    user.reset_code_hash = null;
    user.reset_code_expires = null;
    await user.save();
    return invalid();
  }

  const ok = await bcrypt.compare(code, user.reset_code_hash);
  if (!ok) {
    user.reset_attempts += 1;
    await user.save();
    return invalid();
  }

  user.password = newPassword;
  user.reset_code_hash = null;
  user.reset_code_expires = null;
  user.reset_attempts = 0;
  await user.save();

  res.json({ message: 'Your password has been reset. You can now log in.' });
}));

// ---------------------------------------------------------------------------
// Admin moderation (protected by ADMIN_KEY; use the /admin page)
// ---------------------------------------------------------------------------

app.get('/api/admin/reports', requireAdmin, ah(async (req, res) => {
  const status = ['open', 'actioned', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const reports = await Report.find({ status })
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('reporter_id', 'name email')
    .populate('target_user_id', 'name email banned')
    .lean();

  const withContent = await Promise.all(reports.map(async (r) => {
    let content = null;
    if (r.target_type === 'post') {
      const post = await SharedWorkout.findById(r.target_id).lean();
      if (post) content = { caption: post.caption, has_image: Boolean(post.image_url), image_url: post.image_url, hidden: post.hidden };
    } else if (r.target_type === 'comment') {
      const comment = await WorkoutComment.findById(r.target_id).lean();
      if (comment) content = { comment: comment.comment, hidden: comment.hidden };
    }
    return { ...r, content };
  }));

  res.json(withContent);
}));

app.post('/api/admin/reports/:id', requireAdmin, ah(async (req, res) => {
  const { action } = req.body;
  if (!isId(req.params.id)) return badRequest(res, 'Invalid report id');
  if (!['dismiss', 'remove', 'ban'].includes(action)) return badRequest(res, 'Action must be dismiss, remove or ban');

  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ message: 'Report not found' });

  if (action === 'remove' || action === 'ban') {
    if (report.target_type === 'post') await SharedWorkout.updateOne({ _id: report.target_id }, { hidden: true });
    if (report.target_type === 'comment') await WorkoutComment.updateOne({ _id: report.target_id }, { hidden: true });
  }
  if (action === 'ban' && report.target_user_id) {
    await User.updateOne({ _id: report.target_user_id }, { banned: true });
    await SharedWorkout.updateMany({ user_id: report.target_user_id }, { hidden: true });
    await WorkoutComment.updateMany({ user_id: report.target_user_id }, { hidden: true });
  }
  if (action === 'dismiss') {
    // Un-hide content that was auto-hidden by reports
    if (report.target_type === 'post') await SharedWorkout.updateOne({ _id: report.target_id }, { hidden: false });
    if (report.target_type === 'comment') await WorkoutComment.updateOne({ _id: report.target_id }, { hidden: false });
  }

  // Resolve every open report about the same item
  await Report.updateMany(
    { target_type: report.target_type, target_id: report.target_id, status: 'open' },
    { status: action === 'dismiss' ? 'dismissed' : 'actioned' }
  );

  res.json({ message: `Report ${action === 'dismiss' ? 'dismissed' : 'actioned'}` });
}));

// ---------------------------------------------------------------------------
// Everything below requires a signed-in user
// ---------------------------------------------------------------------------

app.use('/api', authenticateToken);

// ----- Account -----

app.get('/api/me', ah(async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json(publicUser(user));
}));

app.post('/api/account/password', authLimiter, ah(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    return badRequest(res, 'Current and new password are required');
  }
  if (new_password.length < 8) return badRequest(res, 'New password must be at least 8 characters');
  if (new_password.length > 128) return badRequest(res, 'New password is too long');

  const user = await User.findById(req.user.id);
  if (!(await user.comparePassword(current_password))) {
    return badRequest(res, 'Current password is incorrect');
  }
  user.password = new_password;
  await user.save();
  res.json({ message: 'Password changed successfully' });
}));

// Permanently delete the account and everything tied to it
app.delete('/api/account', ah(async (req, res) => {
  const me = new mongoose.Types.ObjectId(req.user.id);

  const myPostIds = (await SharedWorkout.find({ user_id: me }).select('_id').lean()).map((p) => p._id);

  // Keep like/comment counters right on other people's posts
  const likesOnOthers = await WorkoutLike.aggregate([
    { $match: { user_id: me, shared_workout_id: { $nin: myPostIds } } },
    { $group: { _id: '$shared_workout_id', n: { $sum: 1 } } }
  ]);
  const commentsOnOthers = await WorkoutComment.aggregate([
    { $match: { user_id: me, shared_workout_id: { $nin: myPostIds } } },
    { $group: { _id: '$shared_workout_id', n: { $sum: 1 } } }
  ]);
  const counterOps = [
    ...likesOnOthers.map((g) => ({ updateOne: { filter: { _id: g._id }, update: { $inc: { likes_count: -g.n } } } })),
    ...commentsOnOthers.map((g) => ({ updateOne: { filter: { _id: g._id }, update: { $inc: { comments_count: -g.n } } } }))
  ];
  if (counterOps.length) await SharedWorkout.bulkWrite(counterOps);

  await Promise.all([
    WorkoutLike.deleteMany({ $or: [{ user_id: me }, { shared_workout_id: { $in: myPostIds } }] }),
    WorkoutComment.deleteMany({ $or: [{ user_id: me }, { shared_workout_id: { $in: myPostIds } }] }),
    WorkoutComment.updateMany({ 'likes.user_id': me }, { $pull: { likes: { user_id: me } } }),
    SharedWorkout.deleteMany({ user_id: me }),
    WorkoutHistory.deleteMany({ user_id: me }),
    ChallengeProgress.deleteMany({ user_id: me }),
    DailyNutrition.deleteMany({ user_id: me }),
    UserGoal.deleteMany({ user_id: me }),
    PersonalBest.deleteMany({ user_id: me }),
    UserStatistics.deleteMany({ user_id: me }),
    UserProfile.deleteMany({ user_id: me }),
    BodyMeasurement.deleteMany({ user_id: me }),
    Friend.deleteMany({ $or: [{ user_id: me }, { friend_id: me }] }),
    Block.deleteMany({ $or: [{ blocker_id: me }, { blocked_id: me }] }),
    Report.deleteMany({ reporter_id: me })
  ]);
  await User.deleteOne({ _id: me });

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

  const workout = await WorkoutHistory.create({
    user_id: req.user.id,
    workout_type: workoutType,
    duration,
    calories_burned: calories || 0,
    muscle_groups: muscleGroups
  });
  res.status(201).json({ message: 'Workout history saved successfully', id: workout._id });
}));

app.get('/api/workout-history/:userId', selfOnly, ah(async (req, res) => {
  const history = await WorkoutHistory.find({ user_id: req.user.id }).sort({ completed_at: -1 }).limit(1000).lean();
  res.json(history);
}));

// Delete one of your own workouts (e.g. a mistaken "Log muscles" entry).
// Rolls back the totals it added and removes any feed post made from it.
app.delete('/api/workout-history/:id', writeLimiter, ah(async (req, res) => {
  if (!isId(req.params.id)) return badRequest(res, 'Invalid workout id');
  const workout = await WorkoutHistory.findOneAndDelete({ _id: req.params.id, user_id: req.user.id }).lean();
  if (!workout) return res.status(404).json({ message: 'Workout not found' });

  const stats = await UserStatistics.findOne({ user_id: req.user.id });
  if (stats) {
    stats.total_workouts = Math.max(0, (stats.total_workouts || 0) - 1);
    stats.total_calories_burned = Math.max(0, (stats.total_calories_burned || 0) - (workout.calories_burned || 0));
    stats.total_workout_time = Math.max(0, (stats.total_workout_time || 0) - (workout.duration || 0));
    await stats.save();
  }

  const posts = await SharedWorkout.find({ workout_id: workout._id, user_id: req.user.id }).select('_id').lean();
  if (posts.length) {
    const postIds = posts.map((p) => p._id);
    await Promise.all([
      WorkoutLike.deleteMany({ shared_workout_id: { $in: postIds } }),
      WorkoutComment.deleteMany({ shared_workout_id: { $in: postIds } }),
      SharedWorkout.deleteMany({ _id: { $in: postIds } })
    ]);
  }
  res.json({ message: 'Workout deleted' });
}));

// Recent training sessions (workouts + challenges) with the muscles they hit.
// The client turns these into "days since trained" using the phone's own calendar day.
app.get('/api/muscle-recovery', ah(async (req, res) => {
  const since = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000);
  const [workouts, challenges] = await Promise.all([
    WorkoutHistory.find({ user_id: req.user.id, completed_at: { $gte: since } })
      .select('workout_type muscle_groups completed_at').lean(),
    ChallengeProgress.find({ user_id: req.user.id, completed_at: { $gte: since } })
      .select('challenge_name muscle_groups completed_at').lean()
  ]);
  const sessions = [
    ...workouts.map((w) => ({
      name: w.workout_type,
      completed_at: w.completed_at,
      muscle_groups: w.muscle_groups?.length ? w.muscle_groups : groupsForName(w.workout_type)
    })),
    ...challenges.map((c) => ({
      name: c.challenge_name,
      completed_at: c.completed_at,
      muscle_groups: c.muscle_groups?.length ? c.muscle_groups : groupsForName(c.challenge_name)
    }))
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

  const progress = await ChallengeProgress.create({
    user_id: req.user.id,
    challenge_name: name,
    duration,
    distance: distance ?? null,
    speed: speed ?? null,
    muscle_groups: groupsForName(name)
  });

  // Stand-alone cardio (swim, sprint, cycle) keeps the streak alive, e.g. on a rest day.
  // Strength challenges like the plank are part of a regular workout day, so they don't.
  let currentStreak;
  if (isCardio(name)) {
    const today = isDay(req.body.local_date) ? req.body.local_date : utcDay();
    currentStreak = await recordTrainingDay(req.user.id, today);
  }
  res.status(201).json({ message: 'Challenge progress saved successfully', id: progress._id, current_streak: currentStreak });
}));

app.get('/api/challenge-progress/:userId', selfOnly, ah(async (req, res) => {
  const progress = await ChallengeProgress.find({ user_id: req.user.id })
    .sort({ completed_at: -1 }).limit(1000).lean();
  res.json(progress);
}));

app.get('/api/challenge-progress/:userId/:challengeName', selfOnly, ah(async (req, res) => {
  const progress = await ChallengeProgress.find({
    user_id: req.user.id,
    challenge_name: req.params.challengeName
  }).sort({ completed_at: -1 }).limit(500).lean();
  res.json(progress);
}));

// ----- Nutrition -----

app.post('/api/nutrition/daily', ah(async (req, res) => {
  const { date } = req.body;
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  const target = num(req.body.target_calories, { min: 0, max: 20000 });
  const consumed = num(req.body.consumed_calories, { min: 0, max: 50000 });
  if (Number.isNaN(target) || Number.isNaN(consumed)) return badRequest(res, 'Invalid calories');

  const doc = await DailyNutrition.findOneAndUpdate(
    { user_id: req.user.id, date: new Date(date) },
    { user_id: req.user.id, date: new Date(date), target_calories: target ?? 1900, consumed_calories: consumed ?? 0 },
    { upsert: true, new: true, runValidators: true }
  );
  res.status(201).json({ message: 'Daily nutrition saved successfully', id: doc._id });
}));

app.get('/api/nutrition/daily/:userId/:date', selfOnly, ah(async (req, res) => {
  const { date } = req.params;
  if (!isDay(date)) return badRequest(res, 'A date in YYYY-MM-DD format is required');
  const doc = await DailyNutrition.findOne({ user_id: req.user.id, date: new Date(date) }).lean();
  res.json(doc || { user_id: req.user.id, date, target_calories: 1900, consumed_calories: 0 });
}));

app.get('/api/nutrition/weekly/:userId', selfOnly, ah(async (req, res) => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 7);
  const docs = await DailyNutrition.find({ user_id: req.user.id, date: { $gte: start, $lte: end } }).sort({ date: 1 }).lean();
  res.json(docs);
}));

// ----- Goals -----

app.post('/api/goals', ah(async (req, res) => {
  const { goal_type } = req.body;
  const target = num(req.body.target_calories, { min: 0, max: 20000 });
  if (!goal_type) return badRequest(res, 'Goal type is required');
  if (Number.isNaN(target)) return badRequest(res, 'Invalid target calories');

  // Validate before deactivating the current goal
  const goal = new UserGoal({ user_id: req.user.id, goal_type, target_calories: target ?? 1900 });
  await goal.validate();
  await UserGoal.updateMany({ user_id: req.user.id }, { is_active: false });
  await goal.save();
  res.status(201).json({ message: 'Goal created successfully', id: goal._id });
}));

app.get('/api/goals/:userId', selfOnly, ah(async (req, res) => {
  const goal = await UserGoal.findOne({ user_id: req.user.id, is_active: true }).sort({ createdAt: -1 }).lean();
  res.json(goal || { user_id: req.user.id, goal_type: 'maintain_health', target_calories: 1900, is_active: true });
}));

// ----- Profile -----

const PROFILE_FIELDS = ['display_name', 'avatar_initial', 'height', 'weight', 'age', 'workout_split', 'include_cardio', 'cardio_type', 'diet_preference', 'bio', 'recovery_days'];

app.post('/api/profile', ah(async (req, res) => {
  const update = {};
  for (const field of PROFILE_FIELDS) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }
  for (const [field, max] of [['height', 300], ['weight', 700], ['age', 120]]) {
    if (update[field] !== undefined && update[field] !== null) {
      const n = num(update[field], { min: 0, max });
      if (Number.isNaN(n)) return badRequest(res, `Invalid ${field}`);
      update[field] = n;
    }
  }
  if (typeof update.display_name === 'string') update.display_name = update.display_name.trim().slice(0, 50);
  if (typeof update.avatar_initial === 'string') update.avatar_initial = update.avatar_initial.slice(0, 1);
  if (update.recovery_days !== undefined && ![2, 3, 4].includes(Number(update.recovery_days))) {
    return badRequest(res, 'Recovery time must be 2, 3 or 4 days');
  }
  if (update.recovery_days !== undefined) update.recovery_days = Number(update.recovery_days);

  await UserProfile.findOneAndUpdate(
    { user_id: req.user.id },
    { $set: update, $setOnInsert: { user_id: req.user.id } },
    { upsert: true, new: true, runValidators: true }
  );

  // Keep the account name in sync with the display name
  if (update.display_name) await User.updateOne({ _id: req.user.id }, { name: update.display_name });

  res.json({ message: 'Profile updated successfully' });
}));

// Profile picture: anyone signed in (and not blocked) can view; only you can change yours
app.get('/api/profile/picture/:userId', ah(async (req, res) => {
  const { userId } = req.params;
  if (!isId(userId)) return badRequest(res, 'Invalid user id');
  if (userId !== req.user.id && (await Block.isBlockedEitherWay(req.user.id, userId))) {
    return res.json({ profile_picture: null });
  }
  const profile = await UserProfile.findOne({ user_id: userId }).select('profile_picture').lean();
  res.json({ profile_picture: profile?.profile_picture || null });
}));

app.post('/api/profile/picture', writeLimiter, ah(async (req, res) => {
  const { image_base64 } = req.body;
  if (image_base64 !== null) {
    if (!isImageDataUri(image_base64)) return badRequest(res, 'Please choose a JPEG, PNG or WebP image');
    if (image_base64.length > MAX_PROFILE_PICTURE_CHARS) return badRequest(res, 'Image is too large');
  }
  await UserProfile.findOneAndUpdate(
    { user_id: req.user.id },
    { $set: { profile_picture: image_base64 }, $setOnInsert: { user_id: req.user.id } },
    { upsert: true }
  );
  res.json({ message: image_base64 ? 'Profile picture updated' : 'Profile picture removed' });
}));

app.get('/api/profile/level/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  const stats = await UserStatistics.findOne({ user_id: req.params.userId }).lean();
  res.json(computeLevel(stats));
}));

app.get('/api/profile/badges/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  const stats = await UserStatistics.findOne({ user_id: req.params.userId }).lean();
  const all = buildBadges(stats);
  res.json({ badges: all.filter((b) => b.earned), all });
}));

app.get('/api/profile/:userId', selfOnly, ah(async (req, res) => {
  const profile = await UserProfile.findOne({ user_id: req.user.id }).lean();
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

  await PersonalBest.findOneAndUpdate(
    { user_id: req.user.id, exercise_name: name },
    { user_id: req.user.id, exercise_name: name, weight, reps, date_achieved: dateAchieved },
    { upsert: true, new: true }
  );
  res.json({ message: 'Personal best saved successfully' });
}));

app.get('/api/personal-bests/:userId', selfOnly, ah(async (req, res) => {
  const bests = await PersonalBest.find({ user_id: req.user.id }).sort({ weight: -1 }).lean();
  res.json(bests);
}));

// ----- Statistics & achievements -----

app.get('/api/achievements/:userId', selfOnly, ah(async (req, res) => {
  const stats = await UserStatistics.findOne({ user_id: req.user.id }).lean();
  res.json(buildAchievements(stats));
}));

app.get('/api/statistics/:userId', selfOnly, ah(async (req, res) => {
  const today = isDay(req.query.today) ? req.query.today : utcDay();
  const stats = await UserStatistics.findOne({ user_id: req.user.id }).lean();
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
  let stats = await UserStatistics.findOne({ user_id: userId });
  if (!stats) stats = new UserStatistics({ user_id: userId });

  const lastDay = stats.last_workout_day || (stats.last_workout_date ? utcDay(stats.last_workout_date) : null);
  let streak;
  if (!lastDay) streak = 1;
  else {
    const diff = dayDiff(lastDay, today);
    if (diff <= 0) streak = Math.max(stats.current_streak || 0, 1); // same day: no change
    else if (diff === 1) streak = (stats.current_streak || 0) + 1;  // consecutive day
    else streak = 1;                                                 // streak broken
  }

  if (countAsWorkout) {
    stats.total_workouts = (stats.total_workouts || 0) + 1;
    stats.total_calories_burned = (stats.total_calories_burned || 0) + (calories || 0);
    stats.total_workout_time = (stats.total_workout_time || 0) + (duration || 0);
  }
  stats.current_streak = streak;
  stats.longest_streak = Math.max(stats.longest_streak || 0, streak);
  stats.last_workout_date = new Date();
  if (!lastDay || dayDiff(lastDay, today) >= 0) stats.last_workout_day = today;
  await stats.save();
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
  if (!BodyMeasurement.METRICS.includes(metric)) return badRequest(res, 'Unknown measurement');
  const value = num(req.body.value, { min: 0, max: 1000 });
  if (value === undefined || Number.isNaN(value)) return badRequest(res, 'Please enter a valid number');

  const entry = await BodyMeasurement.create({ user_id: req.user.id, metric, value });

  // Weight also updates the profile so BMI and other screens stay in sync
  if (metric === 'weight') {
    await UserProfile.updateOne({ user_id: req.user.id }, { weight: value });
  }
  res.status(201).json({ message: 'Measurement saved', id: entry._id });
}));

// Returns { weight: [{ value, measured_at }, ...newest first], ... }
app.get('/api/body-measurements/:userId', selfOnly, ah(async (req, res) => {
  const entries = await BodyMeasurement.find({ user_id: req.user.id }).sort({ measured_at: -1 }).limit(1000).lean();
  const byMetric = {};
  for (const metric of BodyMeasurement.METRICS) byMetric[metric] = [];
  for (const e of entries) {
    if (byMetric[e.metric].length < 30) byMetric[e.metric].push({ value: e.value, measured_at: e.measured_at });
  }
  const profile = await UserProfile.findOne({ user_id: req.user.id }).select('height').lean();
  res.json({ measurements: byMetric, height: profile?.height || null });
}));

// ----- Users & friends -----

app.get('/api/users/search', ah(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) return badRequest(res, 'Search query must be at least 2 characters');

  const hidden = await Block.getHiddenUserIds(req.user.id);
  // Name: partial match. Email: exact match only, so emails can't be harvested.
  const users = await User.find({
    _id: { $nin: [...hidden, req.user.id] },
    banned: { $ne: true },
    $or: [
      { name: { $regex: escapeRegex(q.slice(0, 50)), $options: 'i' } },
      { email: normalizeEmail(q) }
    ]
  }).select('name').limit(20).lean();

  res.json(users.map((u) => ({ _id: u._id, id: u._id, name: u.name })));
}));

async function createFriendRequest(me, friendId) {
  if (!isId(friendId)) return { status: 400, message: 'Invalid user' };
  if (friendId === me) return { status: 400, message: 'Cannot send a friend request to yourself' };

  const friend = await User.findById(friendId).select('_id banned').lean();
  if (!friend || friend.banned) return { status: 404, message: 'User not found' };
  if (await Block.isBlockedEitherWay(me, friendId)) return { status: 404, message: 'User not found' };

  const existing = await Friend.findOne({
    $or: [
      { user_id: me, friend_id: friendId },
      { user_id: friendId, friend_id: me }
    ]
  });

  if (existing) {
    if (existing.status === 'accepted') return { status: 400, message: 'You are already friends' };
    if (existing.status === 'pending') {
      if (String(existing.user_id) === me) return { status: 400, message: 'Friend request already sent' };
      // They already asked us: accept it
      existing.status = 'accepted';
      existing.updated_at = new Date();
      await existing.save();
      return { status: 200, message: 'You are now friends', relationship: 'friends' };
    }
    // Previously rejected: start over
    await existing.deleteOne();
  }

  await Friend.create({ user_id: me, friend_id: friendId, status: 'pending' });
  return { status: 201, message: 'Friend request sent', relationship: 'outgoing' };
}

app.post('/api/friends/request', writeLimiter, ah(async (req, res) => {
  const result = await createFriendRequest(req.user.id, String(req.body.friend_id || ''));
  res.status(result.status).json({ message: result.message, relationship: result.relationship });
}));

app.get('/api/friends/requests/:userId', selfOnly, ah(async (req, res) => {
  const hidden = (await Block.getHiddenUserIds(req.user.id)).map(String);
  const requests = await Friend.getPendingRequests(req.user.id);
  res.json(requests.filter((r) => !hidden.includes(String(r.user_id))));
}));

app.put('/api/friends/request/:requestId', ah(async (req, res) => {
  const { requestId } = req.params;
  const { status } = req.body;
  if (!isId(requestId)) return badRequest(res, 'Invalid request id');
  if (!['accepted', 'rejected'].includes(status)) return badRequest(res, 'Status must be accepted or rejected');

  const request = await Friend.findById(requestId);
  // Only the person who received the request can answer it
  if (!request || String(request.friend_id) !== req.user.id || request.status !== 'pending') {
    return res.status(404).json({ message: 'Friend request not found' });
  }
  request.status = status;
  request.updated_at = new Date();
  await request.save();
  res.json({ message: `Friend request ${status}` });
}));

app.get('/api/friends/:userId', selfOnly, ah(async (req, res) => {
  const hidden = (await Block.getHiddenUserIds(req.user.id)).map(String);
  const friends = await Friend.getFriends(req.user.id);
  res.json(friends.filter((f) => !hidden.includes(String(f.id))));
}));

// Remove a friend, cancel a sent request, or decline a received one
app.delete('/api/friends/:friendId', ah(async (req, res) => {
  const { friendId } = req.params;
  if (!isId(friendId)) return badRequest(res, 'Invalid user id');
  await Friend.deleteMany({
    $or: [
      { user_id: req.user.id, friend_id: friendId },
      { user_id: friendId, friend_id: req.user.id }
    ]
  });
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
  await Friend.deleteMany({
    $or: [
      { user_id: req.user.id, friend_id: target },
      { user_id: target, friend_id: req.user.id }
    ]
  });
  res.json({ message: 'Removed', relationship: 'none' });
}));

app.get('/api/users/profile/:userId', ah(async (req, res) => {
  const { userId } = req.params;
  if (!isId(userId)) return badRequest(res, 'Invalid user id');
  if (userId !== req.user.id && (await Block.isBlockedEitherWay(req.user.id, userId))) {
    return res.status(404).json({ message: 'User not found' });
  }

  const user = await User.findById(userId).select('name createdAt banned').lean();
  if (!user || user.banned) return res.status(404).json({ message: 'User not found' });

  const [profile, stats, friendsCount, workoutsCount, relationship] = await Promise.all([
    UserProfile.findOne({ user_id: userId }).select('bio profile_picture').lean(),
    UserStatistics.findOne({ user_id: userId }).lean(),
    Friend.countDocuments({ $or: [{ user_id: userId }, { friend_id: userId }], status: 'accepted' }),
    WorkoutHistory.countDocuments({ user_id: userId }),
    relationshipBetween(req.user.id, userId)
  ]);

  res.json({
    id: user._id,
    name: user.name,
    bio: profile?.bio || '',
    joinDate: user.createdAt,
    followersCount: friendsCount,
    followingCount: friendsCount,
    friendsCount,
    workoutsCount,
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
    (!(await Block.isBlockedEitherWay(req.user.id, userId)) && (await Friend.areFriends(req.user.id, userId)));
  if (!allowed) return res.json([]);

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const workouts = await WorkoutHistory.find({ user_id: userId })
    .sort({ completed_at: -1 })
    .skip(offset)
    .limit(limit)
    .select('workout_type duration calories_burned completed_at')
    .lean();
  res.json(workouts);
}));

// ----- Social feed -----

app.post('/api/social/share', writeLimiter, ah(async (req, res) => {
  const { workout_id, image_base64 } = req.body;
  const caption = typeof req.body.caption === 'string' ? req.body.caption.trim() : '';
  const visibility = ['public', 'friends', 'private'].includes(req.body.visibility) ? req.body.visibility : 'friends';

  if (!isId(workout_id)) return badRequest(res, 'A workout is required');
  if (caption.length > 500) return badRequest(res, 'Caption must be 500 characters or fewer');

  const workout = await WorkoutHistory.findOne({ _id: workout_id, user_id: req.user.id }).lean();
  if (!workout) return res.status(404).json({ message: 'Workout not found' });

  const data = { user_id: req.user.id, workout_id, caption, visibility };
  if (image_base64) {
    if (!isImageDataUri(image_base64)) return badRequest(res, 'Please attach a JPEG, PNG or WebP image');
    if (image_base64.length > MAX_POST_IMAGE_CHARS) return badRequest(res, 'Image is too large (max ~3MB)');
    data.image_url = image_base64;
  }

  const post = await SharedWorkout.create(data);
  res.status(201).json({ message: 'Workout shared successfully', id: post._id });
}));

app.get('/api/social/feed/:userId', selfOnly, ah(async (req, res) => {
  const me = req.user.id;
  const [friends, hidden] = await Promise.all([Friend.getFriends(me), Block.getHiddenUserIds(me)]);
  const hiddenSet = new Set(hidden.map(String));
  const friendIds = friends.map((f) => f.id).filter((id) => !hiddenSet.has(String(id)));

  const posts = await SharedWorkout.find({
    hidden: { $ne: true },
    user_id: { $nin: hidden },
    $or: [
      { user_id: me },
      { user_id: { $in: friendIds }, visibility: { $in: ['friends', 'public'] } },
      { visibility: 'public' }
    ]
  })
    .populate('user_id', 'name banned')
    .populate('workout_id')
    .sort({ created_at: -1 })
    .limit(50);

  const visible = posts.filter((p) => p.user_id && !p.user_id.banned && p.workout_id);
  const liked = await WorkoutLike.find({ user_id: me, shared_workout_id: { $in: visible.map((p) => p._id) } })
    .select('shared_workout_id').lean();
  const likedSet = new Set(liked.map((l) => String(l.shared_workout_id)));

  res.json(visible.map((p) => ({
    id: p._id,
    user_id: p.user_id._id,
    user_name: p.user_id.name,
    is_own: String(p.user_id._id) === me,
    caption: p.caption,
    image_url: p.image_url,
    visibility: p.visibility,
    workout_type: p.workout_id.workout_type,
    duration: p.workout_id.duration,
    calories_burned: p.workout_id.calories_burned,
    likes_count: Math.max(p.likes_count || 0, 0),
    comments_count: Math.max(p.comments_count || 0, 0),
    user_liked: likedSet.has(String(p._id)),
    created_at: p.created_at
  })));
}));

// Delete your own post
app.delete('/api/social/post/:postId', ah(async (req, res) => {
  const { postId } = req.params;
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await SharedWorkout.findOne({ _id: postId, user_id: req.user.id });
  if (!post) return res.status(404).json({ message: 'Post not found' });
  await Promise.all([
    WorkoutLike.deleteMany({ shared_workout_id: postId }),
    WorkoutComment.deleteMany({ shared_workout_id: postId }),
    post.deleteOne()
  ]);
  res.json({ message: 'Post deleted' });
}));

app.post('/api/social/like', ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await SharedWorkout.findById(postId).lean();
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  try {
    await WorkoutLike.create({ user_id: req.user.id, shared_workout_id: postId });
  } catch (err) {
    if (err.code === 11000) return res.json({ message: 'Already liked' });
    throw err;
  }
  await SharedWorkout.updateOne({ _id: postId }, { $inc: { likes_count: 1 } });
  res.json({ message: 'Workout liked successfully' });
}));

app.delete('/api/social/like', ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const removed = await WorkoutLike.findOneAndDelete({ user_id: req.user.id, shared_workout_id: postId });
  if (removed) await SharedWorkout.updateOne({ _id: postId, likes_count: { $gt: 0 } }, { $inc: { likes_count: -1 } });
  res.json({ message: 'Like removed successfully' });
}));

app.post('/api/social/comment', writeLimiter, ah(async (req, res) => {
  const postId = String(req.body.shared_workout_id || '');
  const text = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  if (!text) return badRequest(res, 'Comment cannot be empty');
  if (text.length > 1000) return badRequest(res, 'Comment must be 1000 characters or fewer');

  const post = await SharedWorkout.findById(postId).lean();
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  const replyTo = isId(req.body.reply_to) ? req.body.reply_to : null;
  await WorkoutComment.create({ user_id: req.user.id, shared_workout_id: postId, comment: text, reply_to: replyTo });
  await SharedWorkout.updateOne({ _id: postId }, { $inc: { comments_count: 1 } });
  res.status(201).json({ message: 'Comment added successfully' });
}));

app.get('/api/social/comments/:sharedWorkoutId', ah(async (req, res) => {
  const postId = req.params.sharedWorkoutId;
  if (!isId(postId)) return badRequest(res, 'Invalid post id');
  const post = await SharedWorkout.findById(postId).lean();
  if (!(await canViewPost(req.user.id, post))) return res.status(404).json({ message: 'Post not found' });

  const hidden = await Block.getHiddenUserIds(req.user.id);
  const comments = await WorkoutComment.getCommentsForWorkout(postId, req.user.id, hidden);
  res.json(comments.map((c) => ({
    ...c,
    is_own: String(c.user_id) === req.user.id,
    can_delete: String(c.user_id) === req.user.id || String(post.user_id) === req.user.id
  })));
}));

// Delete a comment: its author or the post's owner can do this
app.delete('/api/social/comment/:commentId', ah(async (req, res) => {
  const { commentId } = req.params;
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  const comment = await WorkoutComment.findById(commentId);
  if (!comment) return res.status(404).json({ message: 'Comment not found' });
  const post = await SharedWorkout.findById(comment.shared_workout_id).select('user_id').lean();
  const allowed = String(comment.user_id) === req.user.id || (post && String(post.user_id) === req.user.id);
  if (!allowed) return res.status(403).json({ message: 'You can only delete your own comments' });

  await comment.deleteOne();
  await SharedWorkout.updateOne({ _id: comment.shared_workout_id, comments_count: { $gt: 0 } }, { $inc: { comments_count: -1 } });
  res.json({ message: 'Comment deleted' });
}));

app.post('/api/social/comment/like', ah(async (req, res) => {
  const commentId = String(req.body.comment_id || '');
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  await WorkoutComment.updateOne(
    { _id: commentId, hidden: { $ne: true }, 'likes.user_id': { $ne: req.user.id } },
    { $push: { likes: { user_id: req.user.id, created_at: new Date() } } }
  );
  res.json({ message: 'Comment liked successfully' });
}));

app.delete('/api/social/comment/like', ah(async (req, res) => {
  const commentId = String(req.body.comment_id || '');
  if (!isId(commentId)) return badRequest(res, 'Invalid comment id');
  await WorkoutComment.updateOne({ _id: commentId }, { $pull: { likes: { user_id: req.user.id } } });
  res.json({ message: 'Comment unliked successfully' });
}));

// ----- Blocking -----

app.get('/api/blocks', ah(async (req, res) => {
  const blocks = await Block.find({ blocker_id: req.user.id }).populate('blocked_id', 'name').sort({ createdAt: -1 }).lean();
  res.json(blocks.filter((b) => b.blocked_id).map((b) => ({ id: b.blocked_id._id, name: b.blocked_id.name, blocked_at: b.createdAt })));
}));

app.post('/api/blocks', writeLimiter, ah(async (req, res) => {
  const target = String(req.body.user_id || '');
  if (!isId(target)) return badRequest(res, 'Invalid user id');
  if (target === req.user.id) return badRequest(res, 'You cannot block yourself');
  if (!(await User.exists({ _id: target }))) return res.status(404).json({ message: 'User not found' });

  await Block.updateOne(
    { blocker_id: req.user.id, blocked_id: target },
    { $setOnInsert: { blocker_id: req.user.id, blocked_id: target } },
    { upsert: true }
  );
  // Blocking also ends any friendship or pending request
  await Friend.deleteMany({
    $or: [
      { user_id: req.user.id, friend_id: target },
      { user_id: target, friend_id: req.user.id }
    ]
  });
  res.json({ message: 'User blocked. You will no longer see each other\'s posts or comments.' });
}));

app.delete('/api/blocks/:userId', ah(async (req, res) => {
  if (!isId(req.params.userId)) return badRequest(res, 'Invalid user id');
  await Block.deleteOne({ blocker_id: req.user.id, blocked_id: req.params.userId });
  res.json({ message: 'User unblocked' });
}));

// ----- Reporting -----

app.post('/api/reports', writeLimiter, ah(async (req, res) => {
  const { target_type, target_id } = req.body;
  const reason = typeof req.body.reason === 'string' ? req.body.reason : 'other';
  const details = typeof req.body.details === 'string' ? req.body.details.trim().slice(0, 1000) : '';
  if (!['post', 'comment', 'user'].includes(target_type)) return badRequest(res, 'Invalid report type');
  if (!isId(target_id)) return badRequest(res, 'Invalid item');

  let targetUserId;
  let preview = '';
  if (target_type === 'post') {
    const post = await SharedWorkout.findById(target_id).lean();
    if (!post) return res.status(404).json({ message: 'Post not found' });
    targetUserId = post.user_id;
    preview = post.caption || '(no caption)';
  } else if (target_type === 'comment') {
    const comment = await WorkoutComment.findById(target_id).lean();
    if (!comment) return res.status(404).json({ message: 'Comment not found' });
    targetUserId = comment.user_id;
    preview = comment.comment;
  } else {
    if (!(await User.exists({ _id: target_id }))) return res.status(404).json({ message: 'User not found' });
    targetUserId = target_id;
  }
  if (String(targetUserId) === req.user.id) return badRequest(res, 'You cannot report yourself');

  try {
    await Report.create({ reporter_id: req.user.id, target_type, target_id, target_user_id: targetUserId, reason, details });
  } catch (err) {
    if (err.code === 11000) return res.json({ message: 'Thanks, you already reported this. We\'re reviewing it.' });
    throw err;
  }

  // Auto-hide content with several independent reports until an admin reviews it
  if (target_type !== 'user') {
    const count = await Report.countDocuments({ target_type, target_id, status: 'open' });
    if (count >= AUTO_HIDE_REPORT_THRESHOLD) {
      const Model = target_type === 'post' ? SharedWorkout : WorkoutComment;
      await Model.updateOne({ _id: target_id }, { hidden: true });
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

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That upload is too large' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ message: 'Invalid data' });
  console.error('Server error:', err);
  res.status(500).json({ message: 'Server error' });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

if (require.main === module) {
  mongoose.connect(MONGODB_URI)
    .then(() => {
      console.log('Connected to MongoDB');
      app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
      verifyEmail();
    })
    .catch((err) => {
      console.error('Error connecting to MongoDB:', err.message);
      process.exit(1);
    });
}

module.exports = app;
