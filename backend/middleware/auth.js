const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ─────────────────────────────────────────────
// WHAT IS MIDDLEWARE?
// ─────────────────────────────────────────────
// Middleware is a function with this signature: (req, res, next)
//
//   req  = the incoming request
//   res  = the outgoing response
//   next = a function that says "I'm done, pass to the next handler"
//
// In app.js we will attach this to protected routes like this:
//
//   router.get('/', protect, getProducts)
//                   ↑
//               middleware runs here FIRST
//               if token is valid → calls next() → getProducts runs
//               if token is invalid → sends 401 → getProducts never runs
//
// Think of it as a security guard at the door.
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// protect — verifies JWT, attaches user to req
// ─────────────────────────────────────────────
const protect = async (req, res, next) => {
  try {
    // ── 1. Extract the token from the Authorization header ──
    //
    // The browser sends:  Authorization: Bearer eyJhbGci...
    // We only want the part after "Bearer "

    const authHeader = req.headers.authorization;
    // req.headers is an object of all HTTP headers sent by the client
    // e.g. { 'content-type': 'application/json', 'authorization': 'Bearer ...' }

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided. Please log in.' });
      // HTTP 401 = Unauthorized — the request lacks valid credentials
      // "return" stops this function here — next() is never called
    }

    const token = authHeader.split(' ')[1];
    // "Bearer eyJhbGci...".split(' ') → ["Bearer", "eyJhbGci..."]
    // [1] picks the second element — the actual token string

    // ── 2. Verify the token ──
    // jwt.verify() does two things at once:
    //   a) Checks the signature using our JWT_SECRET
    //      (proves the token was created by OUR server, not forged)
    //   b) Checks the expiry (exp claim)
    //      (proves the token hasn't expired)
    // If either check fails → throws an error → caught below

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // decoded = { userId: "abc123", role: "admin", iat: 1234, exp: 5678 }
    // "iat" = issued at (Unix timestamp)
    // "exp" = expires at (Unix timestamp)

    // ── 3. Load the user from the database ──
    // We look up the user to confirm they still exist.
    // Someone could delete a user account but the token is still valid
    // for its lifetime — this check prevents that.

    const user = await User.findById(decoded.userId).select('-password');
    // .select('-password') fetches all fields EXCEPT password
    // The "-" prefix means "exclude this field"
    // We never want the hashed password traveling around the app

    if (!user) {
      return res.status(401).json({ message: 'User no longer exists.' });
    }

    // ── 4. Attach the user to the request object ──
    // req.user is not a built-in Express property — we are creating it.
    // Any middleware or controller that runs AFTER this middleware
    // can access req.user to know who made the request.

    req.user = user;
    // Now in productController.js we can do:
    //   console.log(req.user.name)  → "Admin User"
    //   console.log(req.user.role)  → "admin"

    next();
    // Everything checked out — pass control to the next handler
    // (the actual route controller function)

  } catch (error) {
    // jwt.verify() throws these specific errors:
    //   JsonWebTokenError  → token was tampered with or malformed
    //   TokenExpiredError  → token is past its expiry date

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }

    return res.status(401).json({ message: 'Invalid token. Please log in again.' });
  }
};

// ─────────────────────────────────────────────
// restrictTo — role-based access control
// ─────────────────────────────────────────────
// Usage:  router.delete('/:id', protect, restrictTo('admin'), deleteProduct)
//
// This is a "middleware factory" — a function that RETURNS a middleware.
// We pass roles as arguments so we can reuse it:
//   restrictTo('admin')           → only admins
//   restrictTo('admin','cashier') → both roles

const restrictTo = (...allowedRoles) => {
  // "...allowedRoles" is the rest parameter — collects all arguments
  // into an array.  restrictTo('admin') → allowedRoles = ['admin']

  return (req, res, next) => {
    // This inner function IS the middleware
    // By the time it runs, "protect" has already set req.user

    if (!allowedRoles.includes(req.user.role)) {
      // .includes() checks if req.user.role is in our allowed list
      return res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        // HTTP 403 = Forbidden — we know WHO you are, but you
        //            don't have PERMISSION for this action
        // (401 = we don't know who you are)
        // (403 = we know who you are, but no)
      });
    }

    next();
  };
};

module.exports = { protect, restrictTo };
// Export both functions so routes can import what they need
