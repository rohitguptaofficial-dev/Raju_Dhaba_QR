const QRCode = require("qrcode");
const Table = require("../models/Table");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId } = require("../utils/helpers");

const parseTableNumber = (value) => {
  if (value === undefined || value === null || value === "") {
    throw new AppError("Table number is required", 400);
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError("Table number must be a positive integer", 400);
  }
  return parsed;
};

const buildQrPayload = (tableNumber) =>
  JSON.stringify({ restaurant: "Raju Dhaba", tableNumber });

const getTables = asyncHandler(async (req, res) => {
  const tables = await Table.find().sort({ tableNumber: 1 });
  res.status(200).json(tables);
});

const createTable = asyncHandler(async (req, res) => {
  const parsedNumber = parseTableNumber(req.body?.tableNumber);
  const isActive = typeof req.body?.isActive === "boolean" ? req.body.isActive : undefined;

  const qrCode = await QRCode.toDataURL(buildQrPayload(parsedNumber));

  const table = await Table.create({
    tableNumber: parsedNumber,
    qrCode,
    ...(isActive !== undefined ? { isActive } : {}),
  });
  res.status(201).json(table);
});

const updateTable = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "table id");

  const existing = await Table.findById(id);
  if (!existing) {
    throw new AppError("Table not found", 404);
  }

  const updates = {};
  if (req.body?.tableNumber !== undefined) {
    updates.tableNumber = parseTableNumber(req.body.tableNumber);
    updates.qrCode = await QRCode.toDataURL(buildQrPayload(updates.tableNumber));
  }
  if (req.body?.isActive !== undefined) {
    if (typeof req.body.isActive !== "boolean") {
      throw new AppError("isActive must be a boolean", 400);
    }
    updates.isActive = req.body.isActive;
  }
  if (!existing.qrCode && updates.qrCode === undefined) {
    updates.qrCode = await QRCode.toDataURL(buildQrPayload(existing.tableNumber));
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError("No valid fields provided for update", 400);
  }

  const table = await Table.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  });
  if (!table) {
    throw new AppError("Table not found", 404);
  }
  res.status(200).json(table);
});

const deleteTable = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "table id");

  const table = await Table.findByIdAndDelete(id);
  if (!table) {
    throw new AppError("Table not found", 404);
  }
  res.status(200).json({ message: "Table deleted", table });
});

module.exports = { getTables, createTable, updateTable, deleteTable };


