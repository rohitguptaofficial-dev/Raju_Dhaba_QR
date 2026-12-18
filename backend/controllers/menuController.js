const Menu = require("../models/Menu");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId, pick } = require("../utils/helpers");

const ALLOWED_FIELDS = ["name", "category", "description", "price", "image", "available"];

const getMenuItems = asyncHandler(async (req, res) => {
  const items = await Menu.find().sort({ createdAt: -1 });
  res.status(200).json(items);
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
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
};
