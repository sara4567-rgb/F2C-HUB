// Seed script to create or update the sole Admin account from .env credentials
const path = require('node:path');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const db = require('./database');

const BCRYPT_ROUNDS = 12;

async function seedAdmin() {
  const name = (process.env.ADMIN_NAME || 'Platform Admin').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !password) {
    console.error('Missing ADMIN_EMAIL or ADMIN_PASSWORD in .env file.');
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('ADMIN_PASSWORD in .env must be at least 10 characters long.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email);

  if (existing) {
    db.prepare(
      "UPDATE users SET name = ?, password_hash = ?, role = 'admin', is_blocked = 0 WHERE id = ?"
    ).run(name, passwordHash, existing.id);
    console.log(`Admin account updated from .env: ${email}`);
  } else {
    db.prepare(
      "INSERT INTO users (name, email, password_hash, role, bio) VALUES (?, ?, ?, 'admin', ?)"
    ).run(name, email, passwordHash, 'Marketplace administrator');
    console.log(`Admin account seeded from .env: ${email}`);
  }
}

seedAdmin().catch((err) => {
  console.error('Failed to seed admin:', err);
  process.exit(1);
});
