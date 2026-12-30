// Edahabia & BaridiMob Escrow Orders API:
// Client funds stay protected in platform escrow until BOTH freelancer confirms delivery AND client confirms receipt.
// On dual confirmation, an atomic DB transaction releases 97% to freelancer wallet and 3% platform fee to platform owner (admin).
const crypto = require('node:crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, parsePositiveInt, validateOrder } = require('../middleware/validate');

const router = express.Router();
const PLATFORM_FEE_RATE = 0.03; // Transparent 3% commission to platform owner

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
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

function getPlatformOwnerId() {
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
  return admin ? admin.id : null;
}

function computeSplit(amountDzd) {
  const gross = Number(amountDzd);
  const platformFee = Math.round(gross * PLATFORM_FEE_RATE);
  const netFreelancer = gross - platformFee;
  return { gross, platformFee, netFreelancer };
}

// Atomically release escrowed funds ONLY when BOTH freelancer delivered AND client received
function tryReleaseEscrowAtomic(orderId) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const order = db
      .prepare(
        `SELECT id, order_ref, freelancer_id, buyer_user_id, amount_dzd, platform_fee_dzd, net_freelancer_dzd,
                escrow_status, freelancer_delivered, client_received
         FROM orders
         WHERE id = ?`
      )
      .get(orderId);

    if (!order || order.escrow_status !== 'escrowed') {
      db.exec('COMMIT;');
      return { released: false, order };
    }

    if (order.freelancer_delivered !== 1 || order.client_received !== 1) {
      db.exec('COMMIT;');
      return { released: false, order };
    }

    const updateRes = db
      .prepare(
        `UPDATE orders
         SET escrow_status = 'released',
             payment_status = 'paid',
             released_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ? AND escrow_status = 'escrowed'`
      )
      .run(order.id);

    if (updateRes.changes !== 1) {
      db.exec('COMMIT;');
      return { released: false, order };
    }

    const platformOwnerId = getPlatformOwnerId();

    // Credit 97% net payout to the freelancer who completed the order
    db.prepare('UPDATE users SET wallet_balance_dzd = wallet_balance_dzd + ? WHERE id = ?').run(
      order.net_freelancer_dzd,
      order.freelancer_id
    );
    db.prepare(
      `INSERT INTO wallet_transactions (user_id, order_id, tx_type, amount_dzd, description)
       VALUES (?, ?, 'freelancer_payout', ?, ?)`
    ).run(
      order.freelancer_id,
      order.id,
      order.net_freelancer_dzd,
      `Escrow release for ${order.order_ref} (97% after 3% platform fee)`
    );

    // Credit transparent 3% platform commission to the platform owner account
    if (platformOwnerId) {
      db.prepare('UPDATE users SET wallet_balance_dzd = wallet_balance_dzd + ? WHERE id = ?').run(
        order.platform_fee_dzd,
        platformOwnerId
      );
    }
    db.prepare(
      `INSERT INTO wallet_transactions (user_id, order_id, tx_type, amount_dzd, description)
       VALUES (?, ?, 'platform_fee', ?, ?)`
    ).run(
      platformOwnerId,
      order.id,
      order.platform_fee_dzd,
      `3% platform fee from ${order.order_ref}`
    );

    db.exec('COMMIT;');
    return {
      released: true,
      order: {
        ...order,
        escrow_status: 'released',
        payment_status: 'paid'
      }
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

// Create a new escrowed order (server computes amount_dzd, 3% fee, and 97% net payout)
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

  const { gross, platformFee, netFreelancer } = computeSplit(service.price);
  const orderRef = generateOrderRef(data.paymentMethod);

  db.exec('BEGIN IMMEDIATE;');
  let newOrderId;
  try {
    const result = db
      .prepare(
        `INSERT INTO orders (
           order_ref, service_id, freelancer_id, buyer_user_id,
           buyer_name, buyer_email, amount_dzd, platform_fee_dzd, net_freelancer_dzd,
           payment_method, payment_status, escrow_status, receipt_ref, project_notes
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_confirmation', 'escrowed', ?, ?)`
      )
      .run(
        orderRef,
        service.id,
        service.freelancer_id,
        req.user ? req.user.id : null,
        data.buyerName,
        data.buyerEmail,
        gross,
        platformFee,
        netFreelancer,
        data.paymentMethod,
        data.receiptRef,
        data.projectNotes
      );
    newOrderId = Number(result.lastInsertRowid);

    db.prepare(
      `INSERT INTO wallet_transactions (user_id, order_id, tx_type, amount_dzd, description)
       VALUES (?, ?, 'escrow_hold', ?, ?)`
    ).run(
      req.user ? req.user.id : null,
      newOrderId,
      gross,
      `Funds protected in F2C HUB escrow for ${orderRef}`
    );

    // Automatically open a direct chat thread for logged-in buyers so they can discuss requirements immediately
    if (req.user && req.user.role === 'client') {
      const existingConv = db
        .prepare(
          'SELECT id FROM conversations WHERE client_id = ? AND freelancer_id = ? AND service_id = ? LIMIT 1'
        )
        .get(req.user.id, service.freelancer_id, service.id);
      if (!existingConv) {
        const convRes = db
          .prepare(
            'INSERT INTO conversations (service_id, order_id, client_id, freelancer_id) VALUES (?, ?, ?, ?)'
          )
          .run(service.id, newOrderId, req.user.id, service.freelancer_id);
        const convId = Number(convRes.lastInsertRowid);
        const intro = data.projectNotes
          ? `[${orderRef}] ${data.projectNotes}`
          : `[${orderRef}] New order placed for: ${service.title} (${gross} DZD protected in escrow).`;
        db.prepare('INSERT INTO chat_messages (conversation_id, sender_id, body) VALUES (?, ?, ?)').run(
          convId,
          req.user.id,
          intro
        );
      }
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return res.status(201).json({
    message: 'Payment protected inside F2C HUB escrow! Funds release after both parties confirm delivery and receipt (3% platform fee).',
    code: 'messages.order_created',
    order: {
      id: newOrderId,
      order_ref: orderRef,
      service_title: service.title,
      amount_dzd: gross,
      platform_fee_dzd: platformFee,
      net_freelancer_dzd: netFreelancer,
      payment_method: data.paymentMethod,
      payment_status: 'pending_confirmation',
      escrow_status: 'escrowed'
    }
  });
});

// Client views their own orders with escrow status
router.get('/orders/mine', requireAuth, requireRole('client'), (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.id, o.order_ref, o.service_id, o.freelancer_id, o.amount_dzd, o.platform_fee_dzd, o.net_freelancer_dzd,
              o.payment_method, o.payment_status, o.escrow_status,
              o.freelancer_delivered, o.client_received, o.released_at,
              o.receipt_ref, o.project_notes, o.created_at,
              s.title AS service_title, s.title_ar AS service_title_ar, s.title_fr AS service_title_fr,
              u.name AS freelancer_name
       FROM orders o
       JOIN services s ON s.id = o.service_id
       JOIN users u ON u.id = o.freelancer_id
       WHERE o.buyer_user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user.id);

  res.json({ orders });
});

// Freelancer views orders received with transparent 3% fee / 97% net breakdown
router.get('/orders/incoming', requireAuth, requireRole('freelancer'), (req, res) => {
  const orders = db
    .prepare(
      `SELECT o.id, o.order_ref, o.service_id, o.buyer_user_id, o.buyer_name, o.buyer_email,
              o.amount_dzd, o.platform_fee_dzd, o.net_freelancer_dzd,
              o.payment_method, o.payment_status, o.escrow_status,
              o.freelancer_delivered, o.client_received, o.released_at,
              o.receipt_ref, o.project_notes, o.created_at,
              s.title AS service_title, s.title_ar AS service_title_ar, s.title_fr AS service_title_fr
       FROM orders o
       JOIN services s ON s.id = o.service_id
       WHERE o.freelancer_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user.id);

  res.json({ orders });
});

// Freelancer confirms order delivery ("تم تسليم الطلبية")
router.post('/orders/:id/confirm-delivery', requireAuth, requireRole('freelancer'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid order ID.', code: 'errors.order_id_invalid' });

  const order = db.prepare('SELECT id, freelancer_id, escrow_status FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.', code: 'errors.order_not_found' });
  if (order.freelancer_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.', code: 'errors.order_edit_forbidden' });
  }
  if (order.escrow_status !== 'escrowed') {
    return res.status(400).json({ error: 'Order is no longer in escrow.', code: 'errors.order_status_invalid' });
  }

  db.prepare(
    "UPDATE orders SET freelancer_delivered = 1, freelancer_delivered_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).run(id);

  const outcome = tryReleaseEscrowAtomic(id);
  return res.json({
    released: outcome.released,
    order: outcome.order,
    message: outcome.released
      ? 'Both parties confirmed! 97% released to your wallet and 3% platform fee transferred.'
      : 'Delivery confirmed. Waiting for the client to confirm receipt to release funds.',
    code: outcome.released ? 'messages.escrow_released' : 'messages.delivery_confirmed'
  });
});

// Client confirms order receipt ("تم استلام الطلبية") -> releases funds if freelancer also confirmed
router.post('/orders/:id/confirm-receipt', requireAuth, requireRole('client'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid order ID.', code: 'errors.order_id_invalid' });

  const order = db.prepare('SELECT id, buyer_user_id, escrow_status FROM orders WHERE id = ?').get(id);
  if (!order) return res.status(404).json({ error: 'Order not found.', code: 'errors.order_not_found' });
  if (order.buyer_user_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.', code: 'errors.order_edit_forbidden' });
  }
  if (order.escrow_status !== 'escrowed') {
    return res.status(400).json({ error: 'Order is no longer in escrow.', code: 'errors.order_status_invalid' });
  }

  db.prepare(
    "UPDATE orders SET client_received = 1, client_received_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).run(id);

  const outcome = tryReleaseEscrowAtomic(id);
  return res.json({
    released: outcome.released,
    order: outcome.order,
    message: outcome.released
      ? 'Both parties confirmed! 97% released to the freelancer and 3% platform fee collected.'
      : 'Receipt confirmed. Waiting for the freelancer to confirm delivery to complete payout.',
    code: outcome.released ? 'messages.escrow_released' : 'messages.receipt_confirmed'
  });
});

// Admin/owner status action (cancel/refund before release)
router.patch('/orders/:id/status', requireAuth, requireRole('freelancer', 'admin'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid order ID.', code: 'errors.order_id_invalid' });

  const status = cleanText(req.body?.status || '', 30);
  if (status !== 'cancelled' && status !== 'paid') {
    return res.status(400).json({ error: 'Invalid order status.', code: 'errors.order_status_invalid' });
  }

  const existing = db.prepare('SELECT id, freelancer_id, buyer_user_id, amount_dzd, order_ref, escrow_status FROM orders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Order not found.', code: 'errors.order_not_found' });

  if (req.user.role !== 'admin' && existing.freelancer_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden.', code: 'errors.order_edit_forbidden' });
  }

  if (status === 'paid' && req.user.role === 'admin') {
    db.prepare('UPDATE orders SET freelancer_delivered = 1, client_received = 1 WHERE id = ?').run(id);
    const outcome = tryReleaseEscrowAtomic(id);
    return res.json({
      id,
      released: outcome.released,
      payment_status: 'paid',
      code: 'messages.escrow_released'
    });
  }

  if (status === 'cancelled' && existing.escrow_status === 'escrowed') {
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        "UPDATE orders SET payment_status = 'cancelled', escrow_status = 'cancelled', updated_at = datetime('now') WHERE id = ?"
      ).run(id);
      db.prepare(
        `INSERT INTO wallet_transactions (user_id, order_id, tx_type, amount_dzd, description)
         VALUES (?, ?, 'refund', ?, ?)`
      ).run(existing.buyer_user_id, id, existing.amount_dzd, `Refund issued for cancelled ${existing.order_ref}`);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  return res.json({
    id,
    payment_status: 'cancelled',
    escrow_status: 'cancelled',
    code: 'messages.order_updated'
  });
});

// Transparent wallet summary & ledger for the logged-in user (including platform fees for admin)
router.get('/wallet/summary', requireAuth, (req, res) => {
  const userRow = db
    .prepare('SELECT wallet_balance_dzd, freelancer_level, xp_points, tests_passed FROM users WHERE id = ?')
    .get(req.user.id);

  let escrowedDzd = 0;
  if (req.user.role === 'freelancer') {
    escrowedDzd = db
      .prepare("SELECT COALESCE(SUM(net_freelancer_dzd), 0) AS total FROM orders WHERE freelancer_id = ? AND escrow_status = 'escrowed'")
      .get(req.user.id).total;
  } else if (req.user.role === 'client') {
    escrowedDzd = db
      .prepare("SELECT COALESCE(SUM(amount_dzd), 0) AS total FROM orders WHERE buyer_user_id = ? AND escrow_status = 'escrowed'")
      .get(req.user.id).total;
  } else {
    escrowedDzd = db
      .prepare("SELECT COALESCE(SUM(amount_dzd), 0) AS total FROM orders WHERE escrow_status = 'escrowed'")
      .get().total;
  }

  const totalFeesPaid =
    req.user.role === 'freelancer'
      ? db
          .prepare("SELECT COALESCE(SUM(platform_fee_dzd), 0) AS total FROM orders WHERE freelancer_id = ? AND escrow_status = 'released'")
          .get(req.user.id).total
      : req.user.role === 'admin'
      ? db
          .prepare("SELECT COALESCE(SUM(platform_fee_dzd), 0) AS total FROM orders WHERE escrow_status = 'released'")
          .get().total
      : 0;

  const transactions = db
    .prepare(
      `SELECT id, order_id, tx_type, amount_dzd, description, created_at
       FROM wallet_transactions
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 20`
    )
    .all(req.user.id);

  res.json({
    walletBalanceDzd: userRow?.wallet_balance_dzd || 0,
    escrowedDzd,
    platformFeesDzd: totalFeesPaid,
    level: userRow?.freelancer_level || 1,
    xp: userRow?.xp_points || 0,
    testsPassed: userRow?.tests_passed || 0,
    feeRatePercent: 3,
    transactions
  });
});

module.exports = router;
