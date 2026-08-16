const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sql');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth); // every address route requires a logged-in user

/** GET /addresses — list the current user's saved addresses. */
router.get('/', (req, res) => {
  const addresses = db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user.id);
  res.json({ addresses });
});

/** POST /addresses — add a new address for the current user. */
router.post('/', (req, res) => {
  const { line1, line2, city, state, zip, country, isDefault } = req.body;
  if (!line1 || !city || !state || !zip || !country) {
    return res.status(400).json({ error: 'line1, city, state, zip, and country are required' });
  }

  const id = uuidv4();

  const insert = db.transaction(() => {
    if (isDefault) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
    }
    db.prepare(`INSERT INTO addresses (id, user_id, line1, line2, city, state, zip, country, is_default)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, req.user.id, line1, line2 || null, city, state, zip, country, isDefault ? 1 : 0);
  });
  insert();

  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
  res.status(201).json({ address });
});

/** PUT /addresses/:id — replace an existing address (must belong to the user). */
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Address not found' });

  const { line1, line2, city, state, zip, country, isDefault } = req.body;

  const update = db.transaction(() => {
    if (isDefault) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
    }
    db.prepare(`UPDATE addresses SET line1=?, line2=?, city=?, state=?, zip=?, country=?, is_default=?
                WHERE id = ?`)
      .run(line1 ?? existing.line1, line2 ?? existing.line2, city ?? existing.city,
           state ?? existing.state, zip ?? existing.zip, country ?? existing.country,
           isDefault ? 1 : existing.is_default, req.params.id);
  });
  update();

  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(req.params.id);
  res.json({ address });
});

/** DELETE /addresses/:id */
router.delete('/:id', (req, res) => {
  const result = db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Address not found' });
  res.status(204).send();
});

module.exports = router;
