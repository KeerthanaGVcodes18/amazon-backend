const express = require('express');
const morgan = require('morgan');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

// Initializes SQLite tables as a side effect of require().
require('./db/sql');

const swaggerDocument = YAML.load(path.join(__dirname, 'openapi.yaml'));

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const addressRoutes = require('./routes/address');
const orderRoutes = require('./routes/orders');
const paymentRoutes = require('./routes/payment');

const app = express();
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Interactive API console — try every GET/POST/PUT/DELETE endpoint from the browser.
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use('/auth', authRoutes);          // Authorization: register, login, me
app.use('/products', productRoutes);   // Search, availability, catalog CRUD (NoSQL)
app.use('/addresses', addressRoutes);  // Address book (SQL)
app.use('/orders', orderRoutes);       // Order placement (SQL + NoSQL)
app.use('/payments', paymentRoutes);   // Payment processing (SQL)

// Central error handler.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Amazon-style backend listening on http://localhost:${PORT}`);
  console.log(`Swagger UI (try PUT/GET/POST live) at http://localhost:${PORT}/api-docs`);
});

module.exports = app;
