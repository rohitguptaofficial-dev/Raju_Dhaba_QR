const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_whatsapp_confirmation_test';
process.env.JWT_SECRET = 'whatsapp-confirmation-test-secret-please-change';
process.env.RESTAURANT_NAME = 'Raju Dhaba';
process.env.WHATSAPP_NUMBER = '919999999999';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const Table = require('../models/Table');
const Invoice = require('../models/Invoice');

let server;
let baseUrl;
let menuId;
let orderId;

const placeOrder = async () => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableNumber: 71,
      customerName: 'WhatsApp Customer',
      customerPhone: '9876543210',
      items: [{ menuItem: menuId, quantity: 1 }]
    })
  });

  assert.equal(response.status, 201);
  return response.json();
};

const postWhatsapp = async (path, phone) => {
  const response = await fetch(`${baseUrl}/api/orders/${orderId}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone })
  });

  return { status: response.status, body: await response.json() };
};

describe('whatsapp order confirmation', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([
      Menu.deleteMany({}),
      Order.deleteMany({}),
      Table.deleteMany({}),
      Invoice.deleteMany({})
    ]);

    await Table.create({ tableNumber: 71, qrCode: 'whatsapp-test-table-71', isActive: true });
    const menuItem = await Menu.create({
      name: 'WhatsApp Test Meal',
      category: 'Test Meals',
      description: 'WhatsApp confirmation integration test meal',
      price: 150,
      image: '/whatsapp-test-meal.png',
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

  test('new orders start with pending WhatsApp confirmation', async () => {
    const body = await placeOrder();
    orderId = body.order._id;

    assert.equal(body.order.whatsappStatus, 'Pending');
    assert.equal(body.order.whatsappConfirmed, false);
    assert.equal(body.order.whatsappSentAt, null);
    assert.equal(body.order.whatsappConfirmedAt, null);
    assert.match(body.whatsappUrl, /^https:\/\/wa\.me\/\d+\?text=/);
  });

  test('public status exposes confirmation state without customer PII', async () => {
    const response = await fetch(`${baseUrl}/api/orders/${orderId}/status`);
    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.whatsappStatus, 'Pending');
    assert.equal(body.whatsappConfirmed, false);
    assert.equal(body.isWhatsappConfirmed, false);
    assert.equal(body.customerName, undefined);
    assert.equal(body.customerPhone, undefined);
  });

  test('confirmation endpoints reject a mismatched mobile number', async () => {
    const sent = await postWhatsapp('/whatsapp-sent', '9123456789');
    assert.equal(sent.status, 403);
    assert.match(sent.body.message, /does not match/i);

    const confirmed = await postWhatsapp('/whatsapp-confirm', '12345');
    assert.equal(confirmed.status, 400);
    assert.match(confirmed.body.message, /valid mobile number/i);
  });

  test('marking the message sent stores its timestamp without confirming', async () => {
    const sent = await postWhatsapp('/whatsapp-sent', '+91 98765 43210');
    assert.equal(sent.status, 200);
    assert.equal(sent.body.whatsappStatus, 'Sent');
    assert.equal(sent.body.whatsappConfirmed, false);
    assert.equal(sent.body.isWhatsappConfirmed, false);
    assert.ok(Number.isFinite(Date.parse(sent.body.whatsappSentAt)));
    assert.equal(sent.body.whatsappConfirmedAt, null);

    const saved = await Order.findById(orderId);
    assert.equal(saved.whatsappStatus, 'Sent');
    assert.equal(saved.whatsappConfirmed, false);
    assert.ok(saved.whatsappSentAt instanceof Date);
    assert.equal(saved.whatsappConfirmedAt, null);
  });

  test('POST /api/orders/:id/whatsapp-confirm returns 200, persists whatsappConfirmed + timestamp and is idempotent', async () => {
    const confirmed = await postWhatsapp('/whatsapp-confirm', '9876543210');
    assert.notEqual(confirmed.status, 404);
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.whatsappStatus, 'Confirmed');
    assert.equal(confirmed.body.whatsappConfirmed, true);
    assert.equal(confirmed.body.isWhatsappConfirmed, true);
    assert.ok(Number.isFinite(Date.parse(confirmed.body.whatsappSentAt)));
    assert.ok(Number.isFinite(Date.parse(confirmed.body.whatsappConfirmedAt)));

    const repeated = await postWhatsapp('/whatsapp-confirm', '9876543210');
    assert.equal(repeated.status, 200);
    assert.equal(repeated.body.whatsappStatus, 'Confirmed');
    assert.equal(repeated.body.whatsappConfirmed, true);
    assert.equal(repeated.body.whatsappConfirmedAt, confirmed.body.whatsappConfirmedAt);

    const saved = await Order.findById(orderId);
    assert.equal(saved.whatsappStatus, 'Confirmed');
    assert.equal(saved.whatsappConfirmed, true);
    assert.ok(saved.whatsappSentAt instanceof Date);
    assert.ok(saved.whatsappConfirmedAt instanceof Date);
  });

  test('customer history includes WhatsApp confirmation state', async () => {
    const response = await fetch(`${baseUrl}/api/orders/history?phone=9876543210`);
    assert.equal(response.status, 200);

    const orders = await response.json();
    const order = orders.find((row) => row._id === orderId);
    assert.ok(order);
    assert.equal(order.whatsappStatus, 'Confirmed');
    assert.equal(order.whatsappConfirmed, true);
    assert.equal(order.isWhatsappConfirmed, true);
    assert.ok(Number.isFinite(Date.parse(order.whatsappConfirmedAt)));
    assert.equal(order.customerPhone, undefined);
  });
});
