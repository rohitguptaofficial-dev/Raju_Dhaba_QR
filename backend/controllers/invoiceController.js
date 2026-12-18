const Invoice = require("../models/Invoice");
const Order = require("../models/Order");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId, escapeRegex } = require("../utils/helpers");
const {
  getRestaurantName,
  buildInvoiceData,
  buildInvoiceHtml,
  safeFileName,
} = require("../utils/invoice");

const ALLOWED_STATUSES = ["Pending", "Accepted", "Preparing", "Completed", "Cancelled"];

const buildSnapshot = (order) => ({
  invoiceNumber: order.invoiceNumber,
  order: order._id,
  restaurantName: order.restaurantName || getRestaurantName(),
  tableNumber: order.tableNumber,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  items: (order.items || []).map((item) => ({
    name: item.name,
    price: item.price,
    quantity: item.quantity,
  })),
  totalAmount: order.totalAmount,
  status: order.status || "Pending",
  issuedAt: order.createdAt || new Date(),
});

const resolveInvoice = async (id) => {
  assertObjectId(id, "invoice id");

  const invoice = await Invoice.findById(id).lean();
  if (invoice) return invoice;

  const order = await Order.findById(id).lean();
  if (!order) {
    throw new AppError("Invoice not found", 404);
  }

  return buildSnapshot(order);
};

const buildSearchFilter = async (query) => {
  const filter = {};
  const q = String(query?.q || query?.search || "").trim();

  if (query?.status) {
    if (!ALLOWED_STATUSES.includes(query.status)) {
      throw new AppError("Invalid status filter", 400);
    }
    filter.status = query.status;
  }
  if (query?.tableNumber !== undefined) {
    const tn = Number(query.tableNumber);
    if (!Number.isInteger(tn) || tn < 1) {
      throw new AppError("Invalid tableNumber filter", 400);
    }
    filter.tableNumber = tn;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    const digits = q.replace(/\D/g, "");
    const or = [{ invoiceNumber: rx }, { customerName: rx }];
    if (digits) {
      or.push({ customerPhone: new RegExp(escapeRegex(digits)) });
    }
    if (/^[a-fA-F0-9]{24}$/.test(q)) {
      const order = await Order.findById(q).select("_id");
      if (order) or.push({ order: order._id });
    }
    filter.$or = or;
  }

  return filter;
};

const getInvoices = asyncHandler(async (req, res) => {
  const filter = await buildSearchFilter(req.query || {});
  const linkedOrderIds = await Invoice.distinct("order");

  const orderFilter = { ...filter };
  if (Array.isArray(filter.$or)) {
    orderFilter.$or = filter.$or.map((condition) =>
      condition && Object.prototype.hasOwnProperty.call(condition, "order")
        ? { _id: condition.order }
        : condition
    );
  }

  const [invoices, orders] = await Promise.all([
    Invoice.find(filter).lean(),
    Order.find({ ...orderFilter, _id: { $nin: linkedOrderIds } }).lean(),
  ]);

  const byOrderId = new Map();
  for (const invoice of invoices) {
    const data = buildInvoiceData(invoice);
    byOrderId.set(data.orderId, data);
  }
  for (const order of orders) {
    const data = buildInvoiceData(order);
    if (!byOrderId.has(data.orderId)) byOrderId.set(data.orderId, data);
  }

  const results = [...byOrderId.values()].sort(
    (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
  );
  res.status(200).json(results);
});

const getInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await resolveInvoice(req.params.id);
  res.status(200).json(buildInvoiceData(invoice));
});

const getInvoiceHtml = asyncHandler(async (req, res) => {
  const invoice = await resolveInvoice(req.params.id);
  const data = buildInvoiceData(invoice);
  const filename = safeFileName(data.invoiceNumber);

  res.set("Content-Type", "text/html; charset=utf-8");
  res.set("Content-Disposition", `inline; filename="${filename}.html"`);
  res.status(200).send(buildInvoiceHtml(data));
});

const downloadInvoice = asyncHandler(async (req, res) => {
  const invoice = await resolveInvoice(req.params.id);
  const data = buildInvoiceData(invoice);
  const filename = safeFileName(data.invoiceNumber);

  res.set("Content-Type", "text/html; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${filename}.html"`);
  res.status(200).send(buildInvoiceHtml(data));
});

module.exports = {
  getInvoices,
  getInvoiceById,
  getInvoiceHtml,
  downloadInvoice,
};
