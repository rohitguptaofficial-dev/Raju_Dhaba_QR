const Menu = require("../models/Menu");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId, pick } = require("../utils/helpers");

const ALLOWED_FIELDS = ["name", "category", "description", "price", "image", "available"];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePriceValue = (raw, label) => {
  if (raw === undefined || raw === null || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new AppError(`Invalid ${label} filter`, 400);
  }
  return value;
};

const getMenuItems = asyncHandler(async (req, res) => {
  const filter = {};
  const q = String(req.query?.q || req.query?.search || "").trim();
  if (q) {
    const rx = new RegExp(escapeRegExp(q), "i");
    filter.$or = [{ name: rx }, { category: rx }, { description: rx }];
  }

  const category = String(req.query?.category || "").trim();
  if (category && category.toLowerCase() !== "all") {
    filter.category = new RegExp(`^${escapeRegExp(category)}$`, "i");
  }

  const minPrice = parsePriceValue(req.query?.minPrice, "minPrice");
  const maxPrice = parsePriceValue(req.query?.maxPrice, "maxPrice");
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    throw new AppError("minPrice cannot be greater than maxPrice", 400);
  }
  if (minPrice !== null || maxPrice !== null) {
    filter.price = {};
    if (minPrice !== null) filter.price.$gte = minPrice;
    if (maxPrice !== null) filter.price.$lte = maxPrice;
  }

  const availableOnly = String(req.query?.availableOnly || "").toLowerCase() === "true";
  if (availableOnly) {
    filter.available = true;
  }

  const items = await Menu.find(filter).sort({ createdAt: -1 });
  res.status(200).json(items);
});

const getMenuCategories = asyncHandler(async (_, res) => {
  const categories = await Menu.distinct("category");
  const values = categories
    .filter((category) => typeof category === "string" && category.trim())
    .map((category) => category.trim())
    .sort((a, b) => a.localeCompare(b));
  res.status(200).json(values);
});

const getMenuItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "menu item id");

  const item = await Menu.findById(id);
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }
  res.status(200).json(item);
});

const createMenuItem = asyncHandler(async (req, res) => {
  const data = pick(req.body || {}, ALLOWED_FIELDS);
  if (Object.keys(data).length === 0) {
    throw new AppError("Menu item data is required", 400);
  }
  const item = await Menu.create(data);
  res.status(201).json(item);
});

const updateMenuItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "menu item id");

  const data = pick(req.body || {}, ALLOWED_FIELDS);
  if (Object.keys(data).length === 0) {
    throw new AppError("No valid fields provided for update", 400);
  }

  const item = await Menu.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  });
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }
  res.status(200).json(item);
});

const deleteMenuItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "menu item id");

  const item = await Menu.findByIdAndDelete(id);
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }
  res.status(200).json({ message: "Menu item deleted", item });
});

module.exports = {
  getMenuItems,
  getMenuCategories,
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
};
