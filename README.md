# Amazon-style Backend (Node.js + Express)

A simplified Amazon-like backend demonstrating a **polyglot persistence**
architecture:

| Data                                   | Store                                             | Why |
|-----------------------------------------|----------------------------------------------------|-----|
| Users, addresses, orders, order items, payments | **SQL** (SQLite via `better-sqlite3`) | Strongly relational, needs foreign keys + transactions (e.g. order + line items must commit together) |
| Product catalog / metadata              | **File-system-based NoSQL document store** (`db/filestore.js`) | Schema-less, attribute set varies per product (a shoe has "size", a speaker has "connectivity") |

## Architecture

```
amazon-backend/
├── server.js              # Express app, route wiring
├── db/
│   ├── sql.js              # SQLite schema (users, addresses, orders, order_items, payments)
│   └── filestore.js        # File-system NoSQL engine: put / get / post / patch / query
├── middleware/
│   └── auth.js             # JWT issuing + Authorization header verification
├── routes/
│   ├── auth.js              # POST /auth/register, /auth/login, GET /auth/me
│   ├── products.js          # search, availability, catalog CRUD (NoSQL)
│   ├── address.js           # address book CRUD (SQL)
│   ├── orders.js             # order placement (SQL + NoSQL)
│   └── payment.js            # mock payment processing (SQL)
├── data/
│   ├── amazon.sqlite3        # SQL database file (created on first run)
│   └── nosql/
│       ├── products/          # one JSON file per product, e.g. p-echo-dot-5.json
│       └── index/products.json# flat index rebuilt on every write, used for fast search
└── utils/seed.js             # populates sample products into the NoSQL store
```

### The NoSQL layer, explained

`db/filestore.js` is a small document-store engine built directly on
Node's `fs` module — no database server involved:

- **`post(collection, data)`** — create a new document, id auto-generated (like `POST /products`)
- **`put(collection, id, data)`** — create-or-fully-replace a document at a known id (like `PUT /products/:id`)
- **`get(collection, id)`** — read one document
- **`patch(collection, id, partial)`** — shallow-merge update (used to adjust stock)
- **`query(collection, predicate)`** — filter across a collection (powers `/products/search`)

Writes are atomic (write to a temp file, then `rename()`), so a reader
never sees a half-written JSON file. An index file per collection is
rebuilt on every write so `search`/`getAll` don't need to scan every
document on disk.

## Setup

```bash
npm install
npm run seed     # populate sample products into the NoSQL store
npm start         # starts the server on http://localhost:3000
```

Requires Node.js 18+ (uses `crypto.randomUUID`).

## API Reference

### Authorization
| Method | Path            | Auth | Description |
|--------|-----------------|------|--------------|
| POST   | `/auth/register` | none | `{ name, email, password }` → creates a SQL user row, returns JWT |
| POST   | `/auth/login`    | none | `{ email, password }` → returns JWT |
| GET    | `/auth/me`        | Bearer | Returns the current user's profile |

All protected routes require `Authorization: Bearer <token>`.

### Products (search & availability)
| Method | Path                          | Auth | Description |
|--------|-------------------------------|------|--------------|
| GET    | `/products/search?q=&category=&minPrice=&maxPrice=&inStockOnly=` | none | Search the catalog |
| GET    | `/products/:id`                | none | Fetch one product |
| GET    | `/products/:id/availability?quantity=` | none | Stock check for a requested quantity |
| POST   | `/products`                     | Bearer | Create a new product (NoSQL `post`) |
| PUT    | `/products/:id`                  | Bearer | Create-or-replace a product (NoSQL `put`) |
| DELETE | `/products/:id`                   | Bearer | Remove a product |

### Addresses
| Method | Path             | Auth | Description |
|--------|------------------|------|--------------|
| GET    | `/addresses`      | Bearer | List the user's saved addresses |
| POST   | `/addresses`       | Bearer | Add an address |
| PUT    | `/addresses/:id`    | Bearer | Update an address |
| DELETE | `/addresses/:id`     | Bearer | Remove an address |

### Orders
| Method | Path         | Auth | Description |
|--------|--------------|------|--------------|
| POST   | `/orders`     | Bearer | `{ addressId, items: [{ productId, quantity }] }` — validates availability, reserves stock, creates order |
| GET    | `/orders`      | Bearer | List the user's orders |
| GET    | `/orders/:id`   | Bearer | Order detail with items + latest payment |

### Payments
| Method | Path                | Auth | Description |
|--------|---------------------|------|--------------|
| POST   | `/payments`          | Bearer | `{ orderId, method }` — mock authorization; on failure, releases reserved stock |
| GET    | `/payments/:orderId`  | Bearer | Payment history for an order |

## Example flow

```bash
# 1. Register
curl -X POST localhost:3000/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Asha","email":"asha@example.com","password":"secret123"}'
# -> { token, user }

TOKEN="<paste token>"

# 2. Search products
curl 'localhost:3000/products/search?q=echo'

# 3. Add an address
curl -X POST localhost:3000/addresses -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"line1":"221B Baker St","city":"Athani","state":"Karnataka","zip":"591304","country":"IN","isDefault":true}'

# 4. Place an order
curl -X POST localhost:3000/orders -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"addressId":"<address id>","items":[{"productId":"p-echo-dot-5","quantity":1}]}'

# 5. Pay
curl -X POST localhost:3000/payments -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"orderId":"<order id>","method":"CARD"}'
```

## Notes on scope

This is a working reference implementation, not a production system.
Things a real Amazon-scale backend would add on top of this:
- A real NoSQL cluster (DynamoDB/MongoDB) instead of flat JSON files, for horizontal scale and concurrent-write safety
- A real payment gateway integration with webhooks/idempotency keys
- Rate limiting, input validation middleware, structured logging, and observability
- Separate services (not a single monolith) behind an API gateway
- Role-based authorization (customer vs seller vs admin)
