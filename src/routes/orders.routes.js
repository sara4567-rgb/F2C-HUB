// Edahabia & BaridiMob orders API: server-side pricing, no card data storage, role-checked status updates
const crypto = require('node:crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, parsePositiveInt, validateOrder } = require('../middleware/validate');

const router = express.Router();

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many order requests recently. Please wait a few minutes.',
    code: 'errors.rate_limit_order'
  }
});

function generateOrderRef(method) {
  const prefix = method === 'baridimob' ? 'F2C-BRM' : 'F2C-EDH';
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

// Create a new order (server always derives amount_dzd from services.price to prevent tampering)
router.post('/orders', orderLimiter, (req, res) => {
  const { error, code, data } = validateOrder(req.body);
  if (error) {
    return res.status(400).json({ error, code });
  }

  const service = db
    .prepare(
      `SELECT s.id, s.freelancer_id, s.title, s.price, u.is_blocked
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
      error: 'You cannot place an order on your own service.',
      code: 'errors.cannot_order_own_service'
    });
  }

  const orderRef = generateOrderRef(data.paymentMethod);

  const result = db
    .prepare(
      `INSERT INTO orders (
         order_ref, service_id, freelancer_id, buyer_user_id,
         buyer_name, buyer_email, amount_dzd, payment_method,
         payment_status, receipt_ref, project_notes
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_confirmation', ?, ?)`
    )
    .run(
      orderRef,
      service.id,
      service.freelancer_id,
      req.user ? req.user.id : null,
      data.buyerName,
      data.buyerEmail,
      service.price,
      data.paymentMethod,
      data.receiptRef,
      data.projectNotes
    );

  return res.status(201).json({
    message: 'Order created successfully! Save your reference code to complete Edahabia verification.',
    code: 'messages.order_created',
    order: {
      id: Number(result.lastInsertRowid),
      order_ref: orderRef,
      service_title: service.title,
      amount_dzd: service.price,
      payment_method: data.paymentMethod,
      payment_status: 'pending_confirmation'
    }
  });
});

// Client views their own orders
router.get('/orders/mine', requireAuth, requireRole('client'), (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.id, o.order_ref, o.service_id, o.amount_dzd, o.payment_method,
              o.payment_status, o.receipt_ref, o.project_notes, o.created_at,
              s.title AS service_title, u.name AS freelancer_name
       FROM orders o
       JOIN services s ON s.id = o.service_id
       JOIN users u ON u.id = o.freelancer_id
       WHERE o.buyer_user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user.id);

  res.json({ orders });
});

// Freelancer views orders received on their services
router.get('/orders/incoming', requireAuth, requireRole('freelancer'), (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.id, o.order_ref, o.service_id, o.buyer_name, o.buyer_email,
              o.amount_dzd, o.payment_method, o.payment_status, o.receipt_ref,
              o.project_notes, o.created_at, s.title AS service_title
       FROM orders o
       JOIN services s ON s.id = o.service_id
       WHERE o.freelancer_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user.id);

  res.json({ orders });
});

// Freelancer (owner) or admin updates order confirmation status
router.patch('/orders/:id/status', requireAuth, requireRole('freelancer', 'admin'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid order ID.', code: 'errors.order_id_invalid' });
  }

  const status = cleanText(req.body?.status || '', 30);
  if (status !== 'paid' && status !== 'cancelled') {
    return res.status(400).json({ error: 'Invalid order status.', code: 'errors.order_status_invalid' });
  }

  const existing = db.prepare('SELECT id, freelancer_id FROM orders WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Order not found.', code: 'errors.order_not_found' });
  }

  if (req.user.role !== 'admin' && existing.freelancer_id !== req.user.id) {
    return res.status(403).json({
      error: 'You do not have permission to update this order.',
      code: 'errors.order_edit_forbidden'
    });
  }

  db.prepare(
    "UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(status, id);

  return res.json({
    id,
    payment_status: status,
    message: 'Order status updated.',
    code: 'messages.order_updated'
  });
});

module.exports = router;
