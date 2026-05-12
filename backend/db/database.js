const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'snackbar.db');
let db = null;
let initPromise = null;

function queryToArray(stmt) {
  const result = [];
  while (stmt.step()) {
    result.push(stmt.getAsObject());
  }
  stmt.free();
  return result;
}

function saveDatabase() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  }
}

function ensureSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      stock_quantity INTEGER DEFAULT 0,
      barcode TEXT,
      purchase_price REAL NOT NULL,
      sale_price REAL NOT NULL
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      qty INTEGER NOT NULL,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      note TEXT,
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      qty INTEGER NOT NULL,
      price REAL NOT NULL,
      sold_to TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admin_snacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_name TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      purchase_price REAL NOT NULL,
      paid INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      paid_at DATETIME,
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      qty INTEGER NOT NULL,
      cost REAL NOT NULL,
      payment_method TEXT NOT NULL,
      type TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      note TEXT,
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS baskets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      customer_email TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS basket_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      basket_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (basket_id) REFERENCES baskets (id),
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      basket_id INTEGER NOT NULL,
      fakturoid_id INTEGER,
      total_amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      variable_symbol TEXT,
      qr_code_data TEXT,
      payment_reference TEXT,
      transaction_id TEXT,
      fio_reference TEXT,
      raw_bank_payload TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      paid_at DATETIME,
      FOREIGN KEY (basket_id) REFERENCES baskets (id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      tax_rate REAL,
      metadata TEXT,
      FOREIGN KEY (invoice_id) REFERENCES invoices (id),
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
  `);

  // Forward-compatible migration for older existing DB files.
  const invoicesColumnsStmt = db.prepare(`PRAGMA table_info(invoices)`);
  const invoicesColumns = queryToArray(invoicesColumnsStmt).map((column) => column.name);
  const addInvoiceColumnIfMissing = (name, typeSql) => {
    if (!invoicesColumns.includes(name)) {
      db.run(`ALTER TABLE invoices ADD COLUMN ${name} ${typeSql}`);
    }
  };

  addInvoiceColumnIfMissing('variable_symbol', 'TEXT');
  addInvoiceColumnIfMissing('private_note', 'TEXT');
  addInvoiceColumnIfMissing('qr_code_data', 'TEXT');
  addInvoiceColumnIfMissing('payment_reference', 'TEXT');
  addInvoiceColumnIfMissing('transaction_id', 'TEXT');
  addInvoiceColumnIfMissing('fio_reference', 'TEXT');
  addInvoiceColumnIfMissing('raw_bank_payload', 'TEXT');

  const invoiceItemsColumnsStmt = db.prepare(`PRAGMA table_info(invoice_items)`);
  const invoiceItemsColumns = queryToArray(invoiceItemsColumnsStmt).map((column) => column.name);
  const addInvoiceItemsColumnIfMissing = (name, typeSql) => {
    if (!invoiceItemsColumns.includes(name)) {
      db.run(`ALTER TABLE invoice_items ADD COLUMN ${name} ${typeSql}`);
    }
  };

  addInvoiceItemsColumnIfMissing('product_name', 'TEXT');
  addInvoiceItemsColumnIfMissing('tax_rate', 'REAL');
  addInvoiceItemsColumnIfMissing('metadata', 'TEXT');

  db.run(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_unique
    ON products(barcode)
    WHERE barcode IS NOT NULL AND barcode <> ''
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_stock_movements_product_id
    ON stock_movements(product_id)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at
    ON stock_movements(created_at)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_invoices_status
    ON invoices(status)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_invoices_variable_symbol
    ON invoices(variable_symbol)
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sales_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      fakturoid_id INTEGER,
      variable_symbol TEXT,
      total_amount REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (invoice_id) REFERENCES invoices (id)
    );
  `);
}

async function initDatabase() {
  if (db) {
    return db;
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const SQL = await initSqlJs();

    try {
      if (fs.existsSync(DB_PATH)) {
        const buffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(buffer);
      } else {
        db = new SQL.Database();
      }
    } catch (error) {
      db = new SQL.Database();
    }

    ensureSchema();

    try {
      db.run('PRAGMA journal_mode = WAL');
    } catch (error) {
      console.log('WAL mode not supported, using default journal mode');
    }

    saveDatabase();
    return db;
  })();

  return initPromise;
}

function getDb() {
  if (!db) {
    throw new Error('Database has not been initialized yet');
  }

  return db;
}

module.exports = {
  initDatabase,
  getDb,
  saveDatabase,
  queryToArray,
  DB_PATH,
};