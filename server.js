// Main Express application server with Helmet, SQLite sessions, CSRF verification, and static frontend
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { sessionMiddleware } = require('./src/middleware/auth');
const { verifyCsrf } = require('./src/middleware/csrf');
const authRoutes = require('./src/routes/auth.routes');
const servicesRoutes = require('./src/routes/services.routes');
const messagesRoutes = require('./src/routes/messages.routes');
const adminRoutes = require('./src/routes/admin.routes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Trust proxy when behind a reverse proxy in production so secure cookies & rate limits work accurately
if (isProd) {
  app.set('trust proxy', 1);
}

// Security headers + strict Content Security Policy (XSS defense in depth)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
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
      }
    }
  })
);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

// Attach SQLite session and CSRF token on every request
app.use(sessionMiddleware);

// Serve static HTML/CSS/JS/assets from public/
app.use(express.static(path.join(__dirname, 'public')));

// Enforce CSRF verification on all state-changing API requests
app.use('/api', verifyCsrf);

// Mount API route modules
app.use('/api', authRoutes);
app.use('/api', servicesRoutes);
app.use('/api', messagesRoutes);
app.use('/api/admin', adminRoutes);

// Health endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: process.env.NODE_ENV || 'development' });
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
    console.log(`Freelance Hub running at http://localhost:${PORT}`);
  });
}

module.exports = app;
