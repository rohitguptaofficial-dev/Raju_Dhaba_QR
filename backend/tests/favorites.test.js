const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/raju_dhaba_favorites_test';
process.env.JWT_SECRET = 'favorites-test-secret-please-change';
process.env.CLIENT_ORIGIN = '';

const app = require('../server');
const Admin = require('../models/Admin');
const Menu = require('../models/Menu');
const Favorite = require('../models/Favorite');

let server;
let baseUrl;
let token;
let ids;

describe('favorites end-to-end', () => {
  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([
      Admin.deleteMany({}),
      Menu.deleteMany({}),
      Favorite.deleteMany({})
    ]);

    const admin = await Admin.create({
      name: 'Favorites Test Admin',
      email: 'favorites-test@example.com',
      password: await bcrypt.hash('secret123', 10)
    });
    token = jwt.sign({ id: admin._id.toString() }, process.env.JWT_SECRET);

    const [chicken, dal, naan] = await Menu.create([
      { name: 'Butter Chicken', category: 'Mains', description: 'Favorites test main', price: 200, image: '/butter-chicken.png', available: true },
      { name: 'Dal Makhani', category: 'Mains', description: 'Favorites test dal', price: 120, image: '/dal.png', available: true },
      { name: 'Naan', category: 'Breads', description: 'Favorites test bread', price: 30, image: '/naan.png', available: false }
    ]);
    ids = {
      chicken: chicken._id.toString(),
      dal: dal._id.toString(),
      naan: naan._id.toString()
    };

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

  test('validates phone and menu item when adding a favorite', async () => {
    const badPhone = await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '12345', menuItem: ids.chicken })
    });
    assert.equal(badPhone.status, 400);
    assert.match((await badPhone.json()).message, /mobile number/i);

    const badItem = await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', menuItem: 'not-an-id' })
    });
    assert.equal(badItem.status, 400);

    const unavailable = await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', menuItem: ids.naan })
    });
    assert.equal(unavailable.status, 400);
    assert.match((await unavailable.json()).message, /unavailable/i);
  });

  test('adds favorites to MongoDB idempotently and returns them by phone', async () => {
    const first = await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+91 98765 43210', menuItem: ids.chicken })
    });
    assert.equal(first.status, 201);
    const firstBody = await first.json();
    assert.equal(firstBody.menuItem, ids.chicken);
    assert.equal(firstBody.name, 'Butter Chicken');

    const duplicate = await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', menuItem: ids.chicken })
    });
    assert.equal(duplicate.status, 201);

    await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', menuItem: ids.dal })
    });

    const saved = await Favorite.countDocuments({ phone: '9876543210' });
    assert.equal(saved, 2);

    const response = await fetch(`${baseUrl}/api/favorites?phone=9876543210`);
    assert.equal(response.status, 200);
    const items = await response.json();
    assert.equal(items.length, 2);
    assert.equal(items[0].menuItem, ids.dal);
    assert.ok(items.every((item) => item.phone === undefined));
    assert.equal(typeof items[0].createdAt, 'string');

    const other = await fetch(`${baseUrl}/api/favorites?phone=9123456780`);
    assert.deepEqual(await other.json(), []);

    const invalid = await fetch(`${baseUrl}/api/favorites?phone=12345`);
    assert.equal(invalid.status, 400);
  });

  test('removes favorites by phone and menu item idempotently', async () => {
    const response = await fetch(`${baseUrl}/api/favorites/${ids.dal}?phone=9876543210`, {
      method: 'DELETE'
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).success, true);

    const repeat = await fetch(`${baseUrl}/api/favorites/${ids.dal}?phone=9876543210`, {
      method: 'DELETE'
    });
    assert.equal(repeat.status, 200);

    const remaining = await fetch(`${baseUrl}/api/favorites?phone=9876543210`);
    const items = await remaining.json();
    assert.equal(items.length, 1);
    assert.equal(items[0].menuItem, ids.chicken);
  });

  test('admin favorite summary requires auth and counts dishes across customers', async () => {
    const anonymous = await fetch(`${baseUrl}/api/admin/favorites`);
    assert.equal(anonymous.status, 401);

    await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9123456780', menuItem: ids.chicken })
    });
    await fetch(`${baseUrl}/api/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9123456780', menuItem: ids.dal })
    });

    const response = await fetch(`${baseUrl}/api/admin/favorites`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 200);
    const body = await response.json();

    assert.equal(body.totalFavorites, 3);
    assert.equal(body.items.length, 2);
    assert.equal(body.items[0].menuItem, ids.chicken);
    assert.equal(body.items[0].name, 'Butter Chicken');
    assert.equal(body.items[0].favoriteCount, 2);
    assert.equal(body.items[1].name, 'Dal Makhani');
    assert.equal(body.items[1].favoriteCount, 1);
    assert.ok(typeof body.items[0].latestAt === 'string');
  });
});
