const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_order_history_test';
process.env.JWT_SECRET = 'order-history-test-secret-please-change';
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
let customerOrderIds = [];

const placeOrder = async (tableNumber, customerPhone) => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableNumber,
      customerName: 'History Customer',
      customerPhone,
      items: [{ menuItem: menuId, quantity: 1 }]
    })
  });

  assert.equal(response.status, 201);
  return response.json();
};

describe('order history end-to-end', () => {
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
      name: 'History Test Admin',
      email: 'history-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    await Table.create([
      { tableNumber: 101, qrCode: 'history-test-table-101', isActive: true },
      { tableNumber: 102, qrCode: 'history-test-table-102', isActive: true }
    ]);
    const menuItem = await Menu.create({
      name: 'History Test Meal',
      category: 'Test Meals',
      description: 'Order history integration test meal',
      price: 140,
      image: '/history-test-meal.png',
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

  test('saves every placed order in MongoDB', async () => {
    const first = await placeOrder(101, '9876543210');
    const second = await placeOrder(102, '9876543210');
    const other = await placeOrder(101, '9123456789');

    customerOrderIds = [first.order._id, second.order._id, other.order._id];
    assert.equal(await Order.countDocuments({}), 3);
    assert.equal(await Invoice.countDocuments({}), 3);
    assert.ok(other.whatsappUrl);
  });

  test('customer retrieves all own orders with safe history fields', async () => {
    const response = await fetch(`${baseUrl}/api/orders/history?phone=${encodeURIComponent('+91 98765 43210')}`);
    assert.equal(response.status, 200);

    const orders = await response.json();
    assert.equal(orders.length, 2);
    assert.deepEqual(
      orders.map((order) => order._id),
      [customerOrderIds[1], customerOrderIds[0]]
    );

    for (const order of orders) {
      assert.ok(order.orderId);
      assert.ok(order.invoiceNumber);
      assert.ok(order.createdAt);
      assert.ok(order.tableNumber);
      assert.ok(order.items.length);
      assert.equal(order.totalAmount, 140);
      assert.equal(order.status, 'Pending');
      assert.equal(order.customerPhone, undefined);
    }
  });

  test('customer history supports table and status filters', async () => {
    const byTable = await fetch(`${baseUrl}/api/orders/history?phone=9876543210&tableNumber=101`);
    assert.equal(byTable.status, 200);
    const tableOrders = await byTable.json();
    assert.equal(tableOrders.length, 1);
    assert.equal(tableOrders[0].tableNumber, 101);

    const invalidPhone = await fetch(`${baseUrl}/api/orders/history?phone=12345`);
    assert.equal(invalidPhone.status, 400);

    const invalidStatus = await fetch(`${baseUrl}/api/orders/history?phone=9876543210&status=Delivered`);
    assert.equal(invalidStatus.status, 400);
  });

  test('admin can filter stored orders by date range', async () => {
    await Order.create([
      {
        tableNumber: 101,
        customerName: 'January Customer',
        customerPhone: '9876543210',
        items: [{ menuItem: menuId, name: 'History Test Meal', price: 140, quantity: 1, lineTotal: 140 }],
        totalAmount: 140,
        status: 'Completed',
        createdAt: new Date('2026-01-05T10:00:00.000Z')
      },
      {
        tableNumber: 101,
        customerName: 'February Customer',
        customerPhone: '9876543210',
        items: [{ menuItem: menuId, name: 'History Test Meal', price: 140, quantity: 1, lineTotal: 140 }],
        totalAmount: 140,
        status: 'Completed',
        createdAt: new Date('2026-02-10T10:00:00.000Z')
      }
    ]);

    const response = await fetch(
      `${baseUrl}/api/orders?from=2026-01-01&to=2026-01-31`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(response.status, 200);
    const orders = await response.json();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].customerName, 'January Customer');

    const invalidDate = await fetch(
      `${baseUrl}/api/orders?from=2026-13-99`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(invalidDate.status, 400);
  });
});
