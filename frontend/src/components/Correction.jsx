import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';

const API_BASE = 'http://localhost:3001';

function Correction() {
  const { productId } = useParams();
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(productId || '');
  const [qty, setQty] = useState('');
  const [adminName, setAdminName] = useState('');
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState({});
  const [expandedHistory, setExpandedHistory] = useState({});
  const [historyData, setHistoryData] = useState({});

  useEffect(() => {
    axios.get(`${API_BASE}/products`).then(res => setProducts(res.data));
    fetchOverview();
  }, []);

  useEffect(() => {
    if (productId) {
      setSelectedProduct(productId);
    }
  }, [productId]);

  const fetchOverview = () => {
    axios.get(`${API_BASE}/admin-snacks`).then(res => {
      const data = res.data;
      const grouped = data.reduce((acc, item) => {
        const key = item.person_name;
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {});
      setOverview(grouped);
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedProduct || !qty || !adminName) {
      alert('Please fill all fields');
      return;
    }
    
    setLoading(true);
    axios.post(`${API_BASE}/admin-snacks`, {
      person_name: adminName,
      product_id: parseInt(selectedProduct),
      quantity: parseInt(qty)
    }).then(() => {
      alert('Snack consumption recorded');
      setQty('');
      setAdminName('');
      setSelectedProduct('');
      setLoading(false);
      fetchOverview();
    }).catch(error => {
      alert('Error: ' + (error.response?.data?.error || error.message));
      setLoading(false);
    });
  };

  const calculateCost = (items) => {
    return items.reduce((total, item) => {
      return total + (item.quantity * item.purchase_price);
    }, 0);
  };

  const handlePayment = (personName) => {
    const personItems = overview[personName];
    const totalCost = calculateCost(personItems);
    
    const confirmed = window.confirm(`${personName} needs to pay ${totalCost.toFixed(2)} Kč\n\nAre you sure you paid?`);
    if (confirmed) {
      // Mark all consumption records for this person as paid
      setLoading(true);
      axios.post(`${API_BASE}/admin-snacks/pay/person/${encodeURIComponent(personName)}`)
      .then(() => {
        const newOverview = { ...overview };
        newOverview[personName] = [];
        setOverview(newOverview);
        const newHistory = { ...historyData };
        delete newHistory[personName];
        setHistoryData(newHistory);
        alert('Payment recorded! Consumption cleared.');
        setLoading(false);
      })
      .catch(error => {
        alert('Error recording payment: ' + error.message);
        setLoading(false);
      });
    }
  };

  const toggleHistory = (personName) => {
    const newExpandedState = !expandedHistory[personName];
    setExpandedHistory({
      ...expandedHistory,
      [personName]: newExpandedState
    });
    
    // Fetch history if opening
    if (newExpandedState && !historyData[personName]) {
      axios.get(`${API_BASE}/admin-snacks/history/${personName}`).then(res => {
        setHistoryData({
          ...historyData,
          [personName]: res.data
        });
      });
    }
  };

  return (
    <div>
      <h1>Admin Consumption</h1>
      
      <div style={{marginBottom: '30px', border: '2px solid #0088ff', padding: '20px', borderRadius: '8px', backgroundColor: '#1a2a42'}}>
        <h2>Record Snack Consumption</h2>
        <form onSubmit={handleSubmit}>
          <div style={{marginBottom: '10px'}}>
            <label style={{color: '#00bfff'}}><strong>Product (Snack):</strong> </label>
            <select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} required>
              <option value="">Select Snack</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div style={{marginBottom: '10px'}}>
            <label style={{color: '#00bfff'}}><strong>Quantity Consumed:</strong> </label>
            <input type="number" placeholder="How many?" value={qty} onChange={e => setQty(e.target.value)} required />
          </div>
          <div style={{marginBottom: '10px'}}>
            <label style={{color: '#00bfff'}}><strong>Your Name:</strong> </label>
            <input type="text" placeholder="Enter your name" value={adminName} onChange={e => setAdminName(e.target.value)} required />
          </div>
          <button type="submit" disabled={loading} style={{background: 'linear-gradient(135deg, #0088ff 0%, #0066cc 100%)', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '4px', cursor: 'pointer'}}>
            {loading ? 'Recording...' : 'Record Consumption'}
          </button>
        </form>
      </div>

      <div>
        <h2>Consumption Overview by Person</h2>
        {Object.keys(overview).length === 0 ? (
          <p>No snack consumption recorded yet</p>
        ) : (
          Object.entries(overview).map(([name, items]) => {
            const totalCost = calculateCost(items);
            return (
              <div key={name} style={{border: '2px solid #0088ff', padding: '15px', marginBottom: '20px', borderRadius: '8px', backgroundColor: '#1a2a42'}}>
                <h3 style={{marginTop: 0, color: '#00bfff'}}>{name}</h3>
                {items.length === 0 ? (
                  <p style={{fontStyle: 'italic', color: '#888'}}>No pending consumption</p>
                ) : (
                  <>
                    <table style={{width: '100%', borderCollapse: 'collapse', marginBottom: '15px', backgroundColor: '#0f1d2b', border: '2px solid #0088ff'}}>
                      <thead>
                        <tr style={{backgroundColor: '#0088ff', color: 'black'}}>
                          <th style={{padding: '10px', textAlign: 'left', borderBottom: '1px solid #0066cc'}}>Snack</th>
                          <th style={{padding: '10px', textAlign: 'center', borderBottom: '1px solid #0066cc'}}>Qty</th>
                          <th style={{padding: '10px', textAlign: 'right', borderBottom: '1px solid #0066cc'}}>Unit Price</th>
                          <th style={{padding: '10px', textAlign: 'right', borderBottom: '1px solid #0066cc'}}>Total Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, idx) => {
                          const itemCost = item.quantity * item.purchase_price;
                          return (
                            <tr key={idx} style={{borderBottom: '1px solid #0066cc', backgroundColor: idx % 2 === 0 ? '#1a2a42' : '#152233'}}>
                              <td style={{padding: '10px'}}>{item.product_name}</td>
                              <td style={{padding: '10px', textAlign: 'center'}}>{item.quantity}</td>
                              <td style={{padding: '10px', textAlign: 'right'}}>{item.purchase_price.toFixed(2)} Kč</td>
                              <td style={{padding: '10px', textAlign: 'right', fontWeight: 'bold'}}>{itemCost.toFixed(2)} Kč</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div style={{padding: '10px', backgroundColor: 'rgba(0, 136, 255, 0.2)', borderRadius: '4px', textAlign: 'right', fontSize: '16px', fontWeight: 'bold', marginBottom: '15px'}}>
                      Total Cost: <span style={{color: '#00bfff'}}>{totalCost.toFixed(2)} Kč</span>
                    </div>
                  </>
                )}
                <div style={{display: 'flex', gap: '10px', justifyContent: 'flex-end'}}>
                  <button 
                    onClick={() => handlePayment(name)}
                    style={{background: 'linear-gradient(135deg, #27ae60 0%, #1e8449 100%)', color: 'white', padding: '10px 15px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold'}}
                  >
                    💳 Pay Now
                  </button>
                  <button 
                    onClick={() => toggleHistory(name)}
                    style={{background: 'linear-gradient(135deg, #0088ff 0%, #0066cc 100%)', color: 'white', padding: '10px 15px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold'}}
                  >
                    📋 {expandedHistory[name] ? 'Hide' : 'Show'} History
                  </button>
                </div>
                
                {expandedHistory[name] && (
                  <div style={{marginTop: '15px', paddingTop: '15px', borderTop: '2px solid #0088ff'}}>
                    <h4 style={{color: '#00bfff'}}>All-Time Consumption History</h4>
                    <table style={{width: '100%', borderCollapse: 'collapse', fontSize: '14px', backgroundColor: '#0f1d2b', border: '2px solid #0088ff'}}>
                      <thead>
                        <tr style={{backgroundColor: '#0088ff', color: 'white'}}>
                          <th style={{padding: '8px', textAlign: 'left', borderBottom: '1px solid #0066cc'}}>Snack</th>
                          <th style={{padding: '8px', textAlign: 'center', borderBottom: '1px solid #0066cc'}}>Qty</th>
                          <th style={{padding: '8px', textAlign: 'right', borderBottom: '1px solid #0066cc'}}>Unit Price</th>
                          <th style={{padding: '8px', textAlign: 'right', borderBottom: '1px solid #0066cc'}}>Cost</th>
                          <th style={{padding: '8px', textAlign: 'center', borderBottom: '1px solid #0066cc'}}>Date</th>
                          <th style={{padding: '8px', textAlign: 'center', borderBottom: '1px solid #0066cc'}}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(historyData[name] || items).map((entry, idx) => {
                          const entryCost = entry.quantity * entry.purchase_price;
                          const isPaid = entry.paid === 1;
                          const createdDate = new Date(entry.created_at).toLocaleDateString('cs-CZ');
                          return (
                            <tr key={idx} style={{borderBottom: '1px solid #0066cc', backgroundColor: isPaid ? 'rgba(39, 174, 96, 0.2)' : 'rgba(0, 136, 255, 0.1)'}}>
                              <td style={{padding: '8px'}}>{entry.product_name}</td>
                              <td style={{padding: '8px', textAlign: 'center'}}>{entry.quantity}</td>
                              <td style={{padding: '8px', textAlign: 'right'}}>{entry.purchase_price.toFixed(2)} Kč</td>
                              <td style={{padding: '8px', textAlign: 'right'}}>{entryCost.toFixed(2)} Kč</td>
                              <td style={{padding: '8px', textAlign: 'center'}}>{createdDate}</td>
                              <td style={{padding: '8px', textAlign: 'center', color: isPaid ? '#27ae60' : '#ff9800'}}>
                                {isPaid ? '✓ Paid' : '⏳ Pending'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default Correction;