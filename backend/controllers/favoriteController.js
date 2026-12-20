const mongoose = require("mongoose");
const Favorite = require("../models/Favorite");
const Menu = require("../models/Menu");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

const normalizeIndianPhone = (raw) => {
  if (raw === undefined || raw === null) return "";
  const digits = String(raw).trim().replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const isValidIndianPhone = (phone) => /^[6-9]\d{9}$/.test(phone);

const toFavoriteResponse = (favorite) => ({
  _id: String(favorite._id),
  menuItem: String(favorite.menuItem),
  name: favorite.name,
  category: favorite.category || "",
  price: favorite.price ?? 0,
  image: favorite.image || null,
  createdAt: favorite.createdAt,
});

const getCustomerFavorites = asyncHandler(async (req, res) => {
  const phone = normalizeIndianPhone(req.query.phone ?? req.body?.phone);
  if (!isValidIndianPhone(phone)) {
    throw new AppError("Valid mobile number is required", 400);
  }

  const favorites = await Favorite.find({ phone }).sort({ createdAt: -1 }).lean();
  res.status(200).json(favorites.map(toFavoriteResponse));
});

const addFavorite = asyncHandler(async (req, res) => {
  const phone = normalizeIndianPhone(req.body?.phone);
  const menuItem = req.body?.menuItem;

  if (!isValidIndianPhone(phone)) {
    throw new AppError("Valid mobile number is required", 400);
  }
  if (!menuItem || !mongoose.isValidObjectId(menuItem)) {
    throw new AppError("Valid menu item is required", 400);
  }

  const menu = await Menu.findById(menuItem).select("name category price image available");
  if (!menu) {
    throw new AppError("Menu item not found", 404);
  }
  if (!menu.available) {
    throw new AppError("Menu item is unavailable", 400);
  }

  const favorite = await Favorite.findOneAndUpdate(
    { phone, menuItem },
    {
      $set: {
        name: menu.name,
        category: menu.category,
        price: menu.price,
        image: menu.image,
      },
      $setOnInsert: { phone, menuItem },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();

  res.status(201).json(toFavoriteResponse(favorite));
});

const removeFavorite = asyncHandler(async (req, res) => {
  const phone = normalizeIndianPhone(req.query.phone ?? req.body?.phone);
  const menuItem = req.params.menuItem;

  if (!isValidIndianPhone(phone)) {
    throw new AppError("Valid mobile number is required", 400);
  }
  if (!menuItem || !mongoose.isValidObjectId(menuItem)) {
    throw new AppError("Valid menu item is required", 400);
  }

  await Favorite.deleteOne({ phone, menuItem });
  res.status(200).json({ success: true, menuItem: String(menuItem) });
});

const getFavoriteSummary = asyncHandler(async (req, res) => {
  const items = await Favorite.aggregate([
    {
      $group: {
        _id: "$menuItem",
        name: { $first: "$name" },
        category: { $first: "$category" },
        price: { $first: "$price" },
        image: { $first: "$image" },
        favoriteCount: { $sum: 1 },
        latestAt: { $max: "$createdAt" },
      },
    },
    { $sort: { favoriteCount: -1, latestAt: -1 } },
    {
      $project: {
        _id: 0,
        menuItem: { $toString: "$_id" },
        name: 1,
        category: 1,
        price: 1,
        image: 1,
        favoriteCount: 1,
        latestAt: 1,
      },
    },
  ]);

  res.status(200).json({
    items,
    totalFavorites: items.reduce((total, item) => total + item.favoriteCount, 0),
  });
});

module.exports = {
  getCustomerFavorites,
  addFavorite,
  removeFavorite,
  getFavoriteSummary,
};
