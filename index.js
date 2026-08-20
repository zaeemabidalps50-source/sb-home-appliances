const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const verifyAdmin = (req, res, next) => {
  if (req.headers['x-admin-auth'] === 'zaeem2711') {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized Access' });
  }
};

// Customer endpoints
app.get('/api/store', async (req, res) => {
  try {
    const settings = await pool.query('SELECT * FROM settings WHERE id = 1');
    const products = await pool.query('SELECT * FROM products ORDER BY id DESC');
    res.json({
      settings: settings.rows[0] || { banner_text: 'Season coming soon!', cover_image: '' },
      products: products.rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  const { productId, name, phone, address, method } = req.body;
  try {
    const productRes = await pool.query('SELECT * FROM products WHERE id = $1', [productId]);
    if (productRes.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    
    const product = productRes.rows[0];
    if (product.stock <= 0) return res.status(400).json({ error: 'Out of stock' });

    await pool.query('UPDATE products SET stock = stock - 1 WHERE id = $1', [productId]);

    const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    const orderRes = await pool.query(
      `INSERT INTO orders (order_id, customer_name, phone, address, payment_method, product_name, total_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [orderId, name, phone, address, method, product.name, product.price]
    );

    res.json({ success: true, order: orderRes.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders/track/:orderId', async (req, res) => {
  try {
    const result = await pool.query('SELECT order_id, status, is_paid, product_name, total_price FROM orders WHERE order_id = $1', [req.params.orderId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin endpoints
app.get('/api/admin/orders', verifyAdmin, async (req, res) => {
  try {
    const orders = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(orders.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/products', verifyAdmin, async (req, res) => {
  const { name, price, stock, image } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO products (name, price, stock, image_url) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, price, stock, image]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/settings', verifyAdmin, async (req, res) => {
  const { banner, cover } = req.body;
  try {
    await pool.query('UPDATE settings SET banner_text = $1, cover_image = $2 WHERE id = 1', [banner, cover]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/admin/orders/:id', verifyAdmin, async (req, res) => {
  const { status, is_paid } = req.body;
  try {
    if (status !== undefined) await pool.query('UPDATE orders SET status = $1 WHERE id = $2', [status, req.params.id]);
    if (is_paid !== undefined) await pool.query('UPDATE orders SET is_paid = $1 WHERE id = $2', [is_paid, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/orders/:id', verifyAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM orders WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = app;