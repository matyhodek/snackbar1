require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { initDatabase, getDb, saveDatabase, queryToArray } = require('./db/database');
const fakturoidService = require('./services/fakturoidService');

// Import controllers and routes
const customerRoutes = require('./routes/customer');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(bodyParser.json());

let db = null;

// Routes

// Products
app.get('/products', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM products');
    const products = queryToArray(stmt);
    res.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/products/by-barcode/:barcode', (req, res) => {
  const { barcode } = req.params;

  try {
    const stmt = db.prepare('SELECT * FROM products WHERE barcode = ? LIMIT 1');
    stmt.bind([String(barcode).trim()]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found for barcode' });
    }

    res.json(products[0]);
  } catch (error) {
    console.error('Error fetching product by barcode:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/products', (req, res) => {
  const { name, purchase_price, sale_price, barcode } = req.body;
  const normalizedBarcode = String(barcode || '').trim();

  try {
    if (normalizedBarcode) {
      const existingStmt = db.prepare('SELECT id FROM products WHERE barcode = ? LIMIT 1');
      existingStmt.bind([normalizedBarcode]);
      const existing = queryToArray(existingStmt);

      if (existing.length > 0) {
        return res.status(400).json({ error: 'Barcode is already assigned to another product' });
      }
    }

    db.run('INSERT INTO products (name, purchase_price, sale_price, barcode) VALUES (?, ?, ?, ?)',
      [name, parseFloat(purchase_price), parseFloat(sale_price), normalizedBarcode || null]);

    // Get the inserted product
    const stmt = db.prepare('SELECT * FROM products ORDER BY id DESC LIMIT 1');
    const products = queryToArray(stmt);

    saveDatabase();
    res.json(products[0]);
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ error: error.message });
  }
});

app.delete('/products/:id', (req, res) => {
  const { id } = req.params;
  try {
    // Check if product exists and has zero stock
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    stmt.bind([parseInt(id)]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = products[0];
    if (product.stock_quantity !== 0) {
      return res.status(400).json({ error: 'Cannot delete product with non-zero stock quantity' });
    }

    // Delete the product
    db.run('DELETE FROM products WHERE id = ?', [parseInt(id)]);

    saveDatabase();
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ error: error.message });
  }
});

// Stock movements
app.post('/products/:id/delivery', (req, res) => {
  const { id } = req.params;
  const { qty, note, created_by, payment_method } = req.body;
  try {
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    stmt.bind([parseInt(id)]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = products[0];
    const totalCost = parseInt(qty) * product.purchase_price;

    db.run('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?',
      [parseInt(qty), parseInt(id)]);

    db.run('INSERT INTO stock_movements (product_id, type, qty, created_by, note) VALUES (?, ?, ?, ?, ?)',
      [parseInt(id), 'delivery', parseInt(qty), created_by, note]);

    // Record the expense if paid from bank
    if (payment_method === 'bank') {
      db.run('INSERT INTO expenses (product_id, qty, cost, payment_method, type, created_by, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [parseInt(id), parseInt(qty), totalCost, payment_method, 'delivery', created_by, note]);
    }

    saveDatabase();
    res.json({ message: 'Delivery processed' });
  } catch (error) {
    console.error('Error processing delivery:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/products/:id/correction', (req, res) => {
  const { id } = req.params;
  const { qty, note, created_by } = req.body;
  try {
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    stmt.bind([parseInt(id)]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    db.run('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?',
      [parseInt(qty), parseInt(id)]);

    db.run('INSERT INTO stock_movements (product_id, type, qty, created_by, note) VALUES (?, ?, ?, ?, ?)',
      [parseInt(id), 'correction', parseInt(qty), created_by, note]);

    saveDatabase();
    res.json({ message: 'Correction processed' });
  } catch (error) {
    console.error('Error processing correction:', error);
    res.status(500).json({ error: error.message });
  }
});

// Sales
app.post('/sales', (req, res) => {
  const { product_id, qty, price, sold_to } = req.body;
  try {
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    stmt.bind([parseInt(product_id)]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = products[0];
    if (product.stock_quantity < qty) {
      return res.status(400).json({ error: 'Insufficient stock' });
    }

    db.run('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?',
      [parseInt(qty), parseInt(product_id)]);

    db.run('INSERT INTO stock_movements (product_id, type, qty, created_by, note) VALUES (?, ?, ?, ?, ?)',
      [parseInt(product_id), 'sale', -parseInt(qty), 'system', `Sold to ${sold_to}`]);

    db.run('INSERT INTO sales (product_id, qty, price, sold_to) VALUES (?, ?, ?, ?)',
      [parseInt(product_id), parseInt(qty), parseFloat(price), sold_to]);

    saveDatabase();
    res.json({ message: 'Sale processed' });
  } catch (error) {
    console.error('Error processing sale:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/stock-movements', (req, res) => {
  try {
    const stmt = db.prepare(`
      SELECT sm.*, p.name as product_name
      FROM stock_movements sm
      JOIN products p ON sm.product_id = p.id
      ORDER BY sm.created_at DESC
    `);
    const movements = queryToArray(stmt);
    res.json(movements);
  } catch (error) {
    console.error('Error fetching stock movements:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/sales', (req, res) => {
  try {
    const stmt = db.prepare(`
      SELECT s.*, p.name as product_name, p.purchase_price
      FROM sales s
      JOIN products p ON s.product_id = p.id
      ORDER BY s.created_at DESC
    `);
    const sales = queryToArray(stmt);
    res.json(sales);
  } catch (error) {
    console.error('Error fetching sales:', error);
    res.status(500).json({ error: error.message });
  }
});

// Admin snacks
app.post('/admin-snacks', (req, res) => {
  const { person_name, product_id, quantity } = req.body;
  try {
    const qty = parseInt(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer' });
    }

    // Get product to get purchase price
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    stmt.bind([parseInt(product_id)]);
    const products = queryToArray(stmt);

    if (!products || products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const product = products[0];
    if (product.stock_quantity < qty) {
      return res.status(400).json({ error: 'Insufficient stock for admin snack' });
    }

    const purchase_price = product.purchase_price;
    const totalCost = qty * purchase_price;

    db.run('INSERT INTO admin_snacks (person_name, product_id, quantity, purchase_price, paid) VALUES (?, ?, ?, ?, 0)',
      [person_name, parseInt(product_id), qty, parseFloat(purchase_price)]);

    // Decrement product stock
    db.run('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?',
      [qty, parseInt(product_id)]);

    db.run('INSERT INTO stock_movements (product_id, type, qty, created_by, note) VALUES (?, ?, ?, ?, ?)',
      [parseInt(product_id), 'admin_snack', -qty, person_name, `Admin snack consumption by ${person_name}`]);

    db.run('INSERT INTO sales (product_id, qty, price, sold_to) VALUES (?, ?, ?, ?)',
      [parseInt(product_id), qty, parseFloat(purchase_price), person_name]);

    saveDatabase();
    res.json({ message: 'Snack consumption recorded', totalCost, purchase_price });
  } catch (error) {
    console.error('Error recording admin snack:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/admin-snacks', (req, res) => {
  try {
    const stmt = db.prepare(`
      SELECT *, p.name as product_name
      FROM admin_snacks a
      JOIN products p ON a.product_id = p.id
      WHERE a.paid = 0
      ORDER BY a.person_name, a.created_at DESC
    `);
    const consumption = queryToArray(stmt);
    res.json(consumption);
  } catch (error) {
    console.error('Error fetching admin snacks:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/admin-snacks/history/:person', (req, res) => {
  const { person } = req.params;
  try {
    const stmt = db.prepare(`
      SELECT *, p.name as product_name
      FROM admin_snacks a
      JOIN products p ON a.product_id = p.id
      WHERE a.person_name = ?
      ORDER BY a.created_at DESC
    `);
    stmt.bind([person]);
    const history = queryToArray(stmt);
    res.json(history);
  } catch (error) {
    console.error('Error fetching person history:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/admin-snacks/:id/pay', (req, res) => {
  const { id } = req.params;
  try {
    const now = new Date().toISOString();
    db.run('UPDATE admin_snacks SET paid = 1, paid_at = ? WHERE id = ?',
      [now, parseInt(id)]);

    saveDatabase();
    res.json({ message: 'Payment recorded' });
  } catch (error) {
    console.error('Error recording payment:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/admin-snacks/pay/person/:name', (req, res) => {
  const { name } = req.params;
  try {
    if (!name) {
      return res.status(400).json({ error: 'Person name is required' });
    }

    const now = new Date().toISOString();
    db.run('UPDATE admin_snacks SET paid = 1, paid_at = ? WHERE person_name = ? AND paid = 0',
      [now, name]);
    saveDatabase();
    res.json({ message: 'All payments for ' + name + ' recorded' });
  } catch (error) {
    console.error('Error recording payments:', error);
    res.status(500).json({ error: error.message });
  }
});

// Expenses
app.get('/expenses', (req, res) => {
  try {
    const stmt = db.prepare(`
      SELECT e.*, p.name as product_name
      FROM expenses e
      JOIN products p ON e.product_id = p.id
      ORDER BY e.created_at DESC
    `);
    const expenses = queryToArray(stmt);
    res.json(expenses);
  } catch (error) {
    console.error('Error fetching expenses:', error);
    res.status(500).json({ error: error.message });
  }
});

// Customer routes
app.use('/customer', customerRoutes);

// Integrations
app.get('/integrations/fakturoid/ping', async (req, res) => {
  try {
    const result = await fakturoidService.validateConnection();
    res.json(result);
  } catch (error) {
    const statusCode = error.response?.status || 500;
    res.status(statusCode).json({
      ok: false,
      authMode: fakturoidService.getAuthMode(),
      error: error.response?.data || error.message
    });
  }
});

// Start server
initDatabase().then(() => {
  db = getDb();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}).catch(error => {
  console.error('Failed to initialize database:', error);
  process.exit(1);
});