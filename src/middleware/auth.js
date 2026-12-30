// Session management, role guards, and cookie helpers backed by SQLite
const crypto = require('node:crypto');
const db = require('../../db/database');

const COOKIE_NAME = 'fh_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS
  };
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function issueNewSession(res, userId = null) {
  const sid = generateToken();
  const csrfToken = generateToken();
  const expiresAt = Date.now() + SESSION_TTL_MS;

  db.prepare(
    'INSERT INTO sessions (sid, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)'
  ).run(sid, userId, csrfToken, expiresAt);

  res.cookie(COOKIE_NAME, sid, getCookieOptions());
  return { sid, csrfToken };
}

// Loads or creates a server-side SQLite session for every visitor so CSRF & auth work reliably
function sessionMiddleware(req, res, next) {
  try {
    // Opportunistically purge expired sessions (~5% of requests)
    if (Math.random() < 0.05) {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    }

    const rawSid = req.cookies?.[COOKIE_NAME];
    const sid = typeof rawSid === 'string' && /^[a-f0-9]{64}$/.test(rawSid) ? rawSid : null;

    if (sid) {
      const row = db
        .prepare(
          `SELECT s.sid, s.user_id, s.csrf_token, s.expires_at,
                  u.id AS u_id, u.name, u.email, u.role, u.bio, u.is_blocked,
                  u.wallet_balance_dzd, u.freelancer_level, u.xp_points, u.tests_passed
           FROM sessions s
           LEFT JOIN users u ON u.id = s.user_id
           WHERE s.sid = ? AND s.expires_at > ?`
        )
        .get(sid, Date.now());

      if (row) {
        // Immediately revoke session if the user was blocked or removed
        if (row.user_id && (!row.u_id || row.is_blocked === 1)) {
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
          const fresh = issueNewSession(res, null);
          req.sessionId = fresh.sid;
          req.csrfToken = fresh.csrfToken;
          req.user = null;
          return next();
        }

        req.sessionId = row.sid;
        req.csrfToken = row.csrf_token;
        req.user = row.u_id
          ? {
              id: row.u_id,
              name: row.name,
              email: row.email,
              role: row.role,
              bio: row.bio,
              wallet_balance_dzd: row.wallet_balance_dzd || 0,
              freelancer_level: row.freelancer_level || 1,
              xp_points: row.xp_points || 0,
              tests_passed: row.tests_passed || 0
            }
          : null;
        return next();
      }
    }

    // No valid session found — issue a clean guest session cookie + CSRF token
    const fresh = issueNewSession(res, null);
    req.sessionId = fresh.sid;
    req.csrfToken = fresh.csrfToken;
    req.user = null;
    return next();
  } catch (err) {
    return next(err);
  }
}

// Rotates session ID on login/signup to prevent session fixation attacks
function rotateSession(req, res, userId) {
  if (req.sessionId) {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(req.sessionId);
  }
  const fresh = issueNewSession(res, userId);
  req.sessionId = fresh.sid;
  req.csrfToken = fresh.csrfToken;
  return fresh;
}

function destroySession(req, res) {
  if (req.sessionId) {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(req.sessionId);
  }
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  });
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Please log in to continue.', code: 'errors.auth_required' });
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Please log in to continue.', code: 'errors.auth_required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'You do not have permission to perform this action.',
        code: 'errors.forbidden'
      });
    }
    return next();
  };
}

module.exports = {
  sessionMiddleware,
  rotateSession,
  destroySession,
  requireAuth,
  requireRole
};
