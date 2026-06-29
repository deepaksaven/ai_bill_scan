const express = require('express');
const {
  createSale,
  getSalesDashboard,
} = require('../controllers/saleController');

const router = express.Router();

router.get('/dashboard', getSalesDashboard);
router.post('/', createSale);

module.exports = router;
