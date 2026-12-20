const mongoose = require("mongoose");
const { ALLOWED_STATUSES } = require("../utils/orderStatus");

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ALLOWED_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema(
  {
    menuItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Menu",
      required: [true, "Menu item is required"],
    },
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, "Item price is required"],
      min: [0, "Item price cannot be negative"],
    },
    category: {
      type: String,
      trim: true,
    },
    lineTotal: {
      type: Number,
      min: [0, "Line total cannot be negative"],
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [1, "Quantity must be at least 1"],
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be an integer",
      },
    },
  },
  { _id: false }
);

const WHATSAPP_STATUSES = ["Pending", "Sent", "Confirmed"];

const orderSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    tableNumber: {
      type: Number,
      required: [true, "Table number is required"],
      min: [1, "Table number must be at least 1"],
      validate: {
        validator: Number.isInteger,
        message: "Table number must be an integer",
      },
    },
    customerName: {
      type: String,
      required: [true, "Customer name is required"],
      trim: true,
      minlength: [2, "Customer name must be at least 2 characters"],
      maxlength: [60, "Customer name must be at most 60 characters"],
    },
    customerPhone: {
      type: String,
      required: [true, "Customer phone is required"],
      trim: true,
      validate: {
        validator: (v) => /^[6-9]\d{9}$/.test(v),
        message: "Customer phone must be a valid 10-digit Indian mobile number",
      },
    },
    items: {
      type: [orderItemSchema],
      required: [true, "Items are required"],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: "Order must contain at least one item",
      },
    },
    totalAmount: {
      type: Number,
      required: [true, "Total amount is required"],
      min: [0, "Total amount cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: ALLOWED_STATUSES,
        message: `Status must be one of: ${ALLOWED_STATUSES.join(", ")}`,
      },
      default: "Pending",
    },
    statusChangedAt: {
      type: Date,
      default: Date.now,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: () => [{ status: "Pending", changedAt: new Date() }],
    },
    whatsappStatus: {
      type: String,
      enum: {
        values: WHATSAPP_STATUSES,
        message: `WhatsApp status must be one of: ${WHATSAPP_STATUSES.join(", ")}`,
      },
      default: "Pending",
    },
    whatsappConfirmed: {
      type: Boolean,
      default: false,
    },
    whatsappSentAt: {
      type: Date,
      default: null,
    },
    whatsappConfirmedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ "items.menuItem": 1, createdAt: -1 });

module.exports = mongoose.model("Order", orderSchema);
