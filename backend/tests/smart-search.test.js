const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_smart_search_test';
process.env.JWT_SECRET = 'smart-search-test-secret-please-change';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Admin = require('../models/Admin');
const Menu = require('../models/Menu');
const Order = require('../models/Order');

let server;
let baseUrl;
let token;
let ids;

describe('smart search end-to-end', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([Admin.deleteMany({}), Menu.deleteMany({}), Order.deleteMany({})]);

    const admin = await Admin.create({
      name: 'Smart Search Admin',
      email: 'smart-search-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    const [butter, dal, naan, paneer] = await Menu.create([
      { name: 'Butter Chicken', category: 'Mains', description: 'Creamy tomato gravy', price: 200, image: '/butter.png', available: true },
      { name: 'Dal Makhani', category: 'Mains', description: 'Slow cooked lentils', price: 120, image: '/dal.png', available: true },
      { name: 'Naan', category: 'Breads', description: 'Tandoori flatbread', price: 30, image: '/naan.png', available: true },
      { name: 'Paneer Tikka', category: 'Starters', description: 'Grilled paneer cubes', price: 250, image: '/paneer.png', available: false }
    ]);

    ids = {
      butter: butter._id.toString(),
      dal: dal._id.toString(),
      naan: naan._id.toString(),
      paneer: paneer._id.toString()
    };

    const item = (menuItem, name, category, price, quantity = 1) => ({
      menuItem,
      name,
      category,
      price,
      quantity,
      lineTotal: price * quantity
    });

    await Order.create([
      {
        invoiceNumber: 'RD-SMART-1',
        tableNumber: 4,
        customerName: 'Asha',
        customerPhone: '9876543210',
        items: [item(ids.butter, 'Butter Chicken', 'Mains', 200), item(ids.naan, 'Naan', 'Breads', 30)],
        totalAmount: 230,
        status: 'Completed',
        statusHistory: [{ status: 'Completed', changedAt: new Date() }]
      },
      {
        invoiceNumber: 'RD-SMART-2',
        tableNumber: 5,
        customerName: 'Ravi',
        customerPhone: '9123456780',
        items: [item(ids.dal, 'Dal Makhani', 'Mains', 120, 2)],
        totalAmount: 240,
        status: 'Pending',
        statusHistory: [{ status: 'Pending', changedAt: new Date() }]
      },
      {
        invoiceNumber: 'RD-SMART-3',
        tableNumber: 6,
        customerName: 'Meera',
        customerPhone: '9012345678',
        items: [item(ids.paneer, 'Paneer Tikka', 'Starters', 250)],
        totalAmount: 250,
        status: 'Ready',
        statusHistory: [{ status: 'Ready', changedAt: new Date() }]
      }
    ]);

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  const get = async (path, authenticated = false) => {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: authenticated ? { Authorization: `Bearer ${token}` } : {}
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  test('menu search filters by name, category and price range in MongoDB', async () => {
    const byName = await get('/api/menu?q=butter');
    assert.equal(byName.length, 1);
    assert.equal(byName[0].menuItem, undefined);
    assert.equal(byName[0].name, 'Butter Chicken');

    const byCategory = await get('/api/menu?category=mains');
    assert.equal(byCategory.length, 2);
    assert.ok(byCategory.every((item) => item.category === 'Mains'));

    const byPrice = await get('/api/menu?minPrice=100&maxPrice=200');
    assert.deepEqual(byPrice.map((item) => item.name).sort(), ['Butter Chicken', 'Dal Makhani']);

    const combined = await get('/api/menu?q=dal&category=Mains&minPrice=100&maxPrice=130');
    assert.equal(combined.length, 1);
    assert.equal(combined[0].name, 'Dal Makhani');

    const available = await get('/api/menu?availableOnly=true');
    assert.equal(available.length, 3);
    assert.ok(available.every((item) => item.available === true));
  });

  test('menu categories come from MongoDB menu data', async () => {
    const categories = await get('/api/menu/categories');
    assert.deepEqual(categories, ['Breads', 'Mains', 'Starters']);
  });

  test('menu search rejects invalid price ranges', async () => {
    const invalid = await fetch(`${baseUrl}/api/menu?minPrice=abc`);
    assert.equal(invalid.status, 400);
    assert.match((await invalid.json()).message, /minPrice/i);

    const reversed = await fetch(`${baseUrl}/api/menu?minPrice=300&maxPrice=100`);
    assert.equal(reversed.status, 400);
    assert.match((await reversed.json()).message, /cannot be greater/i);
  });

  test('admin order search filters saved orders by dish category and price', async () => {
    const byCategory = await get('/api/orders?category=Mains', true);
    assert.equal(byCategory.length, 2);
    assert.ok(byCategory.every((order) => order.items.some((item) => item.category === 'Mains')));

    const byPrice = await get('/api/orders?minPrice=100&maxPrice=200', true);
    assert.equal(byPrice.length, 2);
    assert.ok(byPrice.every((order) => order.items.some((item) => item.price >= 100 && item.price <= 200)));

    const combined = await get('/api/orders?category=Mains&minPrice=100&maxPrice=150', true);
    assert.equal(combined.length, 1);
    assert.equal(combined[0].customerName, 'Ravi');

    const byDishName = await get('/api/orders?q=Butter', true);
    assert.equal(byDishName.length, 1);
    assert.equal(byDishName[0].customerName, 'Asha');

    const byInvoice = await get('/api/orders?q=RD-SMART-2', true);
    assert.equal(byInvoice.length, 1);
    assert.equal(byInvoice[0].customerName, 'Ravi');

    const orderCategories = await get('/api/orders/categories', true);
    assert.deepEqual(orderCategories, ['Breads', 'Mains', 'Starters']);

    const unauthorized = await fetch(`${baseUrl}/api/orders/categories`);
    assert.equal(unauthorized.status, 401);

    const invalid = await fetch(`${baseUrl}/api/orders?maxPrice=-5`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(invalid.status, 400);
  });
});
