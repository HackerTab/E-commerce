const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { User, Product, Order } = require('./models');
require('dns').setServers(['8.8.8.8', '1.1.1.1']);

const { MONGODB_URI, JWT_SECRET, PORT = 5000 } = process.env;
if (!MONGODB_URI || !JWT_SECRET) throw new Error('Set MONGODB_URI and JWT_SECRET');

const app = express();
app.use(express.json());
const fail = (res, code, error) => res.status(code).json({ error });

const auth = async (req, res, next) => {
  try {
    const { id } = jwt.verify((req.headers.authorization || '').slice(7), JWT_SECRET);
    req.user = await User.findById(id);
  } catch {}
  req.user ? next() : fail(res, 401, 'Please log in');
};
const admin = (req, res, next) => req.user.isAdmin ? next() : fail(res, 403, 'Admins only');
const session = user => ({
  token: jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '7d' }),
  email: user.email,
  isAdmin: user.isAdmin
});

app.post('/api/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 8)
    return fail(res, 400, 'Enter a valid email and a password of 8+ characters');
  if (await User.exists({ email: email.toLowerCase() })) return fail(res, 409, 'Email already registered');
  res.json(session(await User.create({ email, password: await bcrypt.hash(password, 10) })));
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user || !(await bcrypt.compare(String(password), user.password)))
    return fail(res, 401, 'Wrong email or password');
  res.json(session(user));
});

app.get('/api/products', async (req, res) => {
  const q = String(req.query.q || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  res.json(await Product.find({ name: new RegExp(q, 'i') }));
});
app.post('/api/products', auth, admin, async (req, res) => res.json(await Product.create(req.body)));
app.put('/api/products/:id', auth, admin, async (req, res) =>
  res.json(await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })));
app.delete('/api/products/:id', auth, admin, async (req, res) =>
  res.json(await Product.findByIdAndDelete(req.params.id)));

// Prices and stock always come from the database, never from the browser
app.post('/api/orders', auth, async (req, res) => {
  const { items, address } = req.body || {};
  if (!Array.isArray(items) || !items.length || typeof address !== 'string' || !address.trim())
    return fail(res, 400, 'Cart and address are required');

  const taken = [];
  const restore = () => Promise.all(taken.map(t => Product.updateOne({ _id: t.id }, { $inc: { stock: t.qty } })));
  try {
    for (const { id, qty } of items) {
      if (!mongoose.isValidObjectId(id) || !Number.isInteger(qty) || qty < 1) throw new Error('Invalid cart');
      const p = await Product.findOneAndUpdate({ _id: id, stock: { $gte: qty } }, { $inc: { stock: -qty } });
      if (!p) throw new Error('An item is out of stock');
      taken.push({ id, qty, name: p.name, price: p.price });
    }
    const total = taken.reduce((s, t) => s + t.price * t.qty, 0);
    res.json(await Order.create({ user: req.user._id, items: taken, total, address }));
  } catch (e) {
    await restore();
    fail(res, 400, e.message);
  }
});
app.get('/api/orders', auth, async (req, res) =>
  res.json(await Order.find({ user: req.user._id }).sort('-createdAt')));

app.use('/api', (req, res) => fail(res, 404, 'Not found'));
const build = path.join(__dirname, 'client', 'build');
app.use(express.static(build));
app.use((req, res) => res.sendFile(path.join(build, 'index.html')));
app.use((err, req, res, next) => { console.error(err); fail(res, 400, 'Request failed'); });

mongoose.connect(MONGODB_URI).then(() => app.listen(PORT, () => console.log(`Running on ${PORT}`)));
