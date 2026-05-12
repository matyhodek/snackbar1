import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API_BASE = 'http://localhost:3001';

function Sales() {
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);

  const fetchSales = () => {
    axios.get(`${API_BASE}/sales`).then(res => setSales(res.data));
  };

  const fetchExpenses = () => {
    axios.get(`${API_BASE}/expenses`).then(res => setExpenses(res.data));
  };

  useEffect(() => {
    fetchSales();
    fetchExpenses();
    // Refresh sales and expenses every 2 seconds
    const interval = setInterval(() => {
      fetchSales();
      fetchExpenses();
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div>
      <h1>Sales</h1>
      
      <div style={{display: 'flex', gap: '20px', marginBottom: '30px'}}>
        <div style={{flex: 1, border: '2px solid #27ae60', padding: '20px', borderRadius: '8px', backgroundColor: 'rgba(39, 174, 96, 0.15)'}}>
          <h3 style={{margin: '0 0 10px 0', color: '#27ae60'}}>Bank Balance</h3>
          <div style={{fontSize: '28px', fontWeight: 'bold', color: '#27ae60'}}>
            {(sales.reduce((total, s) => total + (s.price * s.qty), 0) - expenses.reduce((total, e) => total + e.cost, 0)).toFixed(2)} Kč
          </div>
        </div>
        
        <div style={{flex: 1, border: '2px solid #0088ff', padding: '20px', borderRadius: '8px', backgroundColor: 'rgba(0, 136, 255, 0.15)'}}>
          <h3 style={{margin: '0 0 10px 0', color: '#0088ff'}}>Profit</h3>
          <div style={{fontSize: '28px', fontWeight: 'bold', color: '#0088ff'}}>
            {sales.reduce((total, s) => total + ((s.price - s.purchase_price) * s.qty), 0).toFixed(2)} Kč
          </div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Product</th>
            <th>Qty</th>
            <th>Selling Price</th>
            <th>Purchase Price</th>
            <th>Sold To</th>
            <th>Created At</th>
          </tr>
        </thead>
        <tbody>
          {sales.map(s => (
            <tr key={s.id}>
              <td>{s.id}</td>
              <td>{s.product_name}</td>
              <td>{s.qty}</td>
              <td>{s.price.toFixed(2)} Kč</td>
              <td>{s.purchase_price ? s.purchase_price.toFixed(2) : '-'} Kč</td>
              <td>{s.sold_to}</td>
              <td>{new Date(s.created_at).toLocaleDateString('cs-CZ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Sales;