// Main Express application server with strengthened Helmet/CSP, rate limiting, SQLite sessions, CSRF verification, and static frontend
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { sessionMiddleware } = require('./src/middleware/auth');
const { verifyCsrf } = require('./src/middleware/csrf');
const authRoutes = require('./src/routes/auth.routes');
const servicesRoutes = require('./src/routes/services.routes');
const messagesRoutes = require('./src/routes/messages.routes');
const ordersRoutes = require('./src/routes/orders.routes');
const chatRoutes = require('./src/routes/chat.routes');
const testsRoutes = require('./src/routes/tests.routes');
const assistantRoutes = require('./src/routes/assistant.routes');
const adminRoutes = require('./src/routes/admin.routes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');

// Trust proxy when behind a reverse proxy in production so secure cookies & rate limits work accurately
if (isProd) {
  app.set('trust proxy', 1);
}

// Security headers + strict Content Security Policy (XSS, clickjacking, MIME sniffing defense in depth)
const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: ["'self'", 'data:'],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  frameAncestors: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"]
};
if (isProd) {
  cspDirectives.upgradeInsecureRequests = [];
}

app.use(
  helmet({
    contentSecurityPolicy: { directives: cspDirectives },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    frameguard: { action: 'deny' },
    noSniff: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  })
);

// Restrict sensitive browser capabilities
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  next();
});

// Global API rate limiter against flooding / scraping
const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 250,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please slow down and try again shortly.',
    code: 'errors.rate_limit_global'
  }
});

app.use(express.json({ limit: '100kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

// Reject malformed JSON payloads cleanly without leaking stack traces
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'errors.request_failed' });
  }
  return next(err);
});

// Attach SQLite session and CSRF token on every request
app.use(sessionMiddleware);

// Serve static HTML/CSS/JS/assets from public/ while hiding dotfiles
app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'ignore' }));

// Global rate limit + CSRF verification on API routes
app.use('/api', globalApiLimiter);
app.use('/api', verifyCsrf);

// Mount API route modules
app.use('/api', authRoutes);
app.use('/api', servicesRoutes);
app.use('/api', messagesRoutes);
app.use('/api', ordersRoutes);
app.use('/api', chatRoutes);
app.use('/api', testsRoutes);
app.use('/api', assistantRoutes);
app.use('/api/admin', adminRoutes);

// Health endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', brand: 'F2C HUB', currency: 'DZD', env: process.env.NODE_ENV || 'development' });
});

// JSON 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'errors.api_not_found' });
});

// Fallback for unknown HTML routes
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Central error handler (avoids leaking stack traces to clients)
app.use((err, req, res, _next) => {
  console.error('Server error:', err);
  if (req.path.startsWith('/api')) {
    return res.status(500).json({
      error: 'An unexpected server error occurred.',
      code: 'errors.server_error'
    });
  }
  return res.status(500).send('Internal Server Error');
});

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`F2C HUB running at http://localhost:${PORT}`);
  });
}

module.exports = app;
