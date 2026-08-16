const express = require('express');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sql');
const store = require('../db/filestore');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

/**
 * POST /payments
 * body: { orderId, method: 'CARD' | 'UPI' | 'COD', cardNumber? }
 *
 * This is a MOCK payment gateway integration point — in a real system
 * this would call out to Stripe/Braintree/a card network. Here it
 * simulates authorization and records the result in SQL, and rolls
 * back reserved inventory in the NoSQL store if payment fails.
 */
router.post('/', (req, res) => {
  const { orderId, method } = req.body;
  if (!orderId || !method) {
    return res.status(400).json({ error: 'orderId and method are required' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.status !== 'PENDING_PAYMENT') {
    return res.status(409).json({ error: `Order is not payable (status: ${order.status})` });
  }

  // --- Mock authorization logic ---
  // Simulate a 95% approval rate for CARD/UPI, always approve COD.
  const approved = method === 'COD' || crypto.randomInt(100) < 95;
  const paymentId = uuidv4();
  const transactionId = approved ? `txn_${crypto.randomBytes(6).toString('hex')}` : null;
  const status = approved ? 'SUCCESS' : 'FAILED';

  const finalize = db.transaction(() => {
    db.prepare(`INSERT INTO payments (id, order_id, method, status, transaction_id, amount)
                VALUES (?, ?, ?, ?, ?, ?)`)
      .run(paymentId, orderId, method, status, transactionId, order.total_amount);

    db.prepare('UPDATE orders SET status = ? WHERE id = ?')
      .run(approved ? 'CONFIRMED' : 'PAYMENT_FAILED', orderId);
  });
  finalize();

  // If payment failed, release the inventory that was reserved at order time.
  if (!approved) {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
    for (const item of items) {
      const product = store.get('products', item.product_id);
      if (product) {
        store.patch('products', product.id, { stock: product.stock + item.quantity });
      }
    }
  }

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  const statusCode = approved ? 201 : 402;
  res.status(statusCode).json({ payment, orderStatus: approved ? 'CONFIRMED' : 'PAYMENT_FAILED' });
});

/** GET /payments/:orderId — payment history for an order. */
router.get('/:orderId', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.orderId, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const payments = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC').all(order.id);
  res.json({ payments });
});

module.exports = router;
