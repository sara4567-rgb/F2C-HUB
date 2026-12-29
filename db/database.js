// Database connection and schema initialization using Node's built-in node:sqlite
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const {
  ALLOWED_SKILLS,
  normalizeCategoryKey,
  normalizeSkillToken
} = require('../src/constants/taxonomy');

const dbPath = path.resolve(__dirname, '..', process.env.DB_PATH || './db/marketplace.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

// Enable foreign keys and WAL mode for reliability
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// Create core tables if they do not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('client', 'freelancer', 'admin')),
    bio TEXT NOT NULL DEFAULT '',
    is_blocked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    skills TEXT NOT NULL,
    price INTEGER NOT NULL CHECK(price > 0),
    delivery_days INTEGER NOT NULL CHECK(delivery_days > 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_services_category ON services(category);
  CREATE INDEX IF NOT EXISTS idx_services_price ON services(price);
  CREATE INDEX IF NOT EXISTS idx_services_freelancer ON services(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_messages_freelancer ON messages(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
`);

// Upgrade any existing legacy category/skill labels in SQLite to canonical keys without losing data
function migrateTaxonomyKeys() {
  const rows = db.prepare('SELECT id, category, skills FROM services').all();
  const updateStmt = db.prepare('UPDATE services SET category = ?, skills = ? WHERE id = ?');

  for (const row of rows) {
    const nextCategory = normalizeCategoryKey(row.category) || row.category;
    const normalizedSkills = String(row.skills || '')
      .split(',')
      .map((token) => normalizeSkillToken(token))
      .filter((k, idx, arr) => k && ALLOWED_SKILLS.includes(k) && arr.indexOf(k) === idx);

    const nextSkills = normalizedSkills.length > 0 ? normalizedSkills.join(', ') : row.skills;
    if (nextCategory !== row.category || nextSkills !== row.skills) {
      updateStmt.run(nextCategory, nextSkills, row.id);
    }
  }
}

migrateTaxonomyKeys();

module.exports = db;
