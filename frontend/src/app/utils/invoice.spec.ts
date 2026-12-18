import { InvoiceRecord } from '../models/invoice.model';
import { Order } from '../models/order.model';
import { buildInvoiceHtml } from './invoice';

describe('invoice html', () => {
  const order: Order = {
    _id: '665544332211009988776655',
    invoiceNumber: 'RD-20261218-ABC12',
    tableNumber: 7,
    customerName: 'Amit & <Family>',
    customerPhone: '9876543210',
    items: [
      { menuItem: '111111111111111111111111', name: 'Paneer <Special>', price: 180, quantity: 2 },
      { menuItem: '222222222222222222222222', name: 'Dal Makhani', price: 120, quantity: 1 }
    ],
    totalAmount: 480,
    status: 'Pending',
    createdAt: '2026-12-18T10:00:00.000Z'
  };

  it('contains restaurant, order, table, customer, items, prices and total', () => {
    const html = buildInvoiceHtml(order);

    expect(html).toContain('Raju Dhaba');
    expect(html).toContain('RD-20261218-ABC12');
    expect(html).toContain(order._id);
    expect(html).toContain('Table: <strong>7</strong>');
    expect(html).toContain('9876543210');
    expect(html).toContain('Paneer &lt;Special&gt;');
    expect(html).toContain('Rs. 180');
    expect(html).toContain('Rs. 120');
    expect(html).toContain('Rs. 480');
  });

  it('escapes untrusted customer and item names', () => {
    const html = buildInvoiceHtml(order);

    expect(html).not.toContain('<Family>');
    expect(html).not.toContain('<Special>');
    expect(html).toContain('Amit &amp; &lt;Family&gt;');
  });

  it('falls back to a short order id when invoice number is missing', () => {
    const html = buildInvoiceHtml({ ...order, invoiceNumber: undefined });

    expect(html).toContain('RD-88776655');
  });

  it('renders saved invoice records with order id, issue date and status', () => {
    const record: InvoiceRecord = {
      _id: '665544332211009988776655',
      invoiceNumber: 'RD-20250101-LEGACY',
      orderId: '998877665544332211000011',
      restaurantName: 'Raju Dhaba',
      tableNumber: 12,
      customerName: 'Legacy Customer',
      customerPhone: '9123456789',
      items: [{ name: 'Legacy Meal', price: 80, quantity: 2 }],
      totalAmount: 160,
      status: 'Completed',
      issuedAt: '2025-01-01T10:00:00.000Z'
    };

    const html = buildInvoiceHtml(record);

    expect(html).toContain('RD-20250101-LEGACY');
    expect(html).toContain('998877665544332211000011');
    expect(html).toContain('Legacy Customer');
    expect(html).toContain('Table: <strong>12</strong>');
    expect(html).toContain('Legacy Meal');
    expect(html).toContain('Rs. 160');
    expect(html).toContain('Completed');
    expect(html).toContain('2025');
  });
});
