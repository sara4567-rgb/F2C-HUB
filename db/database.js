// Database connection, safe schema migrations, escrow ledger, chat threads, and skill tests using node:sqlite
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const {
  ALLOWED_SKILLS,
  normalizeCategoryKey,
  normalizeSkillToken
} = require('../src/constants/taxonomy');
const { SAMPLE_SERVICE_TRANSLATIONS } = require('../src/constants/sample-translations');

const isVercel = Boolean(process.env.VERCEL);
const configuredDbPath = process.env.DB_PATH;
const dbPath = isVercel
  ? (configuredDbPath && path.isAbsolute(configuredDbPath)
      ? configuredDbPath
      : path.join(os.tmpdir(), 'marketplace.db'))
  : path.resolve(__dirname, '..', configuredDbPath || './db/marketplace.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

// Enable foreign keys; use WAL locally and DELETE on ephemeral serverless /tmp storage
db.exec('PRAGMA foreign_keys = ON;');
db.exec(isVercel ? 'PRAGMA journal_mode = DELETE;' : 'PRAGMA journal_mode = WAL;');

// Core tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('client', 'freelancer', 'admin')),
    bio TEXT NOT NULL DEFAULT '',
    is_blocked INTEGER NOT NULL DEFAULT 0,
    wallet_balance_dzd INTEGER NOT NULL DEFAULT 0,
    freelancer_level INTEGER NOT NULL DEFAULT 1,
    xp_points INTEGER NOT NULL DEFAULT 0,
    tests_passed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    title_ar TEXT NOT NULL DEFAULT '',
    title_fr TEXT NOT NULL DEFAULT '',
    description_ar TEXT NOT NULL DEFAULT '',
    description_fr TEXT NOT NULL DEFAULT '',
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

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_ref TEXT NOT NULL UNIQUE,
    service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    buyer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    buyer_name TEXT NOT NULL,
    buyer_email TEXT NOT NULL,
    amount_dzd INTEGER NOT NULL CHECK(amount_dzd > 0),
    platform_fee_dzd INTEGER NOT NULL DEFAULT 0,
    net_freelancer_dzd INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL CHECK(payment_method IN ('edahabia', 'baridimob')),
    payment_status TEXT NOT NULL DEFAULT 'pending_confirmation' CHECK(payment_status IN ('pending_confirmation', 'paid', 'cancelled')),
    escrow_status TEXT NOT NULL DEFAULT 'escrowed' CHECK(escrow_status IN ('escrowed', 'released', 'cancelled', 'refunded')),
    freelancer_delivered INTEGER NOT NULL DEFAULT 0,
    freelancer_delivered_at TEXT,
    client_received INTEGER NOT NULL DEFAULT 0,
    client_received_at TEXT,
    released_at TEXT,
    receipt_ref TEXT NOT NULL DEFAULT '',
    project_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    tx_type TEXT NOT NULL CHECK(tx_type IN ('escrow_hold', 'freelancer_payout', 'platform_fee', 'refund')),
    amount_dzd INTEGER NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    freelancer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS test_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    score_percent INTEGER NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    xp_awarded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_services_category ON services(category);
  CREATE INDEX IF NOT EXISTS idx_services_price ON services(price);
  CREATE INDEX IF NOT EXISTS idx_services_freelancer ON services(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_messages_freelancer ON messages(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_orders_freelancer ON orders(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_user_id);
  CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_conv_client ON conversations(client_id);
  CREATE INDEX IF NOT EXISTS idx_conv_freelancer ON conversations(freelancer_id);
  CREATE INDEX IF NOT EXISTS idx_chat_msg_conv ON chat_messages(conversation_id);
  CREATE INDEX IF NOT EXISTS idx_test_attempts_user ON test_attempts(user_id);
`);

// Safely add new columns to existing local SQLite tables without losing user data
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn('users', 'wallet_balance_dzd', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'freelancer_level', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('users', 'xp_points', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'tests_passed', 'INTEGER NOT NULL DEFAULT 0');

ensureColumn('services', 'title_ar', "TEXT NOT NULL DEFAULT ''");
ensureColumn('services', 'title_fr', "TEXT NOT NULL DEFAULT ''");
ensureColumn('services', 'description_ar', "TEXT NOT NULL DEFAULT ''");
ensureColumn('services', 'description_fr', "TEXT NOT NULL DEFAULT ''");

ensureColumn('orders', 'platform_fee_dzd', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('orders', 'net_freelancer_dzd', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('orders', 'escrow_status', "TEXT NOT NULL DEFAULT 'escrowed'");
ensureColumn('orders', 'freelancer_delivered', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('orders', 'freelancer_delivered_at', 'TEXT');
ensureColumn('orders', 'client_received', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('orders', 'client_received_at', 'TEXT');
ensureColumn('orders', 'released_at', 'TEXT');

// Backfill 3% fee / 97% net calculation on any pre-existing orders
function backfillOrderFeeSplit() {
  const rows = db.prepare('SELECT id, amount_dzd FROM orders WHERE net_freelancer_dzd = 0').all();
  const stmt = db.prepare('UPDATE orders SET platform_fee_dzd = ?, net_freelancer_dzd = ? WHERE id = ?');
  for (const row of rows) {
    const fee = Math.round(row.amount_dzd * 0.03);
    stmt.run(fee, row.amount_dzd - fee, row.id);
  }
}
backfillOrderFeeSplit();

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

// Convert any legacy small USD prices (< 500) to realistic DZD values once without losing user edits
function migrateLegacyUsdPricesToDzd() {
  const rows = db.prepare('SELECT id, price FROM services WHERE price < 500').all();
  const updatePrice = db.prepare("UPDATE services SET price = ?, updated_at = datetime('now') WHERE id = ?");
  for (const row of rows) {
    const converted = Math.max(500, Math.round((row.price * 135) / 500) * 500);
    updatePrice.run(converted, row.id);
  }
}
migrateLegacyUsdPricesToDzd();

// Populate Arabic & French translations on built-in sample services so language switching translates 100% of cards
function backfillSampleServiceTranslations() {
  const stmt = db.prepare(`
    UPDATE services
    SET title_ar = CASE WHEN title_ar = '' THEN ? ELSE title_ar END,
        description_ar = CASE WHEN description_ar = '' THEN ? ELSE description_ar END,
        title_fr = CASE WHEN title_fr = '' THEN ? ELSE title_fr END,
        description_fr = CASE WHEN description_fr = '' THEN ? ELSE description_fr END
    WHERE title = ?
  `);
  for (const t of SAMPLE_SERVICE_TRANSLATIONS) {
    stmt.run(t.title_ar, t.description_ar, t.title_fr, t.description_fr, t.matchTitle);
  }
}
backfillSampleServiceTranslations();

// Populate a fresh ephemeral Vercel /tmp database so the demo site has full multilingual content out of the box
function seedIfEmptyForServerless() {
  if (!isVercel) return;

  const { userCount } = db.prepare('SELECT COUNT(*) AS userCount FROM users').get();
  if (userCount > 0) return;

  const demoPasswordHash = bcrypt.hashSync('DemoUser123!', 10);
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, bio, freelancer_level, xp_points, tests_passed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleUsers = [
    ['Nadia Mansouri', 'nadia@freelance.test', demoPasswordHash, 'freelancer', 'Senior UI/UX & brand designer crafting clean responsive interfaces and design systems.', 2, 120, 1],
    ['Karim Benali', 'karim@freelance.test', demoPasswordHash, 'freelancer', 'Full-stack Node.js & SQLite developer building fast, secure web applications.', 3, 240, 2],
    ['Yasmine Haddad', 'yasmine@freelance.test', demoPasswordHash, 'freelancer', 'Motion designer & frontend specialist focused on accessible, responsive landing pages.', 1, 0, 0],
    ['Omar Ziani', 'omar@client.test', demoPasswordHash, 'client', 'Startup founder looking for vetted product design and web engineering.', 1, 0, 0],
    ['Salma Khelifi', 'salma@client.test', demoPasswordHash, 'client', 'E-commerce owner scaling digital storefronts and content campaigns.', 1, 0, 0]
  ];

  for (const user of sampleUsers) {
    insertUser.run(...user);
  }

  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (adminEmail && adminPassword.length >= 10) {
    const adminName = (process.env.ADMIN_NAME || 'Platform Admin').trim();
    const adminHash = bcrypt.hashSync(adminPassword, 12);
    insertUser.run(adminName, adminEmail, adminHash, 'admin', 'Marketplace administrator', 1, 0, 0);
  }

  const getUserId = db.prepare('SELECT id FROM users WHERE email = ?');
  const nadiaId = getUserId.get('nadia@freelance.test')?.id;
  const karimId = getUserId.get('karim@freelance.test')?.id;
  const yasmineId = getUserId.get('yasmine@freelance.test')?.id;
  const omarId = getUserId.get('omar@client.test')?.id;
  const salmaId = getUserId.get('salma@client.test')?.id;

  const { serviceCount } = db.prepare('SELECT COUNT(*) AS serviceCount FROM services').get();
  if (serviceCount === 0 && nadiaId && karimId && yasmineId) {
    const insertService = db.prepare(`
      INSERT INTO services (freelancer_id, title, description, category, skills, price, delivery_days)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const sampleServices = [
      [karimId, 'Responsive HTML, CSS & Express Web App', 'I will build a clean, fast, and security-hardened web application with responsive layouts, REST API routes, and SQLite database storage tailored to your business workflow.', 'web_dev', 'html, css, javascript, nodejs, express, sqlite', 25000, 5],
      [nadiaId, 'Modern Brand Identity & Logo Design System', 'Complete brand package including an original vector logo, cohesive color palette, typography pairing, and social/web usage guidelines delivered cleanly.', 'branding', 'logo_design, branding, typography, figma, color_systems', 18000, 4],
      [yasmineId, 'High-Converting SaaS Landing Page UI & Code', 'Accessible, mobile-first landing page built in semantic HTML and modern CSS with keyboard-friendly navigation, crisp animations, and reduced-motion fallbacks.', 'web_dev', 'html, css, accessibility, ui_design, vanilla_js', 16000, 3],
      [nadiaId, 'Mobile & Web Dashboard UI/UX Prototype', 'User-centered wireframe and polished interactive prototype for your SaaS product or marketplace dashboard with clear hierarchy and responsive breakpoints.', 'ui_ux', 'figma, wireframing, ui_design, prototyping, design_systems', 30000, 6],
      [karimId, 'Node.js API Security Audit & Hardening', 'Full review and fix of authentication, bcrypt hashing, CSRF tokens, XSS prevention, Helmet headers, rate limiting, and SQLite parameterized queries.', 'web_dev', 'nodejs, express, security, sqlite, authentication', 20000, 2],
      [yasmineId, 'Animated Product Hero GIF & Micro-Interactions', 'Bespoke lightweight animated hero visual with a matching high-res still fallback for reduced-motion accessibility compliance.', 'video_motion', 'motion_graphics, gif_animation, css_motion, illustration', 12000, 3],
      [nadiaId, 'Technical Product Copywriting & UX Microcopy', 'Clear, persuasive landing page headlines, onboarding flows, and helpful error messages written for clarity and user trust.', 'writing_content', 'ux_writing, copywriting, landing_pages, product_messaging', 9500, 2],
      [karimId, 'SEO & Core Web Vitals Performance Optimization', 'Audit and optimize images, CSS delivery, semantic tags, and server caching so your site scores 95+ on Lighthouse performance and accessibility.', 'marketing_seo', 'seo, performance, accessibility, html, analytics', 14500, 4]
    ];

    for (const s of sampleServices) {
      insertService.run(...s);
    }

    backfillSampleServiceTranslations();

    const firstKarimService = db.prepare('SELECT id FROM services WHERE freelancer_id = ? LIMIT 1').get(karimId);
    const firstNadiaService = db.prepare('SELECT id FROM services WHERE freelancer_id = ? LIMIT 1').get(nadiaId);
    const insertMessage = db.prepare(`
      INSERT INTO messages (service_id, freelancer_id, sender_user_id, sender_name, sender_email, body)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    if (firstKarimService && omarId) {
      insertMessage.run(firstKarimService.id, karimId, omarId, 'Omar Ziani', 'omar@client.test', 'Hi Karim, we need an Express + SQLite portal for our local team with clean role permissions. Are you available this week?');
    }
    if (firstNadiaService && salmaId) {
      insertMessage.run(firstNadiaService.id, nadiaId, salmaId, 'Salma Khelifi', 'salma@client.test', 'Hello Nadia! Loved your typography style. Can you refresh our boutique store logo and color system?');
    }
  }
}

seedIfEmptyForServerless();

module.exports = db;
