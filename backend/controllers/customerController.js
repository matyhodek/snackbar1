const dbModule = require('../db/database');
const fakturoidService = require('../services/fakturoidService');
const bankService = require('../services/bankService');
const qrService = require('../services/qrService');

function buildVariableSymbol(invoiceId) {
  // 10-digit numeric VS: YYMMDD + zero-padded 4-digit invoice id.
  // This stays within Fakturoid's limit while being harder to guess than a plain invoice number.
  const now = new Date();
  const year = String(now.getFullYear()).slice(-2);
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const suffix = String(invoiceId).padStart(4, '0').slice(-4);
  return `${year}${month}${day}${suffix}`;
}

function resolvePrivateNote(privateNote) {
  return String(privateNote || process.env.FAKTUROID_DEFAULT_PRIVATE_NOTE || 'Matyas Hodek 1/2, Matej Vrbas 1/2').trim();
}

class CustomerController {
  // Get all available products for customers
  async getProducts(req, res) {
    try {
      const db = dbModule.getDb();
      const stmt = db.prepare(`
        SELECT id, name, sale_price as price, stock_quantity, barcode
        FROM products
        WHERE stock_quantity > 0
        ORDER BY name
      `);
      const products = dbModule.queryToArray(stmt);
      res.json(products);
    } catch (error) {
      console.error('Error fetching products:', error);
      res.status(500).json({ error: 'Failed to fetch products' });
    }
  }

  // Create a new basket for a customer
  async createBasket(req, res) {
    try {
      const db = dbModule.getDb();
      const { customerName, customerEmail } = req.body;

      db.run(`
        INSERT INTO baskets (customer_name, customer_email, created_at)
        VALUES (?, ?, datetime('now'))
      `, [customerName, customerEmail]);

      // Get the inserted basket
      const stmt = db.prepare('SELECT * FROM baskets ORDER BY id DESC LIMIT 1');
      const baskets = dbModule.queryToArray(stmt);

      res.json({ basketId: baskets[0].id });
    } catch (error) {
      console.error('Error creating basket:', error);
      res.status(500).json({ error: 'Failed to create basket' });
    }
  }

  // Add item to basket
  async addToBasket(req, res) {
    try {
      const db = dbModule.getDb();
      const { basketId, productId, quantity } = req.body;

      // Check if product exists and has enough stock
      const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
      stmt.bind([parseInt(productId)]);
      const products = dbModule.queryToArray(stmt);
      if (!products || products.length === 0) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const product = products[0];
      if (product.stock_quantity < quantity) {
        return res.status(400).json({ error: 'Insufficient stock' });
      }

      const salePrice = product.sale_price ?? product.price;

      // Check if item already in basket
      const basketStmt = db.prepare(`
        SELECT * FROM basket_items
        WHERE basket_id = ? AND product_id = ?
      `);
      basketStmt.bind([parseInt(basketId), parseInt(productId)]);
      const existingItems = dbModule.queryToArray(basketStmt);

      if (existingItems.length > 0) {
        // Update quantity
        db.run(`
          UPDATE basket_items
          SET quantity = quantity + ?
          WHERE basket_id = ? AND product_id = ?
        `, [parseInt(quantity), parseInt(basketId), parseInt(productId)]);
      } else {
        // Add new item
        db.run(`
          INSERT INTO basket_items (basket_id, product_id, quantity, price)
          VALUES (?, ?, ?, ?)
        `, [parseInt(basketId), parseInt(productId), parseInt(quantity), parseFloat(salePrice)]);
      }

      res.json({ message: 'Item added to basket' });
    } catch (error) {
      console.error('Error adding to basket:', error);
      res.status(500).json({ error: 'Failed to add item to basket' });
    }
  }

  // Get basket contents
  async getBasket(req, res) {
    try {
      const db = dbModule.getDb();
      const { basketId } = req.params;

      const stmt = db.prepare(`
        SELECT bi.*, p.name, p.sale_price as current_price
        FROM basket_items bi
        JOIN products p ON bi.product_id = p.id
        WHERE bi.basket_id = ?
      `);
      stmt.bind([parseInt(basketId)]);
      const items = dbModule.queryToArray(stmt);

      const total = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);

      res.json({ items, total });
    } catch (error) {
      console.error('Error fetching basket:', error);
      res.status(500).json({ error: 'Failed to fetch basket' });
    }
  }

  // Remove item from basket
  async removeFromBasket(req, res) {
    try {
      const db = dbModule.getDb();
      const { basketId, productId } = req.body;

      db.run(`
        DELETE FROM basket_items
        WHERE basket_id = ? AND product_id = ?
      `, [parseInt(basketId), parseInt(productId)]);

      res.json({ message: 'Item removed from basket' });
    } catch (error) {
      console.error('Error removing from basket:', error);
      res.status(500).json({ error: 'Failed to remove item from basket' });
    }
  }

  // Create invoice from basket
  async createInvoice(req, res) {
    try {
      const db = dbModule.getDb();
      const { basketId, privateNote } = req.body;
      const resolvedPrivateNote = resolvePrivateNote(privateNote);

      // Get basket and items
      const basketStmt = db.prepare('SELECT * FROM baskets WHERE id = ?');
      basketStmt.bind([parseInt(basketId)]);
      const baskets = dbModule.queryToArray(basketStmt);
      if (!baskets || baskets.length === 0) {
        return res.status(404).json({ error: 'Basket not found' });
      }

      const basket = baskets[0];

      const itemsStmt = db.prepare(`
        SELECT bi.*, p.name
        FROM basket_items bi
        JOIN products p ON bi.product_id = p.id
        WHERE bi.basket_id = ?
      `);
      itemsStmt.bind([parseInt(basketId)]);
      const items = dbModule.queryToArray(itemsStmt);

      if (items.length === 0) {
        return res.status(400).json({ error: 'Basket is empty' });
      }

      const total = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);

      // Create local invoice first so we have a stable ID for the variable symbol.
      db.run(`
        INSERT INTO invoices (basket_id, fakturoid_id, total_amount, status, created_at)
        VALUES (?, ?, ?, 'pending', datetime('now'))
      `, [parseInt(basketId), null, parseFloat(total)]);

      const invoiceStmt = db.prepare('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
      const invoices = dbModule.queryToArray(invoiceStmt);
      const invoiceId = invoices[0].id;
      const variableSymbol = buildVariableSymbol(invoiceId);

      db.run(`
        UPDATE invoices
        SET variable_symbol = ?, private_note = ?
        WHERE id = ?
      `, [variableSymbol, resolvedPrivateNote, parseInt(invoiceId)]);

      dbModule.saveDatabase();

      // Prefer the official subject name in Fakturoid for invoice recipient
      const preferredSubject = process.env.PREFERRED_SUBJECT_NAME || 'Snackbar zákazník';

      const fakturoidInvoice = await fakturoidService.createInvoice({
        customerName: preferredSubject,
        customerEmail: basket.customer_email,
        basketId,
        variable_symbol: variableSymbol,
        private_note: resolvedPrivateNote,
        items: items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price
        })),
        total
      });

      db.run(`
        UPDATE invoices
        SET fakturoid_id = ?
        WHERE id = ?
      `, [fakturoidInvoice.id, parseInt(invoiceId)]);

        // Record sales record with variable symbol for later reconciliation
        db.run(`
          INSERT INTO sales_records (invoice_id, fakturoid_id, variable_symbol, total_amount, created_at)
          VALUES (?, ?, ?, ?, datetime('now'))
        `, [parseInt(invoiceId), fakturoidInvoice.id, variableSymbol, parseFloat(total)]);

      // Save invoice items
      for (const item of items) {
        db.run(`
          INSERT INTO invoice_items (invoice_id, product_id, product_name, quantity, price)
          VALUES (?, ?, ?, ?, ?)
        `, [
          parseInt(invoiceId),
          parseInt(item.product_id),
          item.name,
          parseInt(item.quantity),
          parseFloat(item.price)
        ]);
      }

      dbModule.saveDatabase();

      // Generate QR code
      const qrPayment = await qrService.generatePaymentQR({
        amount: total,
        variableSymbol,
        note: 'SNACKBAR'
      });

      dbModule.saveDatabase();

      res.json({
        invoiceId,
        fakturoidId: fakturoidInvoice.id,
        variableSymbol,
        total,
        qrPayment,
        status: 'pending'
      });
    } catch (error) {
      console.error('Error creating invoice:', error);
      res.status(500).json({ error: 'Failed to create invoice' });
    }
  }

  // Check payment status
  async checkPayment(req, res) {
    try {
      const db = dbModule.getDb();
      const { invoiceId } = req.params;

      const stmt = db.prepare('SELECT * FROM invoices WHERE id = ?');
      stmt.bind([parseInt(invoiceId)]);
      const invoices = dbModule.queryToArray(stmt);
      if (!invoices || invoices.length === 0) {
        return res.status(404).json({ error: 'Invoice not found' });
      }

      const invoice = invoices[0];

      // Check payment status via bank API
      const paymentStatus = await bankService.checkPayment(invoiceId, invoice.total_amount);

      if (paymentStatus.paid) {
        // Update invoice status
        db.run(`
          UPDATE invoices
          SET status = 'paid', paid_at = datetime('now')
          WHERE id = ?
        `, [parseInt(invoiceId)]);

        // Update stock quantities
        const itemsStmt = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?');
        itemsStmt.bind([parseInt(invoiceId)]);
        const items = dbModule.queryToArray(itemsStmt);
        for (const item of items) {
          db.run(`
            UPDATE products
            SET stock_quantity = stock_quantity - ?
            WHERE id = ?
          `, [parseInt(item.quantity), parseInt(item.product_id)]);
        }

        // Mark as paid in Fakturoid
        await fakturoidService.markAsPaid(invoice.fakturoid_id);
      }

      res.json({
        invoiceId,
        paid: paymentStatus.paid,
        status: paymentStatus.paid ? 'paid' : 'pending'
      });
    } catch (error) {
      console.error('Error checking payment:', error);
      res.status(500).json({ error: 'Failed to check payment' });
    }
  }

  // Generate direct payment QR for ZAPLATIT scanner command
  async getDirectPaymentQR(req, res) {
    try {
      const db = dbModule.getDb();
      const { items, privateNote } = req.body;
      const resolvedPrivateNote = resolvePrivateNote(privateNote);

      if (!items || items.length === 0) {
        return res.status(400).json({ error: 'No items provided' });
      }

      // Create basket (anonymous)
      db.run(`
        INSERT INTO baskets (customer_name, customer_email, created_at)
        VALUES (?, ?, datetime('now'))
      `, ['Snackbar zákazník', 'customer@snackbar.local']);

      const basketStmt = db.prepare('SELECT * FROM baskets ORDER BY id DESC LIMIT 1');
      const baskets = dbModule.queryToArray(basketStmt);
      const basketId = baskets[0].id;

      // Add items to basket
      for (const item of items) {
        db.run(`
          INSERT INTO basket_items (basket_id, product_id, quantity, price)
          VALUES (?, ?, ?, ?)
        `, [parseInt(basketId), parseInt(item.id), parseInt(item.quantity), parseFloat(item.price || item.sale_price || 0)]);
      }

      // Create invoice with variable symbol
      const total = items.reduce((sum, item) => sum + ((item.quantity || 1) * (item.price || item.sale_price || 0)), 0);

      db.run(`
        INSERT INTO invoices (basket_id, fakturoid_id, total_amount, status, created_at)
        VALUES (?, ?, ?, 'pending', datetime('now'))
      `, [parseInt(basketId), null, parseFloat(total)]);

      const invoiceStmt = db.prepare('SELECT * FROM invoices ORDER BY id DESC LIMIT 1');
      const invoices = dbModule.queryToArray(invoiceStmt);
      const invoiceId = invoices[0].id;
      const variableSymbol = buildVariableSymbol(invoiceId);

      db.run(`
        UPDATE invoices
        SET variable_symbol = ?
        WHERE id = ?
      `, [variableSymbol, parseInt(invoiceId)]);

      // Persist the invoice note locally so it always appears in Fakturoid and the DB.
      db.run(`
        UPDATE invoices
        SET private_note = ?
        WHERE id = ?
      `, [resolvedPrivateNote, parseInt(invoiceId)]);

      // Save invoice items
      for (const item of items) {
        db.run(`
          INSERT INTO invoice_items (invoice_id, product_id, product_name, quantity, price)
          VALUES (?, ?, ?, ?, ?)
        `, [
          parseInt(invoiceId),
          parseInt(item.id),
          item.name,
          parseInt(item.quantity || 1),
          parseFloat(item.price || item.sale_price || 0)
        ]);
      }

      // Create invoice in Fakturoid
      const fakturoidInvoice = await fakturoidService.createInvoice({
        customerName: 'Snackbar zákazník',
        customerEmail: 'customer@snackbar.local',
        basketId,
        variable_symbol: variableSymbol,
        private_note: resolvedPrivateNote,
        items: items.map(item => ({
          name: item.name,
          quantity: item.quantity || 1,
          price: item.price || item.sale_price || 0
        })),
        total
      });

      db.run(`
        UPDATE invoices
        SET fakturoid_id = ?
        WHERE id = ?
      `, [fakturoidInvoice.id, parseInt(invoiceId)]);

      // Record sales record with variable symbol for later reconciliation
      db.run(`
        INSERT INTO sales_records (invoice_id, fakturoid_id, variable_symbol, total_amount, created_at)
        VALUES (?, ?, ?, ?, datetime('now'))
      `, [parseInt(invoiceId), fakturoidInvoice.id, variableSymbol, parseFloat(total)]);

      dbModule.saveDatabase();

      // Generate QR code with variable symbol
      const qrPayment = await qrService.generatePaymentQR({
        amount: total,
        variableSymbol,
        note: 'SNACKBAR'
      });

      res.json({
        invoiceId,
        fakturoidId: fakturoidInvoice.id,
        variableSymbol,
        total,
        qrPayment,
        status: 'pending'
      });
    } catch (error) {
      console.error('Error generating direct payment QR:', error);
      res.status(500).json({ error: 'Failed to generate payment QR' });
    }
  }
}

module.exports = new CustomerController();