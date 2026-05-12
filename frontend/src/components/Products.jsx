import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const API_BASE = 'http://localhost:3001';
const ADMIN_BARCODE = '7F9K3L2P8Q1R';

function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [newProduct, setNewProduct] = useState({ name: '', purchase_price: '', sale_price: '', barcode: '' });
  const [scanCode, setScanCode] = useState('');
  const [scanMessage, setScanMessage] = useState('');
  const [highlightedProductId, setHighlightedProductId] = useState(null);

  const fetchProducts = () => {
    axios.get(`${API_BASE}/products`).then(res => setProducts(res.data));
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleDelete = (productId, productName) => {
    if (window.confirm(`Are you sure you want to delete "${productName}"? This action cannot be undone.`)) {
      axios.delete(`${API_BASE}/products/${productId}`)
        .then(() => {
          fetchProducts();
        })
        .catch(error => {
          alert('Error deleting product: ' + (error.response?.data?.error || error.message));
        });
    }
  };

  const handleAdd = (e) => {
    e.preventDefault();
    axios.post(`${API_BASE}/products`, newProduct)
      .then(() => {
        fetchProducts();
        setNewProduct({ name: '', purchase_price: '', sale_price: '', barcode: '' });
        setScanMessage('Product added successfully.');
      })
      .catch(error => {
        setScanMessage(error.response?.data?.error || 'Failed to add product.');
      });
  };

  const handleScanSubmit = (e) => {
    e.preventDefault();
    const normalizedCode = scanCode.trim();

    if (!normalizedCode) {
      return;
    }

    if (normalizedCode.toUpperCase() === ADMIN_BARCODE) {
      setScanCode('');
      setScanMessage('Customer mode unlocked.');
      navigate('/customer');
      return;
    }

    axios.get(`${API_BASE}/products/by-barcode/${encodeURIComponent(normalizedCode)}`)
      .then(res => {
        const product = res.data;
        setHighlightedProductId(product.id);
        setScanMessage(`Scanned: ${product.name} (stock ${product.stock_quantity})`);
      })
      .catch(error => {
        setHighlightedProductId(null);
        setScanMessage(error.response?.data?.error || 'Barcode not found.');
      })
      .finally(() => {
        setScanCode('');
      });
  };

  return (
    <div>
      <h1>Products</h1>
      <form onSubmit={handleScanSubmit} style={{ marginBottom: '12px' }}>
        <input
          type="text"
          placeholder="Scan barcode here"
          value={scanCode}
          onChange={e => setScanCode(e.target.value)}
          autoFocus
        />
        <button type="submit">Find by Barcode</button>
      </form>
      {scanMessage && <p style={{ marginTop: 0 }}>{scanMessage}</p>}
      <form onSubmit={handleAdd}>
        <input type="text" placeholder="Name" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required />
        <input type="number" step="0.01" placeholder="Purchase Price" value={newProduct.purchase_price} onChange={e => setNewProduct({...newProduct, purchase_price: e.target.value})} required />
        <input type="number" step="0.01" placeholder="Sale Price" value={newProduct.sale_price} onChange={e => setNewProduct({...newProduct, sale_price: e.target.value})} required />
        <input type="text" placeholder="Barcode (optional)" value={newProduct.barcode} onChange={e => setNewProduct({...newProduct, barcode: e.target.value})} />
        <button type="submit">Add Product</button>
      </form>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Barcode</th>
            <th>Stock Qty</th>
            <th>Purchase Price</th>
            <th>Sale Price</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {products.map(p => (
            <tr
              key={p.id}
              style={highlightedProductId === p.id ? { backgroundColor: 'rgba(0, 191, 255, 0.18)' } : undefined}
            >
              <td>{p.id}</td>
              <td>{p.name}</td>
              <td>{p.barcode || '-'}</td>
              <td>{p.stock_quantity}</td>
              <td>{p.purchase_price}</td>
              <td>{p.sale_price}</td>
              <td>
                <button onClick={() => navigate(`/delivery/${p.id}`)} style={{background: 'linear-gradient(135deg, #0088ff 0%, #0066cc 100%)', color: 'white', padding: '6px 10px', marginRight: '5px', border: 'none', borderRadius: '3px', cursor: 'pointer', fontSize: '12px'}}>Delivery</button>
                <button onClick={() => navigate(`/movements/${p.id}`)} style={{background: 'linear-gradient(135deg, #0088ff 0%, #0066cc 100%)', color: 'white', padding: '6px 10px', marginRight: '5px', border: 'none', borderRadius: '3px', cursor: 'pointer', fontSize: '12px'}}>History</button>
                <button onClick={() => handleDelete(p.id, p.name)} style={{background: 'linear-gradient(135deg, #dc3545 0%, #c82333 100%)', color: 'white', padding: '6px 10px', border: 'none', borderRadius: '3px', cursor: 'pointer', fontSize: '12px'}}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Products;