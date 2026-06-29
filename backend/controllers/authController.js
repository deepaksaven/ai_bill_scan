const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ─────────────────────────────────────────────
// HELPER — generateToken
// ─────────────────────────────────────────────
// This function is private to this file (not exported).
// We call it from both register and login.

const generateToken = (userId, role) => {
  return jwt.sign(
    // ── Argument 1: PAYLOAD ──
    // The data we want to embed inside the token.
    // Keep it small — this is sent on EVERY request.
    // Never put passwords or sensitive data here.
    { userId, role },
    // Short for { userId: userId, role: role } (ES6 shorthand)

    // ── Argument 2: SECRET ──
    // The secret key used to sign the token.
    // Only OUR server knows this — stored in .env, never in code.
    process.env.JWT_SECRET,

    // ── Argument 3: OPTIONS ──
    { expiresIn: '7d' }
    // Token expires in 7 days.
    // After expiry, jwt.verify() throws TokenExpiredError.
    // User must log in again to get a fresh token.
    // Other valid values: '1h', '30m', '24h', '30d'
  );
};

// ─────────────────────────────────────────────
// POST /api/auth/register
// Create a new user account
// ─────────────────────────────────────────────
const register = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    // Destructure the request body into individual variables
    // req.body = { "name": "Admin", "email": "admin@shop.com",
    //              "password": "secret123", "role": "admin" }

    // ── Validate required fields ──
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    // ── Check if email is already taken ──
    const existingUser = await User.findOne({ email });
    // User.findOne({ email }) = "SELECT * FROM users WHERE email = ?"
    // Returns the user document if found, or null if not.

    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
      // HTTP 409 = Conflict — the resource already exists
    }

    // ── Create the user ──
    // We pass plain text password here.
    // The pre-save hook in User.js automatically hashes it
    // before it reaches MongoDB. We don't hash manually here.
    const user = await User.create({ name, email, password, role });

    // ── Generate token ──
    const token = generateToken(user._id, user.role);
    // user._id is MongoDB's auto-generated unique ID for this document
    // We store userId (not the whole user) in the token to keep it small

    // ── Send response ──
    res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      // We return user data so the frontend can show
      // "Welcome, Admin!" without making another API call.
      // Notice: password is NOT included — never send it back.
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// POST /api/auth/login
// Verify credentials and return a token
// ─────────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // ── Validate input ──
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    // ── Find the user by email ──
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
      // IMPORTANT: We give the SAME error message whether the email
      // doesn't exist OR the password is wrong.
      // Why? If we said "email not found", an attacker could enumerate
      // valid emails by trying many addresses. Vague message = safer.
    }

    // ── Check the password ──
    const isMatch = await user.comparePassword(password);
    // This calls the instance method we defined in User.js
    // It hashes "password" and compares to user.password (the hash)

    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
      // Same generic message — doesn't reveal which field was wrong
    }

    // ── Generate token ──
    const token = generateToken(user._id, user.role);

    // ── Send response ──
    res.status(200).json({
      message: 'Login successful.',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET /api/auth/me
// Return the currently logged-in user's profile
// ─────────────────────────────────────────────
// This endpoint is protected — the client must send a valid token.
// The middleware (protect) runs first and sets req.user.
// Then this controller simply returns req.user.
//
// Useful when the frontend refreshes: instead of asking the user
// to log in again, it sends the stored token to /me and gets
// the user profile back.

const getMe = async (req, res) => {
  // req.user is already set by the "protect" middleware
  // No database query needed here — middleware already fetched the user
  res.status(200).json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
};

module.exports = { register, login, getMe };
