import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { detectWithInventory } from '../services/aiApi';

// ── Audio feedback ────────────────────────────────────────────────────────────
function playBeep(freq = 880, duration = 0.3) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch (_) {}
}

// ── Constants ─────────────────────────────────────────────────────────────────
const SCAN_INTERVAL_MS = 2500;
const HIGH_CONFIDENCE  = 0.95;
const LAST_SCANNED_TTL = 3000; // ms to show "Last Scanned" card

// ── Component ─────────────────────────────────────────────────────────────────
function Scanner() {
  const navigate = useNavigate();

  // Inventory (loaded once on mount, kept fresh via ref)
  const [products, setProducts]   = useState([]);
  const productsRef               = useRef([]);

  // Cart
  const [cart, setCart]           = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [manualProductId, setManualProductId] = useState('');

  // Camera / scan
  const [isScanning, setIsScanning]     = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cameraError, setCameraError]   = useState('');

  // UI feedback
  const [banner, setBanner]           = useState(null);   // {type, text}
  const [lastScanned, setLastScanned] = useState(null);   // {name, price}
  const [undoItem, setUndoItem]       = useState(null);   // {productId, name}
  const [pendingMatches, setPendingMatches] = useState(null); // low-conf modal
  const [showNotFound, setShowNotFound]     = useState(false);

  // Sale
  const [isSaving, setIsSaving]   = useState(false);
  const [saleMsg, setSaleMsg]     = useState('');
  const [saleError, setSaleError] = useState('');

  // Refs
  const videoRef            = useRef(null);
  const canvasRef           = useRef(null);
  const streamRef           = useRef(null);
  const intervalRef         = useRef(null);
  const processingRef       = useRef(false);
  const isPausedRef         = useRef(false);
  const lastScannedTimerRef = useRef(null);
  const doScanRef           = useRef(null); // always points to latest doScan

  // ── Load inventory ──────────────────────────────────────────────────────────
  useEffect(() => {
    api.get('/products')
      .then(r => { setProducts(r.data); productsRef.current = r.data; })
      .catch(() => {});

    return () => {
      clearInterval(intervalRef.current);
      clearTimeout(lastScannedTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, []);

  useEffect(() => { productsRef.current = products; }, [products]);

  // ── Camera helpers ──────────────────────────────────────────────────────────
  const captureFrame = () => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return null;
    canvas.width  = video.videoWidth  || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  };

  const startScanning = async () => {
    setCameraError('');
    setBanner(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      isPausedRef.current   = false;
      processingRef.current = false;
      setIsScanning(true);
      // 1 s warm-up so the camera stabilises before first scan
      setTimeout(() => {
        intervalRef.current = setInterval(() => doScanRef.current?.(), SCAN_INTERVAL_MS);
      }, 1000);
    } catch {
      setCameraError('Camera access denied. Please allow camera permissions and try again.');
    }
  };

  const stopScanning = () => {
    clearInterval(intervalRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsScanning(false);
    setIsProcessing(false);
    processingRef.current = false;
    isPausedRef.current   = false;
    setBanner(null);
  };

  // ── Cart helpers ────────────────────────────────────────────────────────────
  const addToCart = (product, qty = 1) => {
    setCart(prev => {
      const existing = prev.find(i => i._id === product._id);
      if (existing) {
        return prev.map(i => i._id === product._id ? { ...i, qty: i.qty + qty } : i);
      }
      return [...prev, { ...product, qty }];
    });
  };

  const changeQty = (id, delta) => {
    setCart(prev =>
      prev
        .map(i => i._id === id ? { ...i, qty: Math.max(0, i.qty + delta) } : i)
        .filter(i => i.qty > 0),
    );
  };

  const removeFromCart = (id) => {
    setCart(prev => prev.filter(i => i._id !== id));
    if (undoItem?.productId === id) setUndoItem(null);
  };

  // ── Last scanned + undo ────────────────────────────────────────────────────
  const showLastScannedCard = (product) => {
    clearTimeout(lastScannedTimerRef.current);
    setLastScanned({ name: product.name, price: product.price });
    setUndoItem({ productId: product._id, name: product.name });
    lastScannedTimerRef.current = setTimeout(() => setLastScanned(null), LAST_SCANNED_TTL);
  };

  const handleUndo = () => {
    if (!undoItem) return;
    setCart(prev => {
      const existing = prev.find(i => i._id === undoItem.productId);
      if (!existing) return prev;
      if (existing.qty <= 1) return prev.filter(i => i._id !== undoItem.productId);
      return prev.map(i => i._id === undoItem.productId ? { ...i, qty: i.qty - 1 } : i);
    });
    setUndoItem(null);
  };

  // ── Find product from a detection match ────────────────────────────────────
  const resolveProduct = (match) => {
    const inv = productsRef.current;
    return (
      inv.find(p => p._id === match.id) ||
      inv.find(p => p.name.toLowerCase() === match.name.toLowerCase())
    );
  };

  // ── Core scan loop ─────────────────────────────────────────────────────────
  const doScan = async () => {
    if (processingRef.current || isPausedRef.current) return;
    processingRef.current = true;
    setIsProcessing(true);
    setBanner({ type: 'info', text: '🔍 Scanning...' });

    try {
      const blob = await captureFrame();
      if (!blob) return;

      const inventory = productsRef.current.map(p => ({ id: p._id, name: p.name }));
      if (inventory.length === 0) {
        setBanner({ type: 'warn', text: '⚠️ No products in inventory. Add products first.' });
        return;
      }

      const result = await detectWithInventory(blob, inventory);

      switch (result.status) {
        case 'blurry':
          setBanner({ type: 'warn', text: '⚠️ Image too blurry. Hold the product steady.' });
          setTimeout(() => setBanner(null), 2500);
          break;

        case 'multiple':
          setBanner({ type: 'warn', text: '⚠️ Multiple products detected. Show one at a time.' });
          setTimeout(() => setBanner(null), 2500);
          break;

        case 'not_found':
          isPausedRef.current = true;
          setShowNotFound(true);
          setBanner(null);
          break;

        case 'detected': {
          const matches = result.matches || [];
          if (matches.length === 0) {
            isPausedRef.current = true;
            setShowNotFound(true);
            setBanner(null);
            break;
          }

          const top = matches[0];

          if (top.confidence >= HIGH_CONFIDENCE) {
            // ── Auto-add ──────────────────────────────────────
            const product = resolveProduct(top);
            if (product) {
              addToCart(product);
              playBeep(880, 0.3);
              showLastScannedCard(product);
              setBanner({ type: 'success', text: `✓ Added: ${product.name}` });
              setTimeout(() => setBanner(null), 2000);
            } else {
              setBanner(null);
            }
          } else {
            // ── Show confirmation ─────────────────────────────
            isPausedRef.current = true;
            const resolved = matches
              .slice(0, 3)
              .map(m => { const p = resolveProduct(m); return p ? { ...p, confidence: m.confidence } : null; })
              .filter(Boolean);

            if (resolved.length > 0) {
              setPendingMatches(resolved);
            } else {
              setShowNotFound(true);
            }
            setBanner(null);
          }
          break;
        }

        default:
          setBanner(null);
      }
    } catch {
      setBanner({ type: 'error', text: '✕ Detection failed. Retrying...' });
      setTimeout(() => setBanner(null), 2000);
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  };

  // Keep doScanRef always pointing to the latest closure
  useEffect(() => { doScanRef.current = doScan; });

  // ── Confirmation handlers ───────────────────────────────────────────────────
  const handleConfirmProduct = (product) => {
    addToCart(product);
    playBeep(880, 0.3);
    showLastScannedCard(product);
    setPendingMatches(null);
    isPausedRef.current = false;
  };

  const handleDismissConfirmation = () => {
    setPendingMatches(null);
    isPausedRef.current = false;
  };

  const handleNotFoundClose = () => {
    setShowNotFound(false);
    isPausedRef.current = false;
  };

  // ── Manual add ─────────────────────────────────────────────────────────────
  const handleManualAdd = () => {
    const product = productsRef.current.find(p => p._id === manualProductId);
    if (!product) return;
    addToCart(product);
    showLastScannedCard(product);
    setManualProductId('');
  };

  // ── Complete sale ───────────────────────────────────────────────────────────
  const totalAmount = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const completeSale = async () => {
    if (!cart.length) return;
    setIsSaving(true);
    setSaleError('');
    setSaleMsg('');
    try {
      const res = await api.post('/sales', {
        customerName: customerName || 'Walk-in Customer',
        items: cart.map(i => ({ productId: i._id, quantity: i.qty })),
      });
      setCart([]);
      setCustomerName('');
      setSaleMsg(`Sale complete! Total: ₹${res.data.totalAmount}`);
      const updated = await api.get('/products');
      setProducts(updated.data);
    } catch (err) {
      setSaleError(err.response?.data?.message || err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <section className="page">
      <div className="scanner-grid">

        {/* ══ Left column: camera ══════════════════════════════════════════════ */}
        <div>
          {/* Camera viewport */}
          <div className="camera-container">
            {!isScanning && !cameraError && (
              <div className="camera-placeholder">
                <div className="camera-icon">📷</div>
                <p>Click <strong>Start Scanning</strong> to open the camera</p>
                <p style={{ fontSize: '0.8rem', color: '#6b7280', margin: 0 }}>
                  Products are matched against your inventory
                </p>
              </div>
            )}

            {cameraError && (
              <div className="camera-placeholder">
                <div className="camera-icon">🚫</div>
                <p style={{ color: '#ef4444' }}>{cameraError}</p>
              </div>
            )}

            <video
              autoPlay
              muted
              playsInline
              ref={videoRef}
              style={{ display: isScanning ? 'block' : 'none', width: '100%', height: '100%', objectFit: 'cover' }}
            />

            {/* Scan-frame overlay */}
            {isScanning && (
              <div className="scan-overlay">
                <div className={`scan-frame${isProcessing ? ' scanning-pulse' : ''}`}>
                  <span className="scan-corner scan-corner-tl" />
                  <span className="scan-corner scan-corner-tr" />
                  <span className="scan-corner scan-corner-bl" />
                  <span className="scan-corner scan-corner-br" />
                </div>
                <div className="scan-hint">
                  {isProcessing ? 'Analysing…' : 'Hold product inside frame'}
                </div>
              </div>
            )}

            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>

          {/* Start / Stop button */}
          <div style={{ marginTop: '0.75rem' }}>
            {!isScanning ? (
              <button
                onClick={startScanning}
                style={{ width: '100%', padding: '0.9rem', background: '#16a34a', fontSize: '1rem', letterSpacing: '0.02em' }}
              >
                📷  Start Scanning
              </button>
            ) : (
              <button
                onClick={stopScanning}
                style={{ width: '100%', padding: '0.9rem', background: '#dc2626', fontSize: '1rem', letterSpacing: '0.02em' }}
              >
                ⏹  Stop Scanning
              </button>
            )}
          </div>

          {/* Status banner */}
          {banner && (
            <div className={`scan-banner scan-banner-${banner.type}`}>
              {banner.text}
            </div>
          )}

          {/* Last scanned card */}
          {lastScanned && (
            <div className="last-scanned-card">
              <p className="last-scanned-label">Last Scanned</p>
              <p className="last-scanned-name">{lastScanned.name}</p>
              <p className="last-scanned-meta">₹{lastScanned.price} · Added Successfully ✓</p>
            </div>
          )}

          {/* Undo bar */}
          {undoItem && (
            <div className="undo-bar">
              <div>
                <p style={{ margin: 0, fontSize: '0.7rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>Last Action</p>
                <p style={{ margin: '0.1rem 0 0', fontSize: '0.875rem' }}>Added: {undoItem.name}</p>
              </div>
              <button
                onClick={handleUndo}
                style={{ background: '#92400e', padding: '0.45rem 0.9rem', fontSize: '0.85rem', flexShrink: 0 }}
              >
                ↩ Undo
              </button>
            </div>
          )}
        </div>

        {/* ══ Right column: cart ════════════════════════════════════════════════ */}
        <div className="panel">
          <h2>Bill</h2>

          <label htmlFor="scannerCust">Customer Name</label>
          <input
            id="scannerCust"
            type="text"
            value={customerName}
            onChange={e => setCustomerName(e.target.value)}
            placeholder="Walk-in Customer"
          />

          {cart.length === 0 ? (
            <p className="table-message" style={{ borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
              No items yet — start scanning to add products.
            </p>
          ) : (
            <div className="bill-items" style={{ marginTop: '0.75rem' }}>
              {cart.map(item => (
                <div className="bill-item" key={item._id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span>₹{item.price} × {item.qty} = ₹{(item.price * item.qty).toFixed(2)}</span>
                  </div>
                  <div className="bill-actions">
                    <button type="button" onClick={() => changeQty(item._id, -1)}>−</button>
                    <button type="button" onClick={() => changeQty(item._id, +1)}>+</button>
                    <button type="button" className="danger-button" onClick={() => removeFromCart(item._id)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Manual add */}
          <div style={{ borderTop: '1px solid #e5e7eb', marginTop: '1rem', paddingTop: '1rem' }}>
            <label>Add Manually</label>
            <div className="add-product-row">
              <select
                value={manualProductId}
                onChange={e => setManualProductId(e.target.value)}
              >
                <option value="">Search inventory…</option>
                {products.map(p => (
                  <option key={p._id} value={p._id} disabled={p.stock === 0}>
                    {p.name} — ₹{p.price}{p.stock === 0 ? ' (out of stock)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!manualProductId}
                onClick={handleManualAdd}
              >
                Add
              </button>
            </div>
          </div>

          <p className="bill-total">Total: ₹{totalAmount.toFixed(2)}</p>

          {saleError && <p className="error-message">{saleError}</p>}
          {saleMsg   && <p className="success-message">{saleMsg}</p>}

          <button
            onClick={completeSale}
            disabled={cart.length === 0 || isSaving}
            style={{ width: '100%', marginTop: '0.25rem' }}
          >
            {isSaving ? 'Processing…' : 'Complete Sale'}
          </button>
        </div>
      </div>

      {/* ══ Low-confidence confirmation modal ════════════════════════════════════ */}
      {pendingMatches && (
        <div className="modal-overlay" onClick={handleDismissConfirmation}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <h2 style={{ marginBottom: '0.4rem' }}>Product Not Fully Certain</h2>
            <p style={{ color: '#6b7280', marginTop: 0 }}>Did you mean one of these?</p>

            <div style={{ display: 'grid', gap: '0.6rem', margin: '1rem 0' }}>
              {pendingMatches.map((p, i) => (
                <button
                  key={p._id}
                  onClick={() => handleConfirmProduct(p)}
                  className="match-option"
                >
                  <span>
                    <span className="match-rank">{i + 1}.</span>
                    <strong>{p.name}</strong>
                    <span className="match-price">₹{p.price}</span>
                  </span>
                  <span
                    className="match-confidence"
                    style={{
                      background: p.confidence >= 0.80 ? '#dcfce7' : p.confidence >= 0.60 ? '#fef9c3' : '#fee2e2',
                      color:      p.confidence >= 0.80 ? '#166534' : p.confidence >= 0.60 ? '#854d0e' : '#991b1b',
                    }}
                  >
                    {Math.round(p.confidence * 100)}%
                  </span>
                </button>
              ))}
            </div>

            <button onClick={handleDismissConfirmation} style={{ background: '#6b7280', width: '100%' }}>
              Skip / Try Again
            </button>
          </div>
        </div>
      )}

      {/* ══ Product not found modal ═══════════════════════════════════════════════ */}
      {showNotFound && (
        <div className="modal-overlay" onClick={handleNotFoundClose}>
          <div className="modal" style={{ maxWidth: 380, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '3rem', lineHeight: 1, marginBottom: '1rem' }}>🔍</div>
            <h2 style={{ marginBottom: '0.4rem' }}>Product Not Found</h2>
            <p style={{ color: '#6b7280', marginTop: 0 }}>
              This product isn't in your inventory yet.
            </p>
            <div style={{ display: 'grid', gap: '0.5rem', marginTop: '1.25rem' }}>
              <button onClick={() => navigate('/products')} style={{ background: '#2563eb' }}>
                + Add New Product
              </button>
              <button onClick={handleNotFoundClose} style={{ background: '#6b7280' }}>
                Try Again
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default Scanner;
