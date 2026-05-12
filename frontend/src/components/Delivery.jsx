import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';

const API_BASE = 'http://localhost:3001';

function Delivery() {
  const { productId } = useParams();
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(productId || '');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    axios.get(`${API_BASE}/products`).then(res => setProducts(res.data));
  }, []);

  useEffect(() => {
    if (productId) {
      setSelectedProduct(productId);
    }
  }, [productId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedProduct || !qty) {
      alert('Please select a product and enter quantity');
      return;
    }
    
    setLoading(true);
    axios.post(`${API_BASE}/products/${selectedProduct}/delivery`, {
      qty: parseInt(qty),
      note,
      payment_method: paymentMethod,
      created_by: 'admin'
    }).then(() => {
      alert('Delivery processed');
      setQty('');
      setNote('');
      setPaymentMethod('bank');
      setLoading(false);
    }).catch(error => {
      alert('Error: ' + (error.response?.data?.error || error.message));
      setLoading(false);
    });
  };

  return (
    <div>
      <h1>Delivery</h1>
      <form onSubmit={handleSubmit}>
        <select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} required>
          <option value="">Select Product</option>
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <input type="number" placeholder="Quantity" value={qty} onChange={e => setQty(e.target.value)} required />
        <input type="text" placeholder="Note" value={note} onChange={e => setNote(e.target.value)} />
        <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} required>
          <option value="bank">Paid from Bank</option>
          <option value="cash">Paid with Cash</option>
        </select>
        <button type="submit" disabled={loading}>{loading ? 'Processing...' : 'Submit Delivery'}</button>
      </form>
    </div>
  );
}

export default Delivery;