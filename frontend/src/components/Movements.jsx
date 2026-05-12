import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useParams } from 'react-router-dom';

const API_BASE = 'http://localhost:3001';

function Movements() {
  const { productId } = useParams();
  const [movements, setMovements] = useState([]);

  useEffect(() => {
    axios.get(`${API_BASE}/stock-movements`).then(res => {
      let data = res.data;
      if (productId) {
        data = data.filter(m => m.product_id == productId);
      }
      setMovements(data);
    });
  }, [productId]);

  return (
    <div>
      <h1>Stock Movements</h1>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Product</th>
            <th>Type</th>
            <th>Qty</th>
            <th>Created By</th>
            <th>Created At</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {movements.map(m => (
            <tr key={m.id}>
              <td>{m.id}</td>
              <td>{m.product_name}</td>
              <td>{m.type}</td>
              <td>{m.qty}</td>
              <td>{m.created_by}</td>
              <td>{m.created_at}</td>
              <td>{m.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Movements;