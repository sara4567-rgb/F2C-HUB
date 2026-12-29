// Authentication routes: CSRF token endpoint, signup (client/freelancer only), login (rate-limited), logout, and me
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { rotateSession, destroySession, sessionMiddleware } = require('../middleware/auth');
const { validateSignup, validateLogin } = require('../middleware/validate');

const router = express.Router();
const BCRYPT_ROUNDS = 12;
// Pre-computed dummy bcrypt hash for constant-time comparison when email is unknown
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhuO1G9q8l/9q1d0rS4X2xM9pW2vV6Q0uW';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 login attempts per 15-minute window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please try again in 15 minutes.',
    code: 'errors.rate_limit_login'
  }
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many accounts created from this IP. Please try again later.',
    code: 'errors.rate_limit_signup'
  }
});

router.get('/csrf-token', (req, res) => {
  res.json({
    csrfToken: req.csrfToken,
    user: req.user
  });
});

router.get('/auth/me', (req, res) => {
  res.json({
    user: req.user,
    csrfToken: req.csrfToken
  });
});

router.post('/auth/signup', signupLimiter, async (req, res, next) => {
  try {
    const { error, code, data } = validateSignup(req.body);
    if (error) {
      return res.status(400).json({ error, code });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        code: 'errors.email_exists'
      });
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, role, bio) VALUES (?, ?, ?, ?, ?)')
      .run(data.name, data.email, passwordHash, data.role, data.bio);

    const newUserId = Number(result.lastInsertRowid);
    const fresh = rotateSession(req, res, newUserId);

    return res.status(201).json({
      user: {
        id: newUserId,
        name: data.name,
        email: data.email,
        role: data.role,
        bio: data.bio
      },
      csrfToken: fresh.csrfToken
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const { error, code, data } = validateLogin(req.body);
    if (error) {
      return res.status(400).json({ error, code });
    }

    const user = db
      .prepare('SELECT id, name, email, password_hash, role, bio, is_blocked FROM users WHERE email = ?')
      .get(data.email);

    const hashToCheck = user ? user.password_hash : DUMMY_HASH;
    const isMatch = await bcrypt.compare(data.password, hashToCheck);

    if (!user || !isMatch) {
      return res.status(401).json({
        error: 'Invalid email or password.',
        code: 'errors.invalid_credentials'
      });
    }

    if (user.is_blocked === 1) {
      return res.status(403).json({
        error: 'Your account has been blocked by an administrator.',
        code: 'errors.account_blocked'
      });
    }

    const fresh = rotateSession(req, res, user.id);

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        bio: user.bio
      },
      csrfToken: fresh.csrfToken
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/auth/logout', (req, res) => {
  destroySession(req, res);
  req.cookies = {};
  return sessionMiddleware(req, res, () => {
    res.json({
      message: 'Logged out successfully.',
      code: 'messages.logged_out',
      csrfToken: req.csrfToken
    });
  });
});

module.exports = router;
