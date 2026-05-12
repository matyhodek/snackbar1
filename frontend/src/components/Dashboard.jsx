import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API_BASE = 'http://localhost:3001';

function Dashboard() {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);

  useEffect(() => {
    axios.get(`${API_BASE}/products`).then(res => setProducts(res.data));
    axios.get(`${API_BASE}/stock-movements`).then(res => setMovements(res.data.slice(0, 8)));
  }, []);

  const lowStock = products.filter(p => p.stock_quantity < 10);
  const totalUnits = products.reduce((sum, product) => sum + Number(product.stock_quantity || 0), 0);
  const purchaseValue = products.reduce((sum, product) => sum + (Number(product.stock_quantity || 0) * Number(product.purchase_price || 0)), 0);
  const saleValue = products.reduce((sum, product) => sum + (Number(product.stock_quantity || 0) * Number(product.sale_price || 0)), 0);

  return (
    <div style={{ padding: '20px' }}>
      <h1 style={{ marginTop: 0 }}>Dashboard</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: 'linear-gradient(135deg, #12304a 0%, #0d1b2a 100%)', border: '1px solid #0088ff', borderRadius: '14px', padding: '18px' }}>
          <div style={{ color: '#8fd3ff', fontSize: '0.9rem' }}>Total units in stock</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{totalUnits}</div>
        </div>
        <div style={{ background: 'linear-gradient(135deg, #12304a 0%, #0d1b2a 100%)', border: '1px solid #27ae60', borderRadius: '14px', padding: '18px' }}>
          <div style={{ color: '#9be7b2', fontSize: '0.9rem' }}>Stock value at purchase price</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{purchaseValue.toFixed(2)} Kč</div>
        </div>
        <div style={{ background: 'linear-gradient(135deg, #12304a 0%, #0d1b2a 100%)', border: '1px solid #ff9800', borderRadius: '14px', padding: '18px' }}>
          <div style={{ color: '#ffd08a', fontSize: '0.9rem' }}>Stock value at sale price</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, marginTop: '8px' }}>{saleValue.toFixed(2)} Kč</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '18px' }}>
        <div>
          <h2>Stock Overview</h2>
          <div style={{ backgroundColor: '#1a2a42', border: '2px solid #0088ff', borderRadius: '14px', padding: '10px' }}>
            {products.map(p => (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)', color: '#e0e0e0' }}>
                <div>
                  <strong style={{ color: '#00bfff' }}>{p.name}</strong>
                  <div style={{ fontSize: '0.85rem', color: '#9fb7c9' }}>Barcode: {p.barcode || '-'}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div>{p.stock_quantity} units</div>
                  <div style={{ fontSize: '0.85rem', color: '#9fb7c9' }}>{(Number(p.stock_quantity || 0) * Number(p.purchase_price || 0)).toFixed(2)} Kč</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2>Recent Movements</h2>
          <div style={{ backgroundColor: 'rgba(13, 27, 42, 0.95)', border: '2px solid #1f6feb', borderRadius: '14px', padding: '10px' }}>
            {movements.map(m => (
              <div key={m.id} style={{ padding: '10px 8px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <strong style={{ color: m.qty > 0 ? '#27ae60' : '#ff9800' }}>{m.product_name}</strong>
                  <span style={{ color: m.qty > 0 ? '#27ae60' : '#ff9800' }}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: '#9fb7c9' }}>
                  {m.type} • {m.created_by} • {new Date(m.created_at).toLocaleString('cs-CZ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <h2 style={{ marginTop: '24px' }}>Low Stock Alerts</h2>
      <div style={{ listStyle: 'none', padding: '10px', backgroundColor: 'rgba(255, 152, 0, 0.1)', border: '2px solid #ff9800', borderRadius: '14px' }}>
        {lowStock.length === 0 ? (
          <div style={{ color: '#ffb74d', padding: '8px' }}>No low stock items right now.</div>
        ) : (
          lowStock.map(p => (
            <div key={p.id} style={{ padding: '8px', borderBottom: '1px solid #ff9800', color: '#ffb74d' }}>
              <strong>⚠️ {p.name}:</strong> {p.stock_quantity} units
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default Dashboard;