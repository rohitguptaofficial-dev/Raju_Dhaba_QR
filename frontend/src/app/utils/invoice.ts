import type { InvoiceRecord } from '../models/invoice.model';
import type { Order } from '../models/order.model';

export type InvoiceSource = Order | InvoiceRecord;

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const money = (value: unknown) =>
  `Rs. ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const normalize = (source: InvoiceSource) => {
  const isRecord = 'orderId' in source;
  const orderId = isRecord ? source.orderId : String(source._id || '');
  const issuedAt = isRecord ? source.issuedAt : source.createdAt;

  return {
    invoiceNumber: source.invoiceNumber || `RD-${orderId.slice(-8).toUpperCase()}`,
    orderId,
    restaurantName: isRecord ? source.restaurantName : 'Raju Dhaba',
    tableNumber: source.tableNumber,
    customerName: source.customerName,
    customerPhone: source.customerPhone,
    items: source.items || [],
    totalAmount: source.totalAmount,
    status: source.status || 'Pending',
    issuedAt: issuedAt ? new Date(issuedAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')
  };
};

export function buildInvoiceHtml(source: InvoiceSource): string {
  const invoice = normalize(source);
  const itemCount = invoice.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const rows = invoice.items
    .map(
      (item, i) => `<tr>
        <td class="num muted">${i + 1}</td>
        <td class="item-name">${esc(item.name)}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${esc(money(item.price))}</td>
        <td class="num strong">${esc(money(item.price * item.quantity))}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Invoice ${esc(invoice.invoiceNumber)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px 20px; background: #f4efe9; color: #2b1a12; font-family: "Segoe UI", Arial, Helvetica, sans-serif; font-size: 14px; }
    .sheet { max-width: 820px; margin: 0 auto; background: #fffdfa; border: 1px solid #e6d5c4; border-radius: 18px; box-shadow: 0 14px 32px rgba(60,35,18,.1); overflow: hidden; }
    .topline { height: 5px; background: linear-gradient(90deg, #d46a2f, #8a3a1f, #d46a2f); }
    .toolbar { display: flex; justify-content: flex-end; padding: 14px 28px 0; }
    .toolbar button { padding: 8px 14px; border: 1px solid #8a3a1f; border-radius: 9px; background: #8a3a1f; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
    .content { padding: 22px 28px 28px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; padding-bottom: 16px; border-bottom: 2px solid #ead7c5; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 13px; background: linear-gradient(135deg, #d46a2f, #8a3a1f); color: #fff; font-family: Georgia, serif; font-size: 18px; font-weight: 700; }
    .brand h1 { margin: 0; font-family: Georgia, "Times New Roman", serif; font-size: 25px; color: #8a3a1f; }
    .brand p { margin: 3px 0 0; color: #7a6252; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
    .meta { text-align: right; font-size: 12px; line-height: 1.7; color: #6f5a49; }
    .meta strong { color: #4a2a18; }
    .status { display: inline-block; margin-top: 5px; padding: 3px 10px; border-radius: 999px; background: #e7f3e7; color: #2f6a35; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; }
    .cards { display: flex; gap: 12px; flex-wrap: wrap; margin: 18px 0; }
    .card { flex: 1 1 220px; padding: 12px 14px; border: 1px solid #ead7c5; border-radius: 12px; background: #fff9f3; line-height: 1.65; }
    .label { display: block; color: #7a6252; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: .1em; }
    .card strong { color: #4a2a18; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 13px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid #ede0d4; text-align: left; vertical-align: top; }
    th { background: #fbefe3; color: #6f4a33; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: #9a8676; }
    .strong { font-weight: 800; color: #4a2a18; }
    .item-name { font-weight: 700; color: #3d291c; }
    .summary { display: flex; justify-content: flex-end; margin-top: 16px; }
    .summary-box { width: min(320px, 100%); padding: 14px 16px; border: 1px solid #ead7c5; border-radius: 12px; background: #fff9f3; }
    .summary-row { display: flex; justify-content: space-between; gap: 12px; color: #6f5a49; font-size: 12px; }
    .summary-row + .summary-row { margin-top: 7px; }
    .summary-row.grand { align-items: center; padding-top: 10px; border-top: 1px dashed #d8b89a; color: #4a2a18; font-size: 15px; font-weight: 800; }
    .summary-row.grand span:last-child { color: #a3421f; font-size: 21px; }
    .foot { margin-top: 26px; padding-top: 12px; border-top: 1px dashed #d8b89a; color: #7a6252; font-size: 12px; text-align: center; }
    @page { size: A4; margin: 12mm; }
    @media print {
      body { padding: 0; background: #fff; }
      .sheet { border: 0; box-shadow: none; border-radius: 0; }
      .toolbar { display: none; }
      .content { padding: 0; }
      .head, .cards, .summary-box, tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topline"></div>
    <div class="toolbar no-print"><button type="button" onclick="window.print()">Print bill</button></div>
    <div class="content">
      <div class="head">
        <div class="brand">
          <span class="mark">RD</span>
          <div>
            <h1>${esc(invoice.restaurantName)}</h1>
            <p>Digital Bill / Invoice</p>
          </div>
        </div>
        <div class="meta">
          <div><strong>Invoice:</strong> ${esc(invoice.invoiceNumber)}</div>
          <div><strong>Order ID:</strong> ${esc(invoice.orderId)}</div>
          <div><strong>Date:</strong> ${esc(invoice.issuedAt)}</div>
          <span class="status">${esc(invoice.status)}</span>
        </div>
      </div>

      <div class="cards">
        <div class="card">
          <span class="label">Billed To</span>
          <strong>${esc(invoice.customerName)}</strong><br />
          Phone: +91 ${esc(invoice.customerPhone)}
        </div>
        <div class="card">
          <span class="label">Order Details</span>
          Table: <strong>${esc(invoice.tableNumber)}</strong><br />
          Items: <strong>${itemCount}</strong>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="summary">
        <div class="summary-box">
          <div class="summary-row"><span>Items</span><span>${itemCount}</span></div>
          <div class="summary-row"><span>Order ID</span><span>${esc(invoice.orderId.slice(-8).toUpperCase())}</span></div>
          <div class="summary-row grand"><span>Total Amount</span><span>${esc(money(invoice.totalAmount))}</span></div>
        </div>
      </div>

      <div class="foot">Thank you for ordering at ${esc(invoice.restaurantName)}.</div>
    </div>
  </div>
</body>
</html>`;
}

export function printInvoice(source: InvoiceSource): void {
  const html = buildInvoiceHtml(source);
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 250);
}

export function downloadInvoice(source: InvoiceSource): void {
  const html = buildInvoiceHtml(source);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const invoiceNo = source.invoiceNumber || String(source._id || 'invoice').slice(-8);
  downloadBlob(blob, `invoice-${invoiceNo}.html`);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function writeInvoiceHtml(target: Window, html: string): void {
  target.document.open();
  target.document.write(html);
  target.document.close();
  target.focus();
}
