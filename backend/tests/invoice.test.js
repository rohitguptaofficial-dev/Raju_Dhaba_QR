const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_invoice_test';
process.env.JWT_SECRET = 'invoice-test-secret-please-change';
process.env.RESTAURANT_NAME = 'Raju Dhaba';
process.env.WHATSAPP_NUMBER = '919999999999';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Admin = require('../models/Admin');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const Table = require('../models/Table');
const Invoice = require('../models/Invoice');
const { buildInvoiceHtml, buildInvoiceData } = require('../utils/invoice');

let server;
let baseUrl;
let token;
let menuId;
let placedOrder;

describe('digital invoice end-to-end', () => {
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
      name: 'Invoice Test Admin',
      email: 'invoice-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    await Table.create({ tableNumber: 77, qrCode: 'invoice-test-table-77', isActive: true });
    const menuItem = await Menu.create({
      name: 'Test Thali',
      category: 'Test Meals',
      description: 'Invoice integration test meal',
      price: 150,
      image: '/test-thali.png',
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

  test('places order, saves order and invoice in MongoDB, keeps WhatsApp response', async () => {
    const response = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: 77,
        customerName: 'Rahul Test',
        customerPhone: '9876543210',
        items: [{ menuItem: menuId, quantity: 2 }]
      })
    });

    assert.equal(response.status, 201);
    const body = await response.json();
    placedOrder = body.order;

    assert.match(body.whatsappUrl, /^https:\/\/wa\.me\/\d+\?text=/);
    assert.match(decodeURIComponent(body.whatsappUrl), /TOTAL: Rs\. 300/);
    assert.equal(body.order.totalAmount, 300);
    assert.equal(body.order.items.length, 1);
    assert.equal(body.order.items[0].name, 'Test Thali');
    assert.match(body.order.invoiceNumber, /^RD-\d{8}-[A-Z0-9]{5}$/);

    const savedOrder = await Order.findById(body.order._id);
    assert.ok(savedOrder, 'order must be persisted');
    assert.equal(savedOrder.customerPhone, '9876543210');

    const savedInvoice = await Invoice.findOne({ order: savedOrder._id });
    assert.ok(savedInvoice, 'invoice must be persisted');
    assert.equal(savedInvoice.invoiceNumber, savedOrder.invoiceNumber);
    assert.equal(savedInvoice.restaurantName, 'Raju Dhaba');
    assert.equal(savedInvoice.totalAmount, 300);
    assert.equal(savedInvoice.items[0].quantity, 2);
    assert.equal(body.invoice.invoiceNumber, savedInvoice.invoiceNumber);
  });

  test('admin can list invoices and fetch one by id or order id', async () => {
    const headers = { Authorization: `Bearer ${token}` };

    const listResponse = await fetch(`${baseUrl}/api/invoices`, { headers });
    assert.equal(listResponse.status, 200);
    const list = await listResponse.json();
    assert.equal(list.length, 1);
    assert.equal(list[0].invoiceNumber, placedOrder.invoiceNumber);
    assert.equal(list[0].orderId, placedOrder._id);

    const byId = await fetch(`${baseUrl}/api/invoices/${placedOrder._id}`, { headers });
    assert.equal(byId.status, 200);
    const detail = await byId.json();
    assert.equal(detail.customerPhone, '9876543210');
    assert.equal(detail.items[0].price * detail.items[0].quantity, 300);

    const filtered = await fetch(`${baseUrl}/api/invoices?tableNumber=77&status=Pending`, { headers });
    assert.equal(filtered.status, 200);
    assert.equal((await filtered.json()).length, 1);

    const noMatch = await fetch(`${baseUrl}/api/invoices?tableNumber=999`, { headers });
    assert.equal(noMatch.status, 200);
    assert.equal((await noMatch.json()).length, 0);
  });

  test('lists legacy orders alongside saved invoices without creating new data', async () => {
    const legacyOrder = await Order.create({
      tableNumber: 78,
      customerName: 'Legacy Customer',
      customerPhone: '9123456789',
      items: [{ menuItem: menuId, name: 'Legacy Meal', price: 80, quantity: 2 }],
      totalAmount: 160,
      status: 'Completed',
      createdAt: new Date('2025-01-01T10:00:00.000Z')
    });

    const headers = { Authorization: `Bearer ${token}` };

    const listResponse = await fetch(`${baseUrl}/api/invoices`, { headers });
    assert.equal(listResponse.status, 200);
    const list = await listResponse.json();
    assert.equal(list.length, 2);

    const legacy = list.find((row) => row.customerName === 'Legacy Customer');
    assert.ok(legacy, 'legacy order must appear in the invoice list');
    assert.equal(legacy.orderId, legacyOrder._id.toString());
    assert.equal(legacy.tableNumber, 78);
    assert.equal(legacy.status, 'Completed');
    assert.equal(legacy.items[0].name, 'Legacy Meal');
    assert.equal(legacy.items[0].quantity, 2);
    assert.equal(legacy.totalAmount, 160);
    assert.equal(legacy.invoiceNumber, `RD-${legacyOrder._id.toString().slice(-8).toUpperCase()}`);

    const tableFiltered = await fetch(`${baseUrl}/api/invoices?tableNumber=78`, { headers });
    assert.equal((await tableFiltered.json()).length, 1);

    const statusFiltered = await fetch(`${baseUrl}/api/invoices?status=Completed`, { headers });
    assert.equal((await statusFiltered.json()).length, 1);

    const searchFiltered = await fetch(`${baseUrl}/api/invoices?q=Legacy`, { headers });
    assert.equal((await searchFiltered.json()).length, 1);

    const orderIdFiltered = await fetch(
      `${baseUrl}/api/invoices?q=${legacyOrder._id}`,
      { headers }
    );
    const orderIdRows = await orderIdFiltered.json();
    assert.equal(orderIdRows.length, 1);
    assert.equal(orderIdRows[0].orderId, legacyOrder._id.toString());

    const htmlResponse = await fetch(
      `${baseUrl}/api/invoices/${legacyOrder._id}/html`,
      { headers }
    );
    assert.equal(htmlResponse.status, 200);
    const html = await htmlResponse.text();
    for (const expected of ['Legacy Customer', 'Legacy Meal', '78', 'Rs. 160', 'Completed']) {
      assert.ok(html.includes(expected), `legacy invoice HTML must contain ${expected}`);
    }

    assert.equal(
      await Invoice.countDocuments({ order: legacyOrder._id }),
      0,
      'viewing a legacy invoice must not mutate stored data'
    );
  });

  test('admin can view and download a printable invoice with all bill fields', async () => {
    const headers = { Authorization: `Bearer ${token}` };

    const viewResponse = await fetch(`${baseUrl}/api/invoices/${placedOrder._id}/html`, { headers });
    assert.equal(viewResponse.status, 200);
    assert.match(viewResponse.headers.get('content-type'), /text\/html/);
    assert.match(viewResponse.headers.get('content-disposition'), /inline/);
    const html = await viewResponse.text();

    for (const expected of [
      'Raju Dhaba',
      placedOrder.invoiceNumber,
      placedOrder._id,
      '77',
      'Rahul Test',
      '9876543210',
      'Test Thali',
      'Rs. 300'
    ]) {
      assert.ok(html.includes(expected), `invoice HTML must contain ${expected}`);
    }

    const downloadResponse = await fetch(`${baseUrl}/api/invoices/${placedOrder._id}/download`, { headers });
    assert.equal(downloadResponse.status, 200);
    assert.match(downloadResponse.headers.get('content-disposition'), /attachment; filename="RD-/);
    assert.equal(await downloadResponse.text(), html);
  });

  test('invoice endpoints require admin authentication', async () => {
    const response = await fetch(`${baseUrl}/api/invoices`);
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.success, false);
  });

  test('invoice builder escapes HTML and formats amounts', () => {
    const data = buildInvoiceData({
      _id: '123456789012345678901234',
      invoiceNumber: 'RD-20260101-ABCDE',
      tableNumber: 4,
      customerName: '<script>alert(1)</script>',
      customerPhone: '9876543210',
      items: [{ name: 'A & B', price: 12.5, quantity: 2 }],
      totalAmount: 25
    });
    const html = buildInvoiceHtml(data);

    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(html.includes('A &amp; B'));
    assert.ok(html.includes('Rs. 12.5'));
    assert.ok(html.includes('Rs. 25'));
  });
});
