/**
 * Prints the current contents of BOTH storage engines side by side, so
 * you can see exactly where each piece of data lives.
 * Run with: npm run db:inspect
 */
const fs = require('fs');
const path = require('path');
const db = require('../db/sql');
const store = require('../db/filestore');

function section(title) {
  console.log('\n' + '='.repeat(60));
  console.log(title);
  console.log('='.repeat(60));
}

section('SQL (SQLite) — file: data/amazon.sqlite3');

console.log('\n-- users --');
console.table(db.prepare('SELECT id, name, email, created_at FROM users').all());

console.log('\n-- addresses --');
console.table(db.prepare('SELECT id, user_id, line1, city, state, zip, is_default FROM addresses').all());

console.log('\n-- orders --');
console.table(db.prepare('SELECT id, user_id, address_id, status, total_amount, created_at FROM orders').all());

console.log('\n-- order_items --');
console.table(db.prepare('SELECT id, order_id, product_id, title, quantity, unit_price FROM order_items').all());

console.log('\n-- payments --');
console.table(db.prepare('SELECT id, order_id, method, status, transaction_id, amount FROM payments').all());

section('NoSQL (file-based document store) — folder: data/nosql/products/');

const productsDir = path.join(__dirname, '..', 'data', 'nosql', 'products');
if (fs.existsSync(productsDir)) {
  const files = fs.readdirSync(productsDir).filter(f => f.endsWith('.json'));
  console.log(`${files.length} product document(s) on disk:\n`);
  for (const f of files) {
    console.log(`--- ${f} ---`);
    console.log(fs.readFileSync(path.join(productsDir, f), 'utf8'));
  }
} else {
  console.log('No products yet — run `npm run seed` first.');
}

console.log('\n(Tip: the search index that /products/search reads is at data/nosql/index/products.json)');
