import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { detectProducts } from '../services/aiApi';

function Billing() {
  const [customerName, setCustomerName] = useState('');
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [billItems, setBillItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [isDetecting, setIsDetecting] = useState(false);
  const [detectionResults, setDetectionResults] = useState([]);
  const [detectionError, setDetectionError] = useState('');
  const fileInputRef = useRef(null);

  const totalAmount = billItems.reduce((total, item) => total + item.price * item.quantity, 0);

  const fetchProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchProducts(); }, []);

  const addProductToBill = () => {
    const selected = products.find((p) => p._id === selectedProductId);
    if (!selected) return;

    if (selected.stock === 0) {
      setError(`${selected.name} is out of stock.`);
      return;
    }

    const existing = billItems.find((item) => item._id === selected._id);
    if (existing) {
      changeQuantity(selected._id, existing.quantity + 1);
    } else {
      setBillItems([...billItems, { ...selected, quantity: 1 }]);
    }
    setSelectedProductId('');
    setSuccessMessage('');
    setError('');
  };

  const changeQuantity = (productId, newQty) => {
    if (newQty < 1) return;
    const product = products.find((p) => p._id === productId);
    if (product && newQty > product.stock) {
      setError(`Only ${product.stock} units of "${product.name}" available.`);
      return;
    }
    setError('');
    setBillItems(billItems.map((item) =>
      item._id === productId ? { ...item, quantity: newQty } : item
    ));
  };

  const removeProduct = (productId) => {
    setBillItems(billItems.filter((item) => item._id !== productId));
    setSuccessMessage('');
  };

  const handleDetect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsDetecting(true);
    setDetectionError('');
    setDetectionResults([]);
    try {
      const data = await detectProducts(file);
      setDetectionResults(data.products || []);
      if ((data.products || []).length === 0) {
        setDetectionError('No products detected in the image.');
      }
    } catch (err) {
      setDetectionError(err.response?.data?.detail || err.message || 'Detection failed.');
    } finally {
      setIsDetecting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const addDetectedToBill = (detected) => {
    const match = products.find(
      (p) => p.name.toLowerCase() === detected.name.toLowerCase()
    );
    if (!match) return;
    const existing = billItems.find((item) => item._id === match._id);
    if (existing) {
      changeQuantity(match._id, existing.quantity + detected.quantity);
    } else {
      setBillItems((prev) => [...prev, { ...match, quantity: detected.quantity }]);
    }
    setError('');
    setSuccessMessage('');
  };

  const completeSale = async () => {
    setIsSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const res = await api.post('/sales', {
        customerName,
        items: billItems.map((item) => ({ productId: item._id, quantity: item.quantity })),
      });
      await fetchProducts();
      setBillItems([]);
      setCustomerName('');
      setSuccessMessage(`Sale saved! Total: ₹${res.data.totalAmount}`);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="page billing-grid">
      <div className="panel">
        <h2>Create Bill</h2>
        <label htmlFor="customerName">Customer Name</label>
        <input
          id="customerName"
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Walk-in Customer"
          type="text"
          value={customerName}
        />

        <label htmlFor="productSelect">Select Product</label>
        <div className="add-product-row">
          <select
            disabled={isLoading}
            id="productSelect"
            onChange={(e) => setSelectedProductId(e.target.value)}
            value={selectedProductId}
          >
            <option value="">Choose a product</option>
            {products.map((p) => (
              <option key={p._id} value={p._id} disabled={p.stock === 0}>
                {p.name} — ₹{p.price} {p.stock === 0 ? '(Out of stock)' : `(${p.stock} left)`}
              </option>
            ))}
          </select>
          <button disabled={!selectedProductId} onClick={addProductToBill} type="button">
            Add
          </button>
        </div>

        {isLoading && <p className="table-message">Loading products...</p>}
        {error && <p className="error-message">{error}</p>}
        {successMessage && <p className="success-message">{successMessage}</p>}

        <div style={{ borderTop: '1px solid #e5e7eb', marginTop: '1rem', paddingTop: '1rem' }}>
          <label>AI Product Detection</label>
          <p style={{ color: '#6b7280', margin: '0.25rem 0 0.75rem', fontSize: '0.875rem' }}>
            Upload a shelf photo to auto-detect products.
          </p>
          <label
            htmlFor="aiImageUpload"
            style={{
              display: 'inline-block',
              background: '#2563eb',
              color: '#fff',
              borderRadius: '6px',
              padding: '0.7rem 1rem',
              cursor: isDetecting ? 'not-allowed' : 'pointer',
              opacity: isDetecting ? 0.55 : 1,
              width: 'auto',
              fontSize: 'inherit',
            }}
          >
            {isDetecting ? 'Detecting...' : 'Upload Image'}
          </label>
          <input
            accept="image/*"
            disabled={isDetecting}
            id="aiImageUpload"
            onChange={handleDetect}
            ref={fileInputRef}
            style={{ display: 'none' }}
            type="file"
          />
        </div>

        {detectionError && <p className="error-message">{detectionError}</p>}

        {detectionResults.length > 0 && (
          <div style={{ marginTop: '0.75rem' }}>
            <p style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Detected Products</p>
            {detectionResults.map((d) => {
              const match = products.find(
                (p) => p.name.toLowerCase() === d.name.toLowerCase()
              );
              return (
                <div
                  key={d.name}
                  style={{
                    alignItems: 'center',
                    border: '1px solid #e5e7eb',
                    borderRadius: '6px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '0.5rem',
                    padding: '0.65rem 0.85rem',
                    opacity: match ? 1 : 0.5,
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600 }}>{d.name}</span>
                    <span style={{ color: '#6b7280', fontSize: '0.8rem', marginLeft: '0.5rem' }}>
                      qty {d.quantity} · {Math.round(d.confidence * 100)}% confidence
                    </span>
                    {!match && (
                      <span style={{ color: '#b91c1c', fontSize: '0.75rem', display: 'block' }}>
                        Not in catalog
                      </span>
                    )}
                  </div>
                  <button
                    disabled={!match}
                    onClick={() => addDetectedToBill(d)}
                    style={{ padding: '0.4rem 0.75rem', background: '#16a34a' }}
                    type="button"
                  >
                    Add
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Bill Preview</h2>
        <p>Customer: {customerName || 'Walk-in Customer'}</p>

        {billItems.length === 0 && (
          <p className="table-message">No products added yet.</p>
        )}

        {billItems.length > 0 && (
          <div className="bill-items">
            {billItems.map((item) => (
              <div className="bill-item" key={item._id}>
                <div>
                  <strong>{item.name}</strong>
                  <span>₹{item.price} × {item.quantity} = ₹{item.price * item.quantity}</span>
                </div>
                <div className="bill-actions">
                  <button type="button" onClick={() => changeQuantity(item._id, item.quantity - 1)}>−</button>
                  <button type="button" onClick={() => changeQuantity(item._id, item.quantity + 1)}>+</button>
                  <button type="button" className="danger-button" onClick={() => removeProduct(item._id)}>✕</button>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="bill-total">Total: ₹{totalAmount}</p>
        <button
          disabled={billItems.length === 0 || isSaving}
          onClick={completeSale}
          type="button"
          style={{ width: '100%' }}
        >
          {isSaving ? 'Processing...' : 'Complete Sale'}
        </button>
      </div>
    </section>
  );
}

export default Billing;
