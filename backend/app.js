const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes    = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const saleRoutes    = require('./routes/saleRoutes');

const { protect } = require('./middleware/auth');
// We import "protect" here so we can apply it at the app level
// to entire route groups, instead of adding it to every single route.

const app = express();

// ─────────────────────────────────────────────
// GLOBAL MIDDLEWARE
// These run on every single request, in order.
// ─────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─────────────────────────────────────────────
// PUBLIC ROUTES — no authentication required
// ─────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ message: 'AI-Assisted Billing System backend is running.' });
});

app.use('/api/auth', authRoutes);
// /api/auth/register → anyone can register
// /api/auth/login    → anyone can log in
// /api/auth/me       → protected inside authRoutes itself

// ─────────────────────────────────────────────
// PROTECTED ROUTES — valid JWT required
// ─────────────────────────────────────────────
// By placing "protect" here, EVERY route under /api/products
// and /api/sales will require a valid token.
//
// If the token is missing or invalid:
//   → protect sends HTTP 401
//   → the actual route handler (getProducts, createSale, etc.) never runs
//
// This is much cleaner than adding "protect" to every single route.

app.use('/api/products', protect, productRoutes);
app.use('/api/sales',    protect, saleRoutes);

module.exports = app;
