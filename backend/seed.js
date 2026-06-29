require('dotenv').config();

const connectDB = require('./config/db');
const User = require('./models/User');
const Product = require('./models/Product');

const ADMIN = {
  name: 'Admin',
  email: 'admin@milkal.com',
  password: 'admin123',
  role: 'admin',
};

const SAMPLE_PRODUCTS = [
  { name: 'Full Cream Milk', sku: 'MILK-001', category: 'Dairy',     price: 45,  stock: 120 },
  { name: 'Bread',           sku: 'BRD-001',  category: 'Bakery',    price: 35,  stock: 60  },
  { name: 'Eggs (12 pack)',  sku: 'EGG-001',  category: 'Dairy',     price: 90,  stock: 80  },
  { name: 'Butter',          sku: 'BTR-001',  category: 'Dairy',     price: 55,  stock: 40  },
  { name: 'Paneer',          sku: 'PNR-001',  category: 'Dairy',     price: 80,  stock: 30  },
  { name: 'Basmati Rice',    sku: 'RCE-001',  category: 'Grains',    price: 120, stock: 100 },
  { name: 'Cooking Oil',     sku: 'OIL-001',  category: 'Pantry',    price: 150, stock: 50  },
  { name: 'Biscuits',        sku: 'BSC-001',  category: 'Snacks',    price: 25,  stock: 8   },
  { name: 'Orange Juice',    sku: 'JCE-001',  category: 'Beverages', price: 65,  stock: 5   },
  { name: 'Water Bottle',    sku: 'WTR-001',  category: 'Beverages', price: 20,  stock: 200 },
];

async function seed() {
  await connectDB();

  // ── Admin user ──────────────────────────────────────────────────────
  const existing = await User.findOne({ email: ADMIN.email });
  if (existing) {
    console.log(`Admin user already exists (${ADMIN.email}) — skipping.`);
  } else {
    await User.create(ADMIN);
    console.log(`Created admin user: ${ADMIN.email} / ${ADMIN.password}`);
  }

  // ── Sample products ─────────────────────────────────────────────────
  const productCount = await Product.countDocuments();
  if (productCount > 0) {
    console.log(`${productCount} products already exist — skipping sample data.`);
  } else {
    await Product.insertMany(SAMPLE_PRODUCTS);
    console.log(`Inserted ${SAMPLE_PRODUCTS.length} sample products.`);
  }

  console.log('\nDone. You can now log in at http://localhost:5173');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
