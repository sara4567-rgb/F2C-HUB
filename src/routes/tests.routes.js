// Freelancer Skill Tests API: taking category quizzes awards XP, levels up freelancers (1-5), and boosts visibility
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ALLOWED_CATEGORIES } = require('../constants/taxonomy');
const { getPublicTest, gradeTest } = require('../constants/tests');
const { cleanText } = require('../middleware/validate');

const router = express.Router();

const testSubmitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many test submissions. Please wait a few minutes.',
    code: 'errors.rate_limit_global'
  }
});

// List all available category tests with the freelancer's best score & pass badge
router.get('/tests', requireAuth, requireRole('freelancer'), (req, res) => {
  const attempts = db
    .prepare(
      `SELECT category, MAX(score_percent) AS best_score, MAX(passed) AS passed, COUNT(*) AS attempt_count
       FROM test_attempts
       WHERE user_id = ?
       GROUP BY category`
    )
    .all(req.user.id);

  const map = new Map(attempts.map((a) => [a.category, a]));
  const userRow = db
    .prepare('SELECT freelancer_level, xp_points, tests_passed FROM users WHERE id = ?')
    .get(req.user.id);

  const tests = ALLOWED_CATEGORIES.map((category) => {
    const info = map.get(category);
    return {
      category,
      bestScore: info ? info.best_score : 0,
      passed: info ? info.passed === 1 : false,
      attempts: info ? info.attempt_count : 0
    };
  });

  res.json({
    tests,
    profile: {
      level: userRow?.freelancer_level || 1,
      xp: userRow?.xp_points || 0,
      testsPassed: userRow?.tests_passed || 0
    }
  });
});

// Fetch test questions in requested language (never exposes answer key)
router.get('/tests/:category', requireAuth, requireRole('freelancer'), (req, res) => {
  const category = cleanText(req.params.category || '', 40);
  const lang = cleanText(req.query.lang || 'ar', 5).toLowerCase();
  const publicTest = getPublicTest(category, lang);

  if (!publicTest) {
    return res.status(404).json({ error: 'Test not found for this category.', code: 'errors.category_invalid' });
  }

  return res.json({ test: publicTest });
});

// Submit answers -> grade server-side -> award XP & recalculate level (boosts ranking in /api/services)
router.post('/tests/:category/submit', requireAuth, requireRole('freelancer'), testSubmitLimiter, (req, res) => {
  const category = cleanText(req.params.category || '', 40);
  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  const result = gradeTest(category, answers);

  if (!result) {
    return res.status(404).json({ error: 'Test not found for this category.', code: 'errors.category_invalid' });
  }

  const alreadyPassed = db
    .prepare('SELECT COUNT(*) AS count FROM test_attempts WHERE user_id = ? AND category = ? AND passed = 1')
    .get(req.user.id, category).count > 0;

  let xpAwarded = 0;
  if (result.passed && !alreadyPassed) {
    xpAwarded = result.scorePercent >= 90 ? 120 : 100;
  }

  db.prepare(
    'INSERT INTO test_attempts (user_id, category, score_percent, passed, xp_awarded) VALUES (?, ?, ?, ?, ?)'
  ).run(req.user.id, category, result.scorePercent, result.passed ? 1 : 0, xpAwarded);

  const passedDistinct = db
    .prepare('SELECT COUNT(DISTINCT category) AS count FROM test_attempts WHERE user_id = ? AND passed = 1')
    .get(req.user.id).count;

  const totalXp = db
    .prepare('SELECT COALESCE(SUM(xp_awarded), 0) AS xp FROM test_attempts WHERE user_id = ?')
    .get(req.user.id).xp;

  const newLevel = Math.min(5, 1 + Math.floor(totalXp / 100));

  db.prepare(
    'UPDATE users SET xp_points = ?, freelancer_level = ?, tests_passed = ? WHERE id = ?'
  ).run(totalXp, newLevel, passedDistinct, req.user.id);

  res.json({
    result: {
      ...result,
      alreadyPassed,
      xpAwarded
    },
    profile: {
      level: newLevel,
      xp: totalXp,
      testsPassed: passedDistinct
    }
  });
});

module.exports = router;
