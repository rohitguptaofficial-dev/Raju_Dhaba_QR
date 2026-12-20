const mongoose = require("mongoose");
const Order = require("../models/Order");
const Menu = require("../models/Menu");
const Table = require("../models/Table");
const Invoice = require("../models/Invoice");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId } = require("../utils/helpers");
const { getRestaurantName, buildInvoiceData } = require("../utils/invoice");
const {
  ALLOWED_STATUSES,
  STATUS_MESSAGES,
  isAllowedTransition,
  isTerminalStatus,
} = require("../utils/orderStatus");

const normalizeIndianPhone = (raw) => {
  if (raw === undefined || raw === null) return "";
  const digits = String(raw).trim().replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const isValidIndianPhone = (phone) => /^[6-9]\d{9}$/.test(phone);

const getWhatsappStatus = (order) =>
  order.whatsappStatus || (order.whatsappConfirmed ? "Confirmed" : "Pending");

const isWhatsappConfirmed = (order) =>
  order.whatsappConfirmed === true || getWhatsappStatus(order) === "Confirmed";

const buildWhatsappConfirmationResponse = (order) => ({
  orderId: String(order._id),
  whatsappStatus: getWhatsappStatus(order),
  whatsappConfirmed: isWhatsappConfirmed(order),
  whatsappSentAt: order.whatsappSentAt || null,
  whatsappConfirmedAt: order.whatsappConfirmedAt || null,
  isWhatsappConfirmed: isWhatsappConfirmed(order),
});

const findOrderForWhatsappUpdate = async (id, phone) => {
  assertObjectId(id, "order id");

  const normalizedPhone = normalizeIndianPhone(phone);
  if (!isValidIndianPhone(normalizedPhone)) {
    throw new AppError("A valid mobile number is required", 400);
  }

  const order = await Order.findById(id);
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  if (order.customerPhone !== normalizedPhone) {
    throw new AppError("Mobile number does not match this order", 403);
  }

  return order;
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePriceValue = (raw, label) => {
  if (raw === undefined || raw === null || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new AppError(`Invalid ${label} filter`, 400);
  }
  return value;
};

const normalizeCustomerName = (raw) => String(raw || "").trim().replace(/\s+/g, " ");

const buildWhatsAppUrl = (order) => {
  const number = (process.env.WHATSAPP_NUMBER || "917990871302").replace(/[^\d]/g, "");
  const lines = (order.items || [])
    .map(
      (item, index) =>
        `${index + 1}. ${item.name}\n   ${item.quantity} x Rs. ${item.price} = Rs. ${item.price * item.quantity}`
    )
    .join("\n\n");
  const message = [
    "RAJU DHABA",
    "NEW ORDER",
    "",
    `Table: ${order.tableNumber}`,
    `Name: ${order.customerName}`,
    ...(order.customerPhone ? [`Phone: ${order.customerPhone}`] : []),
    "",
    ...(lines ? [lines, ""] : []),
    `TOTAL: Rs. ${order.totalAmount}`,
    "",
    "Thank you for ordering!",
  ].join("\n");
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${number}?text=${encoded}`;
};

const normalizeOrderItems = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError("Order must contain at least one item", 400);
  }

  const normalized = items.map((item, index) => {
    const menuItem = item?.menuItem;
    const quantity = Number(item?.quantity);
    if (!menuItem || !mongoose.isValidObjectId(menuItem)) {
      throw new AppError(`Invalid menu item id at index ${index}`, 400);
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new AppError(`Invalid quantity at index ${index}`, 400);
    }
    return { menuItem: String(menuItem), quantity };
  });

  const ids = [...new Set(normalized.map((i) => i.menuItem))];
  const menuDocs = await Menu.find({ _id: { $in: ids }, available: true }).select(
    "name price category available"
  );
  const menuMap = new Map(menuDocs.map((doc) => [String(doc._id), doc]));

  const missing = ids.filter((id) => !menuMap.has(id));
  if (missing.length) {
    throw new AppError("One or more menu items are unavailable or invalid", 400);
  }

  const orderItems = normalized.map((i) => {
    const doc = menuMap.get(i.menuItem);
    return {
      menuItem: doc._id,
      name: doc.name,
      price: doc.price,
      category: doc.category,
      lineTotal: doc.price * i.quantity,
      quantity: i.quantity,
    };
  });

  const totalAmount = orderItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  return { orderItems, totalAmount };
};

const parseDayBoundary = (value, label, endOfDay = false) => {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new AppError(`${label} must be in YYYY-MM-DD format`, 400);
  }
  const boundary = new Date(`${text}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  if (Number.isNaN(boundary.getTime())) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return boundary;
};

const makeInvoiceNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `RD-${ymd}-${rand}`;
};

const createUniqueInvoiceNumber = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = makeInvoiceNumber();
    const [order, invoice] = await Promise.all([
      Order.exists({ invoiceNumber: candidate }),
      Invoice.exists({ invoiceNumber: candidate }),
    ]);
    if (!order && !invoice) return candidate;
  }
  throw new AppError("Could not generate a unique invoice number", 500);
};

const saveInvoiceSnapshot = async (order) => {
  try {
    return await Invoice.findOneAndUpdate(
      { order: order._id },
      {
        $setOnInsert: {
          invoiceNumber: order.invoiceNumber,
          order: order._id,
          restaurantName: getRestaurantName(),
          tableNumber: order.tableNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          items: (order.items || []).map((item) => ({
            name: item.name,
            price: item.price,
            quantity: item.quantity,
          })),
          totalAmount: order.totalAmount,
          status: order.status,
          issuedAt: new Date(),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (err) {
    console.error("Invoice snapshot could not be saved:", err.message);
    return null;
  }
};

const createOrder = asyncHandler(async (req, res) => {
  const { tableNumber, items, customerName, customerPhone } = req.body || {};

  const parsedTableNumber = Number(tableNumber);
  if (!Number.isInteger(parsedTableNumber) || parsedTableNumber < 1) {
    throw new AppError("Table number must be a positive integer", 400);
  }

  const normalizedName = normalizeCustomerName(customerName);
  if (normalizedName.length < 2 || normalizedName.length > 60) {
    throw new AppError("Customer name must be between 2 and 60 characters", 400);
  }

  const normalizedPhone = normalizeIndianPhone(customerPhone);
  if (!isValidIndianPhone(normalizedPhone)) {
    throw new AppError("Customer phone must be a valid 10-digit Indian mobile number", 400);
  }

  const table = await Table.findOne({ tableNumber: parsedTableNumber, isActive: true });
  if (!table) {
    throw new AppError("Table not found or inactive", 400);
  }

  const { orderItems, totalAmount } = await normalizeOrderItems(items);
  const now = new Date();

  const order = await Order.create({
    invoiceNumber: await createUniqueInvoiceNumber(),
    tableNumber: parsedTableNumber,
    customerName: normalizedName,
    customerPhone: normalizedPhone,
    items: orderItems,
    totalAmount,
    status: "Pending",
    statusChangedAt: now,
    statusHistory: [{ status: "Pending", changedAt: now }],
  });

  const invoice = await saveInvoiceSnapshot(order);
  const whatsappUrl = buildWhatsAppUrl(order);
  res.status(201).json({
    order,
    invoice: invoice ? buildInvoiceData(invoice) : null,
    whatsappUrl,
    whatsappMessage: {
      tableNumber: order.tableNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      items: order.items,
      totalAmount: order.totalAmount,
    },
  });
});

const getOrders = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query?.status) {
    if (!ALLOWED_STATUSES.includes(req.query.status)) {
      throw new AppError("Invalid status filter", 400);
    }
    filter.status = req.query.status;
  }
  if (req.query?.tableNumber !== undefined) {
    const tn = Number(req.query.tableNumber);
    if (!Number.isInteger(tn) || tn < 1) {
      throw new AppError("Invalid tableNumber filter", 400);
    }
    filter.tableNumber = tn;
  }
  const fromDate = req.query?.from ? parseDayBoundary(req.query.from, "from date") : null;
  const toDate = req.query?.to ? parseDayBoundary(req.query.to, "to date", true) : null;
  if (fromDate && toDate && fromDate > toDate) {
    throw new AppError("from date cannot be after to date", 400);
  }
  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = fromDate;
    if (toDate) filter.createdAt.$lte = toDate;
  }
  const q = String(req.query?.q || req.query?.search || "").trim();
  if (q) {
    const rx = new RegExp(escapeRegExp(q), "i");
    const digits = q.replace(/\D/g, "");
    const or = [
      { customerName: rx },
      { invoiceNumber: rx },
      { "items.name": rx },
      { "items.category": rx }
    ];
    if (/^[0-9a-fA-F]{24}$/.test(q)) or.push({ _id: q });
    if (digits.length >= 6 || /^\d+$/.test(q)) {
      or.push({ customerPhone: new RegExp(escapeRegExp(digits)) });
    }
    filter.$or = or;
  }

  const category = String(req.query?.category || "").trim();
  const minPrice = parsePriceValue(req.query?.minPrice, "minPrice");
  const maxPrice = parsePriceValue(req.query?.maxPrice, "maxPrice");
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    throw new AppError("minPrice cannot be greater than maxPrice", 400);
  }

  const itemFilter = {};
  if (category && category.toLowerCase() !== "all") {
    itemFilter.category = new RegExp(`^${escapeRegExp(category)}$`, "i");
  }
  if (minPrice !== null || maxPrice !== null) {
    itemFilter.price = {};
    if (minPrice !== null) itemFilter.price.$gte = minPrice;
    if (maxPrice !== null) itemFilter.price.$lte = maxPrice;
  }
  if (Object.keys(itemFilter).length) {
    filter.items = { $elemMatch: itemFilter };
  }

  const orders = await Order.find(filter).sort({ createdAt: -1 });
  res.status(200).json(orders);
});

const getOrderCategories = asyncHandler(async (_, res) => {
  const categories = await Order.distinct("items.category");
  const values = categories
    .filter((category) => typeof category === "string" && category.trim())
    .map((category) => category.trim())
    .sort((a, b) => a.localeCompare(b));
  res.status(200).json(values);
});

const getCustomerOrderHistory = asyncHandler(async (req, res) => {
  const phone = normalizeIndianPhone(req.query?.phone);
  if (!isValidIndianPhone(phone)) {
    throw new AppError("A valid mobile number is required", 400);
  }

  const filter = { customerPhone: phone };
  if (req.query?.status) {
    if (!ALLOWED_STATUSES.includes(req.query.status)) {
      throw new AppError("Invalid status filter", 400);
    }
    filter.status = req.query.status;
  }
  if (req.query?.tableNumber !== undefined && String(req.query.tableNumber).trim() !== "") {
    const tn = Number(req.query.tableNumber);
    if (!Number.isInteger(tn) || tn < 1) {
      throw new AppError("Invalid tableNumber filter", 400);
    }
    filter.tableNumber = tn;
  }

  const orders = await Order.find(filter)
    .select("invoiceNumber tableNumber customerName items totalAmount status statusChangedAt statusHistory whatsappStatus whatsappConfirmed whatsappSentAt whatsappConfirmedAt createdAt updatedAt")
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json(
    orders.map((order) => ({
      ...order,
      orderId: String(order._id),
      whatsappConfirmed: isWhatsappConfirmed(order),
      isWhatsappConfirmed: isWhatsappConfirmed(order),
      phone,
    }))
  );
});

const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "order id");

  const order = await Order.findById(id);
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  res.status(200).json(order);
});

const getOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "order id");

  const order = await Order.findById(id)
    .select("invoiceNumber tableNumber status statusChangedAt statusHistory whatsappStatus whatsappConfirmed whatsappSentAt whatsappConfirmedAt createdAt updatedAt")
    .lean();
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  res.status(200).json({
    ...order,
    orderId: String(order._id),
    statusMessage: STATUS_MESSAGES[order.status] || "Order status updated.",
    isLive: !isTerminalStatus(order.status),
    whatsappConfirmed: isWhatsappConfirmed(order),
    isWhatsappConfirmed: isWhatsappConfirmed(order),
  });
});

const markWhatsappSent = asyncHandler(async (req, res) => {
  const order = await findOrderForWhatsappUpdate(req.params.id, req.body?.phone);
  const status = getWhatsappStatus(order);

  if (status === "Pending") {
    const updated = await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          whatsappStatus: "Sent",
          whatsappConfirmed: false,
          whatsappSentAt: order.whatsappSentAt || new Date(),
        },
      },
      { new: true, runValidators: true }
    );
    return res.status(200).json(buildWhatsappConfirmationResponse(updated));
  }

  res.status(200).json(buildWhatsappConfirmationResponse(order));
});

const confirmWhatsappOrder = asyncHandler(async (req, res) => {
  const order = await findOrderForWhatsappUpdate(req.params.id, req.body?.phone);
  const status = getWhatsappStatus(order);

  if (isWhatsappConfirmed(order)) {
    return res.status(200).json(buildWhatsappConfirmationResponse(order));
  }

  const now = new Date();
  const updated = await Order.findByIdAndUpdate(
    order._id,
    {
      $set: {
        whatsappStatus: "Confirmed",
        whatsappConfirmed: true,
        whatsappSentAt: order.whatsappSentAt || now,
        whatsappConfirmedAt: order.whatsappConfirmedAt || now,
      },
    },
    { new: true, runValidators: true }
  );

  res.status(200).json(buildWhatsappConfirmationResponse(updated));
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  assertObjectId(id, "order id");

  if (!status || typeof status !== "string") {
    throw new AppError("Status is required", 400);
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    throw new AppError("Invalid status value", 400);
  }

  const order = await Order.findById(id);
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  if (order.status === status) {
    return res.status(200).json(order);
  }
  if (!isAllowedTransition(order.status, status)) {
    throw new AppError(`Cannot change status from ${order.status} to ${status}`, 400);
  }

  const changedAt = new Date();
  const updated = await Order.findByIdAndUpdate(
    id,
    {
      $set: { status, statusChangedAt: changedAt },
      $push: { statusHistory: { status, changedAt } },
    },
    { new: true, runValidators: true }
  );

  await Invoice.findOneAndUpdate({ order: id }, { $set: { status } });

  res.status(200).json(updated);
});

module.exports = {
  createOrder,
  getOrders,
  getOrderCategories,
  getCustomerOrderHistory,
  getOrderById,
  getOrderStatus,
  markWhatsappSent,
  confirmWhatsappOrder,
  updateOrderStatus,
};
