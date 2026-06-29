const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ─────────────────────────────────────────────
// SCHEMA — the blueprint for a User document
// ─────────────────────────────────────────────
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      // [true, 'message'] lets us customise the validation error message
      trim: true,
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      // unique: true tells MongoDB to create an index that prevents
      // two users from having the same email address.
      // Trying to register the same email twice → MongoDB error.
      lowercase: true,
      // Stores "Admin@Shop.com" as "admin@shop.com"
      // So login works regardless of how the user types their email.
      trim: true,
    },

    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      // minlength: [n, 'message'] — validation at the schema level
    },

    role: {
      type: String,
      enum: ['admin', 'cashier'],
      // enum means "only these exact values are allowed"
      // Trying to set role: "superuser" → Mongoose validation error
      default: 'cashier',
      // New users are cashiers by default.
      // An admin must manually upgrade someone to admin.
    },
  },
  {
    timestamps: true,
    // Adds createdAt + updatedAt automatically (just like Product)
  }
);

// ─────────────────────────────────────────────
// PRE-SAVE HOOK — runs automatically before .save()
// ─────────────────────────────────────────────
// A "hook" is a function Mongoose calls at a specific lifecycle moment.
// "pre('save', ...)" means "run this function BEFORE saving to MongoDB".
//
// Why here and not in the controller?
//   If we hash in the controller, we must remember to do it every time
//   we create or update a user. If we forget once → plain text in DB.
//   Putting it in the model means it ALWAYS runs, no matter what.

// Mongoose 9 async hooks: just return — do NOT call next().
// Mongoose awaits the async function itself; calling next() throws
// "next is not a function" because Mongoose 9 passes a plain object.
userSchema.pre('save', async function () {
  // "this" refers to the user document being saved.
  // We use function() not () => because arrow functions don't bind "this".

  if (!this.isModified('password')) {
    // isModified('password') returns true only if the password field
    // changed in this save. Prevents re-hashing an already-hashed
    // password when we update a user's name or role.
    return;
  }

  const saltRounds = 10;
  // "Salt" = random data added before hashing. 10 rounds = 2^10 = 1024
  // iterations. Balances security (harder brute-force) and speed.

  this.password = await bcrypt.hash(this.password, saltRounds);
  // "secret123" → "$2b$10$N9qo8uLOickgx..."  (one-way, irreversible)
});

// ─────────────────────────────────────────────
// INSTANCE METHOD — comparePassword
// ─────────────────────────────────────────────
// An "instance method" is a function available on every user document.
// We call it like:  await user.comparePassword("secret123")
//
// Why a method instead of calling bcrypt.compare() in the controller?
//   Same reason as the hook — keeps password logic inside the model.
//   The controller just calls user.comparePassword() and gets true/false.

userSchema.methods.comparePassword = async function (candidatePassword) {
  // candidatePassword = what the user typed in the login form
  // this.password     = the hashed password stored in MongoDB

  return bcrypt.compare(candidatePassword, this.password);
  // bcrypt.compare() hashes candidatePassword the same way and
  // checks if the two hashes match.
  // Returns: true (match) or false (no match)
  // We return the Promise directly — the caller uses "await" on it.
};

// ─────────────────────────────────────────────
// CREATE AND EXPORT THE MODEL
// ─────────────────────────────────────────────
const User = mongoose.model('User', userSchema);
// Mongoose creates a MongoDB collection called "users" (auto-pluralised)

module.exports = User;
