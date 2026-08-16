const express = require('express');
const store = require('../db/filestore');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const COLLECTION = 'products';

/**
 * GET /products/search?q=<text>&category=<cat>&minPrice=&maxPrice=&inStockOnly=true
 * Public. Queries the file-based NoSQL product store.
 */
router.get('/search', (req, res) => {
  const { q, category, minPrice, maxPrice, inStockOnly } = req.query;

  const results = store.query(COLLECTION, (p) => {
    if (q) {
      const haystack = `${p.title} ${p.description} ${(p.tags || []).join(' ')}`.toLowerCase();
      if (!haystack.includes(String(q).toLowerCase())) return false;
    }
    if (category && p.category?.toLowerCase() !== String(category).toLowerCase()) return false;
    if (minPrice && p.price < Number(minPrice)) return false;
    if (maxPrice && p.price > Number(maxPrice)) return false;
    if (inStockOnly === 'true' && p.stock <= 0) return false;
    return true;
  });

  res.json({ count: results.length, results });
});

/**
 * GET /products/:id
 * Public. Fetches one product document from the NoSQL store.
 */
router.get('/:id', (req, res) => {
  const product = store.get(COLLECTION, req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json({ product });
});

/**
 * GET /products/:id/availability
 * Public. Availability check — separated from the main GET so it's
 * cheap to poll from a cart/checkout screen.
 */
router.get('/:id/availability', (req, res) => {
  const product = store.get(COLLECTION, req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  const requested = Number(req.query.quantity || 1);
  res.json({
    productId: product.id,
    inStock: product.stock > 0,
    stock: product.stock,
    canFulfill: product.stock >= requested,
  });
});

/**
 * POST /products
 * Authorized (seller/admin in a real system). Creates a NEW product
 * document with an auto-generated id — maps to the NoSQL store's post().
 */
router.post('/', requireAuth, (req, res) => {
  const { title, description, category, brand, price, stock, images, tags, attributes } = req.body;
  if (!title || price == null || stock == null) {
    return res.status(400).json({ error: 'title, price, and stock are required' });
  }
  const product = store.post(COLLECTION, {
    title, description, category, brand, price, stock,
    images: images || [], tags: tags || [], attributes: attributes || {},
  });
  res.status(201).json({ product });
});

/**
 * PUT /products/:id
 * Authorized. Creates-or-fully-replaces the product document at :id —
 * maps directly to the NoSQL store's put().
 */
router.put('/:id', requireAuth, (req, res) => {
  const { title, description, category, brand, price, stock, images, tags, attributes } = req.body;
  if (!title || price == null || stock == null) {
    return res.status(400).json({ error: 'title, price, and stock are required' });
  }
  const product = store.put(COLLECTION, req.params.id, {
    title, description, category, brand, price, stock,
    images: images || [], tags: tags || [], attributes: attributes || {},
  });
  res.json({ product });
});

/**
 * DELETE /products/:id
 * Authorized. Removes the product document.
 */
router.delete('/:id', requireAuth, (req, res) => {
  const ok = store.remove(COLLECTION, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Product not found' });
  res.status(204).send();
});

module.exports = router;
