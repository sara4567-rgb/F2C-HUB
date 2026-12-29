// Synchronizer-token CSRF protection verified on all state-changing API requests
const crypto = require('node:crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const submitted = req.get('X-CSRF-Token') || req.body?._csrf || '';
  const expected = req.csrfToken || '';

  if (!submitted || !expected) {
    return res.status(403).json({
      error: 'Security check failed (missing CSRF token). Please refresh.',
      code: 'errors.csrf_missing'
    });
  }

  const a = Buffer.from(String(submitted), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({
      error: 'Security check failed (invalid CSRF token). Please refresh.',
      code: 'errors.csrf_invalid'
    });
  }

  return next();
}

module.exports = { verifyCsrf };
