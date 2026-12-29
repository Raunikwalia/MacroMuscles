// MySQL access: connection pool, schema, and a few small helpers.
//
// Configure with DATABASE_URL, e.g. mysql://user:password@host:3306/macromuscles
// TLS is used for any host other than localhost (managed hosts like TiDB Cloud and
// Aiven require it). Override with DB_SSL=true/false; pass a CA certificate in
// DB_SSL_CA (PEM text, "\n" escapes allowed) if your host uses a private CA.
//
// Row ids are 24-character hex strings (same format the app has always used), and
// the id column is called `_id`, so API responses keep their shape.

const crypto = require('crypto');
const mysql = require('mysql2/promise');

let pool = null;
let poolConfig = null;

// Time-ordered 24-hex id: 4-byte seconds timestamp + 8 random bytes
function newId() {
  const seconds = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  return seconds + crypto.randomBytes(8).toString('hex');
}

function sslConfig(host) {
  const flag = String(process.env.DB_SSL || '').toLowerCase();
  if (flag === 'false') return undefined;
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host);
  if (isLocal && flag !== 'true') return undefined;
  const ca = process.env.DB_SSL_CA ? process.env.DB_SSL_CA.replace(/\\n/g, '\n') : undefined;
  return { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(ca ? { ca } : {}) };
}

// TINYINT(1) columns come back as true/false instead of 1/0
function typeCast(field, next) {
  if (field.type === 'TINY' && field.length === 1) {
    const value = field.string();
    return value === null ? null : value === '1';
  }
  return next();
}

function connect(databaseUrl) {
  const url = new URL(databaseUrl);
  if (!/^mysqls?:$/.test(url.protocol)) throw new Error('DATABASE_URL must start with mysql://');
  poolConfig = {
    host: url.hostname,
    port: Number(url.port) || 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')) || 'macromuscles',
    ssl: sslConfig(url.hostname),
    timezone: 'Z',
    charset: 'utf8mb4',
    connectionLimit: Number(process.env.DB_POOL_SIZE) || 10,
    enableKeepAlive: true,
    typeCast
  };
  pool = mysql.createPool(poolConfig);
  // Store and compare all timestamps in UTC
  pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  return pool;
}

// Arrays and plain objects are stored as JSON text
function prepare(row) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === undefined) continue;
    out[key] = Array.isArray(value) || (value && value.constructor === Object) ? JSON.stringify(value) : value;
  }
  return out;
}

// `IN (?)` with an empty list is a syntax error; '' never matches a real id
const list = (ids) => (ids && ids.length ? ids.map(String) : ['']);

async function query(sql, params, conn = pool) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

async function one(sql, params, conn = pool) {
  const rows = await query(sql, params, conn);
  return rows[0] || null;
}

async function insert(table, data, conn = pool) {
  const row = { _id: newId(), ...data };
  await conn.query('INSERT INTO ?? SET ?', [table, prepare(row)]);
  return row._id;
}

async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

const ID = 'CHAR(24) NOT NULL';
const TIMESTAMPS = `
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updatedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`;
const TABLE_OPTIONS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    _id ${ID} PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    accepted_terms_at DATETIME(3) NULL,
    banned TINYINT(1) NOT NULL DEFAULT 0,
    reset_code_hash VARCHAR(255) NULL,
    reset_code_expires DATETIME(3) NULL,
    reset_attempts INT NOT NULL DEFAULT 0,
    ${TIMESTAMPS},
    UNIQUE KEY uniq_email (email)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS user_profiles (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    display_name VARCHAR(100) NULL,
    avatar_initial VARCHAR(4) NULL,
    height DOUBLE NULL,
    weight DOUBLE NULL,
    age DOUBLE NULL,
    workout_split VARCHAR(32) NULL,
    include_cardio TINYINT(1) NOT NULL DEFAULT 0,
    cardio_type VARCHAR(32) NULL,
    recovery_days INT NOT NULL DEFAULT 3,
    diet_preference VARCHAR(32) NULL,
    bio VARCHAR(300) NOT NULL DEFAULT '',
    profile_picture MEDIUMTEXT NULL,
    ${TIMESTAMPS},
    UNIQUE KEY uniq_user (user_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS workout_history (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    workout_type VARCHAR(100) NOT NULL,
    duration DOUBLE NOT NULL,
    calories_burned DOUBLE NOT NULL DEFAULT 0,
    muscle_groups JSON NULL,
    completed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    KEY idx_user_completed (user_id, completed_at)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS challenge_progress (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    challenge_name VARCHAR(255) NOT NULL,
    duration DOUBLE NOT NULL,
    distance DOUBLE NULL,
    speed DOUBLE NULL,
    muscle_groups JSON NULL,
    completed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    KEY idx_user_completed (user_id, completed_at),
    KEY idx_user_name_completed (user_id, challenge_name, completed_at)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS daily_nutrition (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    \`date\` DATETIME(3) NOT NULL,
    target_calories DOUBLE NOT NULL DEFAULT 1900,
    consumed_calories DOUBLE NOT NULL DEFAULT 0,
    ${TIMESTAMPS},
    UNIQUE KEY uniq_user_date (user_id, \`date\`)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS user_goals (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    goal_type VARCHAR(32) NOT NULL,
    target_calories DOUBLE NOT NULL DEFAULT 1900,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    ${TIMESTAMPS},
    KEY idx_user_active (user_id, is_active, createdAt)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS personal_bests (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    exercise_name VARCHAR(100) NOT NULL,
    weight DOUBLE NOT NULL,
    reps DOUBLE NULL,
    date_achieved DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    UNIQUE KEY uniq_user_exercise (user_id, exercise_name)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS user_statistics (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    total_workouts INT NOT NULL DEFAULT 0,
    total_calories_burned DOUBLE NOT NULL DEFAULT 0,
    total_workout_time DOUBLE NOT NULL DEFAULT 0,
    longest_streak INT NOT NULL DEFAULT 0,
    current_streak INT NOT NULL DEFAULT 0,
    last_workout_date DATETIME(3) NULL,
    last_workout_day VARCHAR(10) NULL,
    ${TIMESTAMPS},
    UNIQUE KEY uniq_user (user_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS friends (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    friend_id ${ID},
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    UNIQUE KEY uniq_pair (user_id, friend_id),
    KEY idx_friend (friend_id, status)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS shared_workouts (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    workout_id ${ID},
    caption VARCHAR(500) NULL,
    image_url MEDIUMTEXT NULL,
    visibility VARCHAR(16) NOT NULL DEFAULT 'friends',
    likes_count INT NOT NULL DEFAULT 0,
    comments_count INT NOT NULL DEFAULT 0,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    KEY idx_user_created (user_id, created_at),
    KEY idx_visibility_created (visibility, created_at),
    KEY idx_workout (workout_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS workout_likes (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    shared_workout_id ${ID},
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    UNIQUE KEY uniq_like (user_id, shared_workout_id),
    KEY idx_post (shared_workout_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS workout_comments (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    shared_workout_id ${ID},
    \`comment\` VARCHAR(1000) NOT NULL,
    reply_to CHAR(24) NULL,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    KEY idx_post_created (shared_workout_id, created_at),
    KEY idx_user (user_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS comment_likes (
    comment_id ${ID},
    user_id ${ID},
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (comment_id, user_id),
    KEY idx_user (user_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS blocks (
    _id ${ID} PRIMARY KEY,
    blocker_id ${ID},
    blocked_id ${ID},
    ${TIMESTAMPS},
    UNIQUE KEY uniq_pair (blocker_id, blocked_id),
    KEY idx_blocked (blocked_id)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS reports (
    _id ${ID} PRIMARY KEY,
    reporter_id ${ID},
    target_type VARCHAR(16) NOT NULL,
    target_id ${ID},
    target_user_id CHAR(24) NULL,
    reason VARCHAR(32) NOT NULL DEFAULT 'other',
    details VARCHAR(1000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'open',
    ${TIMESTAMPS},
    UNIQUE KEY uniq_report (reporter_id, target_type, target_id),
    KEY idx_status_created (status, createdAt),
    KEY idx_target (target_type, target_id, status)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS food_logs (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    day CHAR(10) NOT NULL,
    meal VARCHAR(16) NOT NULL,
    name VARCHAR(100) NOT NULL,
    calories DOUBLE NOT NULL DEFAULT 0,
    protein DOUBLE NOT NULL DEFAULT 0,
    carbs DOUBLE NOT NULL DEFAULT 0,
    fat DOUBLE NOT NULL DEFAULT 0,
    ${TIMESTAMPS},
    KEY idx_user_day (user_id, day),
    KEY idx_user_created (user_id, createdAt)
  ) ${TABLE_OPTIONS}`,

  `CREATE TABLE IF NOT EXISTS body_measurements (
    _id ${ID} PRIMARY KEY,
    user_id ${ID},
    metric VARCHAR(16) NOT NULL,
    \`value\` DOUBLE NOT NULL,
    measured_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ${TIMESTAMPS},
    KEY idx_user_metric_measured (user_id, metric, measured_at)
  ) ${TABLE_OPTIONS}`
];

// Creates the database (if the host allows it) and any missing tables. Safe to run on every start.
async function ensureSchema() {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    if (err.code !== 'ER_BAD_DB_ERROR') throw err;
    const { database, connectionLimit, enableKeepAlive, ...rest } = poolConfig;
    const conn = await mysql.createConnection(rest);
    try {
      await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [database]);
      console.log(`Created database "${database}"`);
    } finally {
      await conn.end();
    }
  }
  for (const statement of SCHEMA) await pool.query(statement);
}

module.exports = { connect, ensureSchema, query, one, insert, transaction, list, newId, getPool: () => pool };
