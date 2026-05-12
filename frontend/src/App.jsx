import React from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Dashboard from './components/Dashboard';
import Products from './components/Products';
import Delivery from './components/Delivery';
import Correction from './components/Correction';
import Movements from './components/Movements';
import Sales from './components/Sales';
import Customer from './components/Customer';
import './App.css';

function AppShell() {
  const location = useLocation();
  const isCustomerKiosk = location.pathname === '/customer';

  return (
    <div className="App">
      {!isCustomerKiosk && (
        <nav>
          <h2>Tiimi Snack Bar</h2>
          <ul>
            <li><a href="/">Dashboard</a></li>
            <li><a href="/products">Products</a></li>
            <li><a href="/delivery">Delivery</a></li>
            <li><a href="/movements">Movements</a></li>
            <li><a href="/sales">Sales</a></li>
            <li><a href="/customer" style={{ backgroundColor: '#00bcd4', color: '#fff', padding: '5px 10px', borderRadius: '3px' }}>🛒 Customer Shop</a></li>
          </ul>
        </nav>
      )}
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/products" element={<Products />} />
        <Route path="/delivery" element={<Delivery />} />
        <Route path="/delivery/:productId" element={<Delivery />} />
        
        <Route path="/movements" element={<Movements />} />
        <Route path="/movements/:productId" element={<Movements />} />
        <Route path="/sales" element={<Sales />} />
        <Route path="/customer" element={<Customer />} />
      </Routes>
    </div>
  );
}

function App() {
  return (
    <Router>
      <AppShell />
    </Router>
  );
}

export default App;