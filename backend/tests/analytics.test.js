const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_analytics_test';
process.env.JWT_SECRET = 'analytics-test-secret-please-change';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Admin = require('../models/Admin');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const Table = require('../models/Table');

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgoAt = (days) => new Date(Date.now() - days * DAY_MS);
const inputDate = (date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const value = (type) => parts.find((part) => part.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
};

let server;
let baseUrl;
let token;
let ids;

describe('sales analytics end-to-end', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([
      Admin.deleteMany({}),
      Menu.deleteMany({}),
      Order.deleteMany({}),
      Table.deleteMany({})
    ]);

    const admin = await Admin.create({
      name: 'Analytics Test Admin',
      email: 'analytics-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    await Table.create({ tableNumber: 91, qrCode: 'analytics-test-table-91', isActive: true });
    const [chicken, dal, naan] = await Menu.create([
      { name: 'Butter Chicken', category: 'Mains', description: 'Analytics test main', price: 200, image: '/butter-chicken.png', available: true },
      { name: 'Dal Makhani', category: 'Mains', description: 'Analytics test dal', price: 120, image: '/dal.png', available: true },
      { name: 'Naan', category: 'Breads', description: 'Analytics test bread', price: 30, image: '/naan.png', available: true }
    ]);
    ids = {
      chicken: chicken._id.toString(),
      dal: dal._id.toString(),
      naan: naan._id.toString()
    };

    const order = (days, items, total, status = 'Completed') => ({
      tableNumber: 91,
      customerName: 'Analytics Guest',
      customerPhone: '9876543210',
      items,
      totalAmount: total,
      status,
      invoiceNumber: `RD-TEST-${days}-${total}-${status}`,
      createdAt: daysAgoAt(days)
    });

    await Order.create([
      order(0, [
        { menuItem: ids.chicken, name: 'Butter Chicken', price: 200, quantity: 2, category: 'Mains' },
        { menuItem: ids.naan, name: 'Naan', price: 30, quantity: 2, category: 'Breads' }
      ], 460),
      order(1, [
        { menuItem: ids.chicken, name: 'Butter Chicken', price: 200, quantity: 1, category: 'Mains' },
        { menuItem: ids.dal, name: 'Dal Makhani', price: 120, quantity: 1, category: 'Mains' }
      ], 320, 'Pending'),
      order(3, [{ menuItem: ids.dal, name: 'Dal Makhani', price: 120, quantity: 3, category: 'Mains' }], 360),
      order(10, [{ menuItem: ids.chicken, name: 'Butter Chicken', price: 200, quantity: 5, category: 'Mains' }], 1000),
      order(40, [{ menuItem: ids.naan, name: 'Naan', price: 30, quantity: 10, category: 'Breads' }], 300),
      order(0, [{ menuItem: ids.chicken, name: 'Butter Chicken', price: 200, quantity: 1, category: 'Mains' }], 200, 'Cancelled')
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

  test('admin analytics requires authentication and validates filters', async () => {
    const anonymous = await fetch(`${baseUrl}/api/admin/analytics`);
    assert.equal(anonymous.status, 401);

    const invalid = await fetch(`${baseUrl}/api/admin/analytics?preset=nope`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(invalid.status, 400);
    assert.match((await invalid.json()).message, /preset/);

    const invalidGroup = await fetch(`${baseUrl}/api/admin/analytics?group=year`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(invalidGroup.status, 400);
  });

  test('daily analytics returns totals, order counts and dish-wise sales', async () => {
    const response = await fetch(`${baseUrl}/api/admin/analytics?preset=7d&group=day`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 200);
    const body = await response.json();

    assert.equal(body.range.preset, '7d');
    assert.equal(body.range.group, 'day');
    assert.equal(body.summary.totalSales, 1140);
    assert.equal(body.summary.totalOrders, 3);
    assert.equal(body.summary.itemsSold, 9);
    assert.equal(body.summary.averageOrderValue, 380);
    assert.equal(body.summary.cancelledOrders, 1);
    assert.equal(body.points.length, 7);
    assert.equal(body.points.reduce((sum, point) => sum + point.sales, 0), 1140);
    assert.equal(body.points.reduce((sum, point) => sum + point.orders, 0), 3);

    assert.equal(body.topDishes[0].name, 'Dal Makhani');
    assert.equal(body.topDishes[0].quantity, 4);
    assert.equal(body.topDishes[0].revenue, 480);
    assert.equal(body.topDishes[0].orders, 2);
    assert.equal(body.topDishes[0].menuItem, ids.dal);
    const chicken = body.topDishes.find((dish) => dish.name === 'Butter Chicken');
    assert.equal(chicken.quantity, 3);
    assert.equal(chicken.revenue, 600);
    assert.ok(body.topDishes.every((dish) => typeof dish.name === 'string'));
  });

  test('weekly and monthly grouping aggregate the same orders', async () => {
    const weekly = await fetch(`${baseUrl}/api/admin/analytics?preset=7d&group=week`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then((response) => response.json());
    assert.ok(weekly.points.length >= 1 && weekly.points.length <= 2);
    assert.equal(weekly.points.reduce((sum, point) => sum + point.sales, 0), 1140);
    assert.equal(weekly.points.reduce((sum, point) => sum + point.orders, 0), 3);
    assert.ok(weekly.points.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.key)));

    const monthly = await fetch(`${baseUrl}/api/admin/analytics?preset=30d&group=month`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then((response) => response.json());
    assert.equal(monthly.summary.totalSales, 2140);
    assert.equal(monthly.summary.totalOrders, 4);
    assert.ok(monthly.points.length >= 1 && monthly.points.length <= 2);
    assert.equal(monthly.points.reduce((sum, point) => sum + point.sales, 0), 2140);
  });

  test('custom date filters limit analytics to the selected days', async () => {
    const today = inputDate(new Date());
    const response = await fetch(
      `${baseUrl}/api/admin/analytics?preset=custom&group=day&from=${today}&to=${today}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.points.length, 1);
    assert.equal(body.summary.totalSales, 460);
    assert.equal(body.summary.totalOrders, 1);
    assert.equal(body.summary.itemsSold, 4);

    const invalid = await fetch(
      `${baseUrl}/api/admin/analytics?preset=custom&from=${today}&to=2020-01-01`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(invalid.status, 400);
  });

  test('public popular dishes come from real orders and hide customer details', async () => {
    const response = await fetch(`${baseUrl}/api/analytics/popular?days=30&limit=2`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.range.days, 30);
    assert.equal(body.dishes.length, 2);
    assert.equal(body.dishes[0].name, 'Butter Chicken');
    assert.equal(body.dishes[0].quantity, 8);
    assert.equal(body.dishes[0].orders, 3);
    assert.equal(body.dishes[1].name, 'Dal Makhani');
    const raw = JSON.stringify(body);
    assert.ok(!raw.includes('Analytics Guest'));
    assert.ok(!raw.includes('9876543210'));

    const invalid = await fetch(`${baseUrl}/api/analytics/popular?limit=99`);
    assert.equal(invalid.status, 400);
  });

  test('placed orders persist item snapshots and feed analytics', async () => {
    const response = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: 91,
        customerName: 'New Analytics Guest',
        customerPhone: '9876543211',
        items: [{ menuItem: ids.naan, quantity: 4 }]
      })
    });
    assert.equal(response.status, 201);
    const placed = await response.json();
    assert.equal(placed.order.totalAmount, 120);

    const saved = await Order.findById(placed.order._id);
    assert.equal(saved.items[0].name, 'Naan');
    assert.equal(saved.items[0].category, 'Breads');
    assert.equal(saved.items[0].lineTotal, 120);
    assert.ok(saved.createdAt instanceof Date);

    const analytics = await fetch(`${baseUrl}/api/admin/analytics?preset=today&group=day`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then((result) => result.json());
    assert.equal(analytics.summary.totalSales, 580);
    assert.equal(analytics.summary.totalOrders, 2);

    const popular = await fetch(`${baseUrl}/api/analytics/popular?days=30&limit=5`)
      .then((result) => result.json());
    const naan = popular.dishes.find((dish) => dish.name === 'Naan');
    assert.equal(naan.quantity, 6);
  });
});
