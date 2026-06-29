import { useEffect, useState } from 'react';
import api from '../services/api';

const initial = {
  totalProducts: 0,
  totalSales: 0,
  totalRevenue: 0,
  todaysRevenue: 0,
  topSellingProducts: [],
  lowStockProducts: [],
};

function Dashboard() {
  const [data, setData] = useState(initial);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/sales/dashboard')
      .then((res) => { setData(res.data); setError(''); })
      .catch((err) => setError(err.response?.data?.message || err.message))
      .finally(() => setIsLoading(false));
  }, []);

  const stats = [
    { label: 'Total Products', value: data.totalProducts },
    { label: 'Total Sales', value: data.totalSales },
    { label: "Today's Revenue", value: `₹${data.todaysRevenue.toFixed(2)}` },
    { label: 'Total Revenue', value: `₹${data.totalRevenue.toFixed(2)}` },
  ];

  return (
    <section className="page">
      {/* ── Stat Cards ── */}
      <div className="stats-grid stats-grid-4">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{isLoading ? '—' : stat.value}</strong>
          </article>
        ))}
      </div>

      {error && <p className="error-message">{error}</p>}

      <div className="dashboard-panels">
        {/* ── Top Selling ── */}
        <div className="panel">
          <h2>Top Selling Products</h2>
          {isLoading && <p className="table-message">Loading...</p>}
          {!isLoading && data.topSellingProducts.length === 0 && (
            <p className="table-message">No sales yet. Complete a sale to see data here.</p>
          )}
          {!isLoading && data.topSellingProducts.length > 0 && (
            <table style={{ marginTop: '1rem' }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product</th>
                  <th>Units Sold</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {data.topSellingProducts.map((p, i) => (
                  <tr key={p._id}>
                    <td style={{ color: '#6b7280' }}>{i + 1}</td>
                    <td>{p.name}</td>
                    <td>{p.totalQuantity}</td>
                    <td>₹{p.totalRevenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Low Stock Alerts ── */}
        <div className="panel">
          <h2>Low Stock Alerts</h2>
          <p style={{ color: '#6b7280', marginTop: 0 }}>Products with 10 or fewer units remaining.</p>
          {isLoading && <p className="table-message">Loading...</p>}
          {!isLoading && data.lowStockProducts.length === 0 && (
            <p className="table-message" style={{ color: '#166534' }}>✓ All products are well stocked.</p>
          )}
          {!isLoading && data.lowStockProducts.length > 0 && (
            <table style={{ marginTop: '1rem' }}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Stock Left</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.lowStockProducts.map((p) => (
                  <tr key={p._id}>
                    <td>{p.name}</td>
                    <td style={{ color: '#dc2626', fontWeight: 700 }}>{p.stock}</td>
                    <td>
                      <span style={{
                        background: p.stock === 0 ? '#fecaca' : '#fef9c3',
                        color: p.stock === 0 ? '#991b1b' : '#854d0e',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '0.25rem 0.6rem',
                      }}>
                        {p.stock === 0 ? 'Out of Stock' : 'Low Stock'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

export default Dashboard;
