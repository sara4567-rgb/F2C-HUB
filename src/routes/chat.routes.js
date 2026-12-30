// Direct bidirectional Client <-> Freelancer Chat API stored in SQLite
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { requireAuth } = require('../middleware/auth');
const { cleanText, parsePositiveInt } = require('../middleware/validate');

const router = express.Router();

const chatLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many chat messages sent. Please slow down briefly.',
    code: 'errors.rate_limit_contact'
  }
});

// List all conversations belonging to the logged-in client or freelancer
router.get('/chat/conversations', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.service_id, c.order_id, c.client_id, c.freelancer_id, c.updated_at,
              cl.name AS client_name, fr.name AS freelancer_name,
              s.title AS service_title, s.title_ar AS service_title_ar, s.title_fr AS service_title_fr,
              (SELECT body FROM chat_messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
              (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.is_read = 0) AS unread_count
       FROM conversations c
       JOIN users cl ON cl.id = c.client_id
       JOIN users fr ON fr.id = c.freelancer_id
       LEFT JOIN services s ON s.id = c.service_id
       WHERE c.client_id = ? OR c.freelancer_id = ?
       ORDER BY c.updated_at DESC, c.id DESC`
    )
    .all(req.user.id, req.user.id, req.user.id);

  res.json({ conversations: rows });
});

// Start or reuse a conversation between a client and a freelancer for a service
router.post('/chat/conversations', requireAuth, chatLimiter, (req, res) => {
  const serviceId = parsePositiveInt(req.body?.service_id);
  if (!serviceId) {
    return res.status(400).json({ error: 'Invalid service ID.', code: 'errors.service_id_invalid' });
  }

  const service = db
    .prepare('SELECT id, freelancer_id FROM services WHERE id = ?')
    .get(serviceId);
  if (!service) {
    return res.status(404).json({ error: 'Service not found.', code: 'errors.service_not_found' });
  }

  if (req.user.id === service.freelancer_id) {
    return res.status(400).json({
      error: 'You cannot start a chat with yourself.',
      code: 'errors.cannot_message_own_service'
    });
  }

  let conv = db
    .prepare(
      'SELECT id FROM conversations WHERE client_id = ? AND freelancer_id = ? AND service_id = ? LIMIT 1'
    )
    .get(req.user.id, service.freelancer_id, service.id);

  if (!conv) {
    const result = db
      .prepare('INSERT INTO conversations (service_id, client_id, freelancer_id) VALUES (?, ?, ?)')
      .run(service.id, req.user.id, service.freelancer_id);
    conv = { id: Number(result.lastInsertRowid) };
  }

  const initialMsg = cleanText(req.body?.body || '', 1500);
  if (initialMsg) {
    db.prepare('INSERT INTO chat_messages (conversation_id, sender_id, body) VALUES (?, ?, ?)').run(
      conv.id,
      req.user.id,
      initialMsg
    );
    db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(conv.id);
  }

  return res.status(201).json({ conversationId: conv.id });
});

// Fetch all messages inside a conversation (strictly restricted to participants or admin)
router.get('/chat/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = parsePositiveInt(req.params.id);
  if (!convId) {
    return res.status(400).json({ error: 'Invalid conversation ID.', code: 'errors.request_failed' });
  }

  const conv = db.prepare('SELECT id, client_id, freelancer_id FROM conversations WHERE id = ?').get(convId);
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.', code: 'errors.message_not_found' });
  }

  if (req.user.role !== 'admin' && req.user.id !== conv.client_id && req.user.id !== conv.freelancer_id) {
    return res.status(403).json({ error: 'Forbidden.', code: 'errors.forbidden' });
  }

  db.prepare(
    'UPDATE chat_messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ? AND is_read = 0'
  ).run(convId, req.user.id);

  const messages = db
    .prepare(
      `SELECT m.id, m.sender_id, m.body, m.is_read, m.created_at, u.name AS sender_name, u.role AS sender_role
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ?
       ORDER BY m.id ASC`
    )
    .all(convId);

  res.json({ messages });
});

// Post a reply into an existing conversation
router.post('/chat/conversations/:id/messages', requireAuth, chatLimiter, (req, res) => {
  const convId = parsePositiveInt(req.params.id);
  if (!convId) {
    return res.status(400).json({ error: 'Invalid conversation ID.', code: 'errors.request_failed' });
  }

  const body = cleanText(req.body?.body || '', 1500);
  if (!body) {
    return res.status(400).json({ error: 'Message cannot be empty.', code: 'errors.message_min' });
  }

  const conv = db.prepare('SELECT id, client_id, freelancer_id FROM conversations WHERE id = ?').get(convId);
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.', code: 'errors.message_not_found' });
  }

  if (req.user.id !== conv.client_id && req.user.id !== conv.freelancer_id) {
    return res.status(403).json({ error: 'Forbidden.', code: 'errors.forbidden' });
  }

  const result = db
    .prepare('INSERT INTO chat_messages (conversation_id, sender_id, body) VALUES (?, ?, ?)')
    .run(convId, req.user.id, body);
  db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

  const created = db
    .prepare(
      `SELECT m.id, m.sender_id, m.body, m.is_read, m.created_at, u.name AS sender_name, u.role AS sender_role
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ message: created });
});

module.exports = router;
