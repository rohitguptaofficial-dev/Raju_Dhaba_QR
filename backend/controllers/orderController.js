const mongoose = require("mongoose");
const Order = require("../models/Order");
const Menu = require("../models/Menu");
const Table = require("../models/Table");
const Invoice = require("../models/Invoice");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId } = require("../utils/helpers");
const { getRestaurantName, buildInvoiceData } = require("../utils/invoice");

const ALLOWED_STATUSES = ["Pending", "Accepted", "Preparing", "Completed", "Cancelled"];

const normalizeIndianPhone = (raw) => {
  if (raw === undefined || raw === null) return "";
  const digits = String(raw).trim().replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const isValidIndianPhone = (phone) => /^[6-9]\d{9}$/.test(phone);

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
    "name price available"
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
      quantity: i.quantity,
    };
  });

  const totalAmount = orderItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  return { orderItems, totalAmount };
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

  const order = await Order.create({
    invoiceNumber: await createUniqueInvoiceNumber(),
    tableNumber: parsedTableNumber,
    customerName: normalizedName,
    customerPhone: normalizedPhone,
    items: orderItems,
    totalAmount,
    status: "Pending",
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
  const q = String(req.query?.q || req.query?.search || "").trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const digits = q.replace(/\D/g, "");
    const or = [{ customerName: rx }];
    if (digits) or.push({ customerPhone: new RegExp(digits.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
    // also allow matching raw input against phone field (e.g. spaces)
    if (!digits && /\d/.test(q)) or.push({ customerPhone: rx });
    filter.$or = or;
  }

  const orders = await Order.find(filter).sort({ createdAt: -1 });
  res.status(200).json(orders);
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

  const order = await Order.findByIdAndUpdate(
    id,
    { status },
    { new: true, runValidators: true }
  );
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  res.status(200).json(order);
});

module.exports = { createOrder, getOrders, getOrderById, updateOrderStatus };
