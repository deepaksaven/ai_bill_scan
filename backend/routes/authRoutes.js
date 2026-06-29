const express = require('express');
const { register, login, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();
// express.Router() creates a "mini application" that handles
// a group of related routes.
// In app.js we will mount it at '/api/auth', so:
//   router.post('/register') → full path is POST /api/auth/register
//   router.post('/login')    → full path is POST /api/auth/login
//   router.get('/me')        → full path is GET  /api/auth/me

// ── Public routes (no token required) ──
router.post('/register', register);
router.post('/login', login);

// ── Protected route (token required) ──
// "protect" is listed before "getMe".
// Express calls them left-to-right:
//   1. protect runs first  → verifies token, sets req.user
//   2. getMe runs second   → reads req.user, sends response
// If protect fails (bad token) → getMe never runs.
router.get('/me', protect, getMe);

module.exports = router;
