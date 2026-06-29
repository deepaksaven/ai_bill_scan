const Product = require('../models/Product');
const Sale = require('../models/Sale');

const createSale = async (req, res) => {
  const { customerName, items } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Sale items are required.' });
  }

  try {
    const saleItems = [];

    for (const item of items) {
      const quantity = Number(item.quantity);
      if (!item.productId || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: 'Each item needs a valid productId and quantity ≥ 1.' });
      }

      // findOneAndUpdate with { stock: { $gte: quantity } } is atomic at the
      // document level — MongoDB guarantees single-document operations are atomic
      // even without transactions, so this can never over-decrement stock.
      const product = await Product.findOneAndUpdate(
        { _id: item.productId, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true }
      );

      if (!product) {
        return res.status(400).json({
          message: `"${item.productId}" not found or has insufficient stock.`,
        });
      }

      saleItems.push({
        product: product._id,
        name: product.name,
        price: product.price,
        quantity,
        subtotal: product.price * quantity,
      });
    }

    const totalAmount = saleItems.reduce((sum, i) => sum + i.subtotal, 0);
    const savedSale = await Sale.create({
      customerName: customerName || 'Walk-in Customer',
      items: saleItems,
      totalAmount,
    });

    res.status(201).json(savedSale);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getSalesDashboard = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    // Run sales aggregation and product count in parallel
    const [dashboardData, totalProducts, lowStockProducts] = await Promise.all([
      Sale.aggregate([
        {
          $facet: {
            totalSales: [
              { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$totalAmount' } } },
            ],
            todaysRevenue: [
              { $match: { createdAt: { $gte: startOfToday } } },
              { $group: { _id: null, revenue: { $sum: '$totalAmount' } } },
            ],
            topSellingProducts: [
              { $unwind: '$items' },
              {
                $group: {
                  _id: '$items.product',
                  name: { $first: '$items.name' },
                  totalQuantity: { $sum: '$items.quantity' },
                  totalRevenue: { $sum: '$items.subtotal' },
                },
              },
              { $sort: { totalQuantity: -1 } },
              { $limit: 5 },
            ],
          },
        },
      ]),
      Product.countDocuments(),
      Product.find({ stock: { $lte: 10 } }, { name: 1, stock: 1 }).sort({ stock: 1 }).limit(10),
    ]);

    const result = dashboardData[0];
    const totalSales = result.totalSales[0] || { count: 0, revenue: 0 };
    const todaysRevenue = result.todaysRevenue[0] || { revenue: 0 };

    res.status(200).json({
      totalProducts,
      totalSales: totalSales.count,
      totalRevenue: totalSales.revenue,
      todaysRevenue: todaysRevenue.revenue,
      topSellingProducts: result.topSellingProducts,
      lowStockProducts,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createSale,
  getSalesDashboard,
};
