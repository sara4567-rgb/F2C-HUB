// Admin moderation API: strictly limited to authenticated users with role === 'admin'
const express = require('express');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parsePositiveInt } = require('../middleware/validate');

const router = express.Router();

// Enforce admin role on every route in this file
router.use(requireAuth, requireRole('admin'));

router.get('/overview', (req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const blockedUsers = db.prepare('SELECT COUNT(*) AS count FROM users WHERE is_blocked = 1').get().count;
  const totalServices = db.prepare('SELECT COUNT(*) AS count FROM services').get().count;
  const totalMessages = db.prepare('SELECT COUNT(*) AS count FROM messages').get().count;
  const totalOrders = db.prepare('SELECT COUNT(*) AS count FROM orders').get().count;
  const escrowedTotalDzd = db
    .prepare("SELECT COALESCE(SUM(amount_dzd), 0) AS total FROM orders WHERE escrow_status = 'escrowed'")
    .get().total;
  const platformRevenueDzd = db
    .prepare("SELECT COALESCE(SUM(platform_fee_dzd), 0) AS total FROM orders WHERE escrow_status = 'released'")
    .get().total;

  res.json({
    stats: {
      totalUsers,
      blockedUsers,
      totalServices,
      totalMessages,
      totalOrders,
      escrowedTotalDzd,
      platformRevenueDzd
    }
  });
});

router.get('/users', (req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.is_blocked, u.created_at,
              (SELECT COUNT(*) FROM services s WHERE s.freelancer_id = u.id) AS service_count
       FROM users u
       ORDER BY u.created_at DESC, u.id DESC`
    )
    .all();

  res.json({ users });
});

router.patch('/users/:id/block', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid user ID.', code: 'errors.user_id_invalid' });
  }

  if (id === req.user.id) {
    return res.status(400).json({
      error: 'You cannot block your own admin account.',
      code: 'errors.cannot_block_self'
    });
  }

  const target = db.prepare('SELECT id, role, is_blocked FROM users WHERE id = ?').get(id);
  if (!target) {
    return res.status(404).json({ error: 'User not found.', code: 'errors.user_not_found' });
  }
  if (target.role === 'admin') {
    return res.status(403).json({
      error: 'Admin accounts cannot be blocked.',
      code: 'errors.cannot_block_admin'
    });
  }

  const nextBlocked = typeof req.body?.is_blocked === 'boolean'
    ? (req.body.is_blocked ? 1 : 0)
    : (target.is_blocked === 1 ? 0 : 1);

  db.prepare('UPDATE users SET is_blocked = ? WHERE id = ?').run(nextBlocked, id);

  // Immediately terminate active sessions if user was blocked
  if (nextBlocked === 1) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }

  return res.json({
    id,
    is_blocked: nextBlocked,
    message: nextBlocked === 1 ? 'User has been blocked.' : 'User has been unblocked.',
    code: nextBlocked === 1 ? 'messages.user_blocked' : 'messages.user_unblocked'
  });
});

router.delete('/users/:id', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid user ID.', code: 'errors.user_id_invalid' });
  }

  if (id === req.user.id) {
    return res.status(400).json({
      error: 'You cannot delete your own admin account.',
      code: 'errors.cannot_delete_self'
    });
  }

  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(id);
  if (!target) {
    return res.status(404).json({ error: 'User not found.', code: 'errors.user_not_found' });
  }
  if (target.role === 'admin') {
    return res.status(403).json({
      error: 'Admin accounts cannot be deleted.',
      code: 'errors.cannot_delete_admin'
    });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  return res.json({ message: 'User and all associated data deleted.', code: 'messages.user_deleted' });
});

router.get('/services', (req, res) => {
  const services = db
    .prepare(
      `SELECT s.id, s.title, s.category, s.price, s.delivery_days, s.created_at,
              u.id AS freelancer_id, u.name AS freelancer_name, u.email AS freelancer_email, u.is_blocked AS freelancer_blocked
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       ORDER BY s.created_at DESC, s.id DESC`
    )
    .all();

  res.json({ services });
});

router.delete('/services/:id', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid service ID.', code: 'errors.service_id_invalid' });
  }

  const existing = db.prepare('SELECT id FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.', code: 'errors.service_not_found' });
  }

  db.prepare('DELETE FROM services WHERE id = ?').run(id);
  return res.json({ message: 'Service deleted by admin.', code: 'messages.admin_service_deleted' });
});

router.get('/orders', (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.id, o.order_ref, o.buyer_name, o.buyer_email, o.amount_dzd,
              o.platform_fee_dzd, o.net_freelancer_dzd, o.escrow_status,
              o.freelancer_delivered, o.client_received,
              o.payment_method, o.payment_status, o.receipt_ref, o.created_at,
              s.title AS service_title, u.name AS freelancer_name
       FROM orders o
       JOIN services s ON s.id = o.service_id
       JOIN users u ON u.id = o.freelancer_id
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all();

  res.json({ orders });
});

module.exports = router;
