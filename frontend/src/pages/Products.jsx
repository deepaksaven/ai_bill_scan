import { useEffect, useRef, useState } from 'react';
import api from '../services/api';

const BACKEND = '';
const emptyForm = { name: '', sku: '', category: '', price: '', stock: '' };

function Products() {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null); // null = add mode
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const imageInputRef = useRef(null);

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

  const openAdd = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setFormError('');
    setShowModal(true);
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku || '',
      category: product.category,
      price: product.price,
      stock: product.stock,
    });
    setFormError('');
    setUploadingImages(false);
    setShowModal(true);
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length || !editingProduct) return;
    setUploadingImages(true);
    try {
      const fd = new FormData();
      files.forEach(f => fd.append('images', f));
      const res = await api.post(`/products/${editingProduct._id}/images`, fd);
      // Refresh both the list and the editing reference
      setEditingProduct(res.data);
      await fetchProducts();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Image upload failed.');
    } finally {
      setUploadingImages(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const handleDeleteImage = async (imagePath) => {
    if (!editingProduct) return;
    try {
      const res = await api.delete(`/products/${editingProduct._id}/images`, { data: { imagePath } });
      setEditingProduct(res.data);
      await fetchProducts();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not remove image.');
    }
  };

  const closeModal = () => setShowModal(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        stock: Number(form.stock),
      };
      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      await fetchProducts();
      closeModal();
    } catch (err) {
      setFormError(err.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      await api.delete(`/products/${id}`);
      await fetchProducts();
    } catch (err) {
      alert(err.response?.data?.message || err.message);
    }
  };

  return (
    <section className="page">
      <div className="page-header">
        <div>
          <h2>Products</h2>
          <p>Manage your supermarket inventory.</p>
        </div>
        <button type="button" onClick={openAdd}>+ Add Product</button>
      </div>

      <div className="table-card">
        {isLoading && <p className="table-message">Loading products...</p>}
        {error && <p className="error-message">Error: {error}</p>}
        {!isLoading && !error && products.length === 0 && (
          <p className="table-message">No products found. Add your first product.</p>
        )}
        {!isLoading && !error && products.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p._id}>
                  <td>{p.name}</td>
                  <td style={{ color: '#6b7280' }}>{p.sku || '—'}</td>
                  <td>{p.category}</td>
                  <td>₹{p.price}</td>
                  <td>
                    <span style={{ color: p.stock <= 10 ? '#dc2626' : 'inherit', fontWeight: p.stock <= 10 ? 700 : 400 }}>
                      {p.stock} {p.stock <= 10 && '⚠ Low'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button type="button" onClick={() => openEdit(p)} style={{ padding: '0.4rem 0.75rem', background: '#2563eb' }}>
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(p._id)} style={{ padding: '0.4rem 0.75rem', background: '#dc2626' }}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingProduct ? 'Edit Product' : 'Add Product'}</h2>
            <form onSubmit={handleSave}>
              <label>Product Name</label>
              <input name="name" value={form.name} onChange={handleChange} placeholder="e.g. Full Cream Milk" required />

              <label>SKU</label>
              <input name="sku" value={form.sku} onChange={handleChange} placeholder="e.g. MILK-001" />

              <label>Category</label>
              <input name="category" value={form.category} onChange={handleChange} placeholder="e.g. Dairy" required />

              <label>Price (₹)</label>
              <input name="price" type="number" min="0" step="0.01" value={form.price} onChange={handleChange} placeholder="e.g. 45" required />

              <label>Stock Quantity</label>
              <input name="stock" type="number" min="0" value={form.stock} onChange={handleChange} placeholder="e.g. 100" required />

              {/* ── Product Training Images (edit mode only) ── */}
              {editingProduct && (
                <div className="product-images-section">
                  <label>Recognition Images</label>
                  <p className="product-images-hint">
                    Upload multiple views (Front, Side, Back, Angle) so the scanner can recognise this product.
                  </p>

                  {editingProduct.images?.length > 0 && (
                    <div className="product-images-grid">
                      {editingProduct.images.map((img, idx) => (
                        <div key={idx} className="product-image-thumb">
                          <img src={`${BACKEND}${img}`} alt={`view ${idx + 1}`} />
                          <button
                            type="button"
                            className="product-image-remove"
                            onClick={() => handleDeleteImage(img)}
                            title="Remove image"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <label
                    htmlFor="productImageUpload"
                    className="image-upload-label"
                    style={{ opacity: uploadingImages ? 0.55 : 1, cursor: uploadingImages ? 'not-allowed' : 'pointer' }}
                  >
                    {uploadingImages ? 'Uploading…' : '+ Upload Images (up to 4)'}
                  </label>
                  <input
                    id="productImageUpload"
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingImages}
                    onChange={handleImageUpload}
                    ref={imageInputRef}
                    style={{ display: 'none' }}
                  />
                </div>
              )}

              {formError && <p className="error-message">{formError}</p>}

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Add Product'}
                </button>
                <button type="button" onClick={closeModal} style={{ background: '#6b7280' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default Products;
