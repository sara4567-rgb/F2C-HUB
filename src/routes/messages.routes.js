// Contact form messages API: public/client contact submission + freelancer inbox management
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parsePositiveInt, validateMessage } = require('../middleware/validate');

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many messages sent recently. Please wait a few minutes.',
    code: 'errors.rate_limit_contact'
  }
});

// Submit a contact inquiry for a specific service
router.post('/messages', contactLimiter, (req, res) => {
  const { error, code, data } = validateMessage(req.body);
  if (error) {
    return res.status(400).json({ error, code });
  }

  const service = db
    .prepare(
      `SELECT s.id, s.freelancer_id, u.is_blocked
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       WHERE s.id = ?`
    )
    .get(data.serviceId);

  if (!service || service.is_blocked === 1) {
    return res.status(404).json({
      error: 'Service not found or unavailable.',
      code: 'errors.service_unavailable'
    });
  }

  if (req.user && req.user.id === service.freelancer_id) {
    return res.status(400).json({
      error: 'You cannot send a contact inquiry to your own service.',
      code: 'errors.cannot_message_own_service'
    });
  }

  const result = db
    .prepare(
      `INSERT INTO messages (service_id, freelancer_id, sender_user_id, sender_name, sender_email, body)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      service.id,
      service.freelancer_id,
      req.user ? req.user.id : null,
      data.senderName,
      data.senderEmail,
      data.body
    );

  return res.status(201).json({
    message: 'Your inquiry has been sent to the freelancer.',
    code: 'messages.inquiry_sent',
    id: Number(result.lastInsertRowid)
  });
});

// Freelancer reads their own inbox
router.get('/messages/inbox', requireAuth, requireRole('freelancer'), (req, res) => {
  const messages = db
    .prepare(
      `SELECT m.id, m.service_id, m.sender_name, m.sender_email, m.body, m.is_read, m.created_at,
              s.title AS service_title
       FROM messages m
       JOIN services s ON s.id = m.service_id
       WHERE m.freelancer_id = ?
       ORDER BY m.created_at DESC, m.id DESC`
    )
    .all(req.user.id);

  res.json({ messages });
});

// Client reads inquiries they sent while signed in
router.get('/messages/sent', requireAuth, requireRole('client'), (req, res) => {
  const messages = db
    .prepare(
      `SELECT m.id, m.service_id, m.body, m.created_at,
              s.title AS service_title, u.name AS freelancer_name
       FROM messages m
       JOIN services s ON s.id = m.service_id
       JOIN users u ON u.id = m.freelancer_id
       WHERE m.sender_user_id = ?
       ORDER BY m.created_at DESC, m.id DESC`
    )
    .all(req.user.id);

  res.json({ messages });
});

// Mark a message as read (owner freelancer only)
router.patch('/messages/:id/read', requireAuth, requireRole('freelancer'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid message ID.', code: 'errors.message_id_invalid' });
  }

  const existing = db.prepare('SELECT id, freelancer_id FROM messages WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Message not found.', code: 'errors.message_not_found' });
  }
  if (existing.freelancer_id !== req.user.id) {
    return res.status(403).json({
      error: 'You can only update your own messages.',
      code: 'errors.message_edit_forbidden'
    });
  }

  db.prepare('UPDATE messages SET is_read = 1 WHERE id = ? AND freelancer_id = ?').run(id, req.user.id);
  return res.json({ message: 'Message marked as read.', code: 'messages.message_marked_read' });
});

module.exports = router;
