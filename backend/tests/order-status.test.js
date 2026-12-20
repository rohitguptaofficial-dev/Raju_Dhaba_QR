const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_order_status_test';
process.env.JWT_SECRET = 'order-status-test-secret-please-change';
process.env.RESTAURANT_NAME = 'Raju Dhaba';
process.env.WHATSAPP_NUMBER = '919999999999';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Admin = require('../models/Admin');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const Table = require('../models/Table');
const Invoice = require('../models/Invoice');

let server;
let baseUrl;
let token;
let menuId;
let orderId;

const placeOrder = async (tableNumber, phone) => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableNumber,
      customerName: 'Status Test Customer',
      customerPhone: phone,
      items: [{ menuItem: menuId, quantity: 1 }]
    })
  });

  assert.equal(response.status, 201);
  return response.json();
};

const updateStatus = async (id, status) => {
  const response = await fetch(`${baseUrl}/api/orders/${id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ status })
  });

  return { status: response.status, body: await response.json() };
};

describe('order status notifications', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([
      Admin.deleteMany({}),
      Menu.deleteMany({}),
      Order.deleteMany({}),
      Table.deleteMany({}),
      Invoice.deleteMany({})
    ]);

    const admin = await Admin.create({
      name: 'Status Test Admin',
      email: 'status-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    await Table.create({ tableNumber: 91, qrCode: 'status-test-table-91', isActive: true });
    const menuItem = await Menu.create({
      name: 'Status Test Meal',
      category: 'Test Meals',
      description: 'Order status integration test meal',
      price: 120,
      image: '/status-test-meal.png',
      available: true
    });
    menuId = menuItem._id.toString();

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

  test('places order with Pending history and unchanged WhatsApp response', async () => {
    const body = await placeOrder(91, '9876543210');
    orderId = body.order._id;

    assert.equal(body.order.status, 'Pending');
    assert.equal(body.order.statusHistory.length, 1);
    assert.equal(body.order.statusHistory[0].status, 'Pending');
    assert.ok(Number.isFinite(Date.parse(body.order.statusHistory[0].changedAt)));
    assert.match(body.whatsappUrl, /^https:\/\/wa\.me\/\d+\?text=/);
  });

  test('public status endpoint returns tracker data without customer PII', async () => {
    const response = await fetch(`${baseUrl}/api/orders/${orderId}/status`);
    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.orderId, orderId);
    assert.equal(body.status, 'Pending');
    assert.equal(body.tableNumber, 91);
    assert.equal(body.isLive, true);
    assert.ok(body.statusMessage);
    assert.equal(body.customerName, undefined);
    assert.equal(body.customerPhone, undefined);
    assert.equal(body.totalAmount, undefined);
    assert.equal(body.items, undefined);
  });

  test('admin follows Pending to Preparing to Ready to Completed with timestamps', async () => {
    const invalid = await updateStatus(orderId, 'Ready');
    assert.equal(invalid.status, 400);
    assert.match(invalid.body.message, /Cannot change status/);

    for (const status of ['Preparing', 'Ready', 'Completed']) {
      const result = await updateStatus(orderId, status);
      assert.equal(result.status, 200, result.body.message);
      assert.equal(result.body.status, status);
      assert.ok(Number.isFinite(Date.parse(result.body.statusChangedAt)));
    }

    const saved = await Order.findById(orderId);
    assert.equal(saved.status, 'Completed');
    assert.deepEqual(
      saved.statusHistory.map((entry) => entry.status),
      ['Pending', 'Preparing', 'Ready', 'Completed']
    );
    for (const entry of saved.statusHistory) {
      assert.ok(entry.changedAt instanceof Date);
    }

    const invoice = await Invoice.findOne({ order: orderId });
    assert.equal(invoice.status, 'Completed');

    const publicStatus = await fetch(`${baseUrl}/api/orders/${orderId}/status`);
    const tracker = await publicStatus.json();
    assert.equal(tracker.status, 'Completed');
    assert.equal(tracker.isLive, false);
  });

  test('terminal and unknown transitions are rejected without changing history', async () => {
    const terminal = await updateStatus(orderId, 'Preparing');
    assert.equal(terminal.status, 400);

    const unknown = await updateStatus(orderId, 'Delivered');
    assert.equal(unknown.status, 400);

    const saved = await Order.findById(orderId);
    assert.equal(saved.status, 'Completed');
    assert.equal(saved.statusHistory.length, 4);
  });
});
