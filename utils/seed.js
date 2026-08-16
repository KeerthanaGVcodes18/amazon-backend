/**
 * Seeds a handful of sample products into the file-based NoSQL store
 * so /products/search and /products/:id/availability have data to
 * work with immediately. Run with: npm run seed
 */
const store = require('../db/filestore');

const products = [
  {
    id: 'p-echo-dot-5',
    title: 'Echo Dot (5th Gen)',
    description: 'Smart speaker with Alexa, improved audio and temperature sensor.',
    category: 'Electronics',
    brand: 'Amazon',
    price: 49.99,
    stock: 120,
    images: ['echo-dot-5-front.jpg'],
    tags: ['smart speaker', 'alexa', 'electronics'],
    attributes: { color: 'Charcoal', connectivity: 'Wi-Fi, Bluetooth' },
  },
  {
    id: 'p-kindle-paperwhite',
    title: 'Kindle Paperwhite',
    description: 'Waterproof e-reader with a glare-free 6.8" display.',
    category: 'Electronics',
    brand: 'Amazon',
    price: 139.99,
    stock: 65,
    images: ['kindle-paperwhite.jpg'],
    tags: ['ereader', 'books', 'electronics'],
    attributes: { storage: '16GB', waterproof: true },
  },
  {
    id: 'p-instant-pot-duo',
    title: 'Instant Pot Duo 7-in-1',
    description: 'Electric pressure cooker, slow cooker, rice cooker and more.',
    category: 'Home & Kitchen',
    brand: 'Instant Pot',
    price: 89.95,
    stock: 0,
    images: ['instant-pot-duo.jpg'],
    tags: ['kitchen', 'pressure cooker', 'appliance'],
    attributes: { capacity: '6 Qt' },
  },
  {
    id: 'p-running-shoes-m',
    title: "Men's Running Shoes",
    description: 'Lightweight breathable running shoes with cushioned sole.',
    category: 'Clothing',
    brand: 'RunFast',
    price: 54.5,
    stock: 32,
    images: ['running-shoes.jpg'],
    tags: ['shoes', 'running', 'sportswear'],
    attributes: { sizeRange: '7-12', color: 'Black/Red' },
  },
];

for (const p of products) {
  store.put('products', p.id, p);
  console.log(`Seeded: ${p.title}`);
}

console.log(`Done. ${products.length} products seeded into the NoSQL file store.`);
