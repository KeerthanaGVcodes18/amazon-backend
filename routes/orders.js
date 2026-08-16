const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sql');
const store = require('../db/filestore');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

/**
 * POST /orders
 * body: { addressId, items: [{ productId, quantity }] }
 *
 * Flow:
 *  1. Validate the address belongs to the user (SQL).
 *  2. For each item, read the product doc from the NoSQL store and
 *     confirm availability (stock >= quantity).
 *  3. Compute total, write order + order_items in a single SQL
 *     transaction for atomicity.
 *  4. Decrement stock on each product doc in the NoSQL store (reserve
 *     inventory at order time; released automatically if payment fails,
 *     in a fuller implementation).
 */
router.post('/', (req, res) => {
  const { addressId, items } = req.body;
  if (!addressId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'addressId and a non-empty items[] array are required' });
  }

  const address = db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(addressId, req.user.id);
  if (!address) return res.status(400).json({ error: 'Address not found for this user' });

  // Validate availability against the NoSQL product catalog.
  const resolvedItems = [];
  for (const { productId, quantity } of items) {
    const product = store.get('products', productId);
    if (!product) return res.status(404).json({ error: `Product ${productId} not found` });
    if (product.stock < quantity) {
      return res.status(409).json({ error: `Insufficient stock for "${product.title}" (have ${product.stock}, requested ${quantity})` });
    }
    resolvedItems.push({ product, quantity });
  }

  const total = resolvedItems.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
  const orderId = uuidv4();

  const placeOrder = db.transaction(() => {
    db.prepare(`INSERT INTO orders (id, user_id, address_id, status, total_amount)
                VALUES (?, ?, ?, 'PENDING_PAYMENT', ?)`)
      .run(orderId, req.user.id, addressId, total);

    const insertItem = db.prepare(`INSERT INTO order_items (id, order_id, product_id, title, quantity, unit_price)
                                    VALUES (?, ?, ?, ?, ?, ?)`);
    for (const { product, quantity } of resolvedItems) {
      insertItem.run(uuidv4(), orderId, product.id, product.title, quantity, product.price);
    }
  });
  placeOrder();

  // Reserve inventory in the NoSQL store (outside the SQL transaction,
  // since it's a different storage engine).
  for (const { product, quantity } of resolvedItems) {
    store.patch('products', product.id, { stock: product.stock - quantity });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  res.status(201).json({ order, items: orderItems });
});

/** GET /orders — list the current user's orders. */
router.get('/', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ orders });
});

/** GET /orders/:id — one order, with its line items and any payment. */
router.get('/:id', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const payment = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1').get(order.id);

  res.json({ order, items, payment: payment || null });
});

module.exports = router;
