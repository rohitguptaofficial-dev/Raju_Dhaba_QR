const mongoose = require("mongoose");
const Review = require("../models/Review");
const Order = require("../models/Order");
const Menu = require("../models/Menu");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { assertObjectId } = require("../utils/helpers");

const createReview = asyncHandler(async (req, res) => {
  const { orderId, menuItem, rating, comment } = req.body || {};

  assertObjectId(orderId, "order id");
  assertObjectId(menuItem, "menu item id");

  const parsedRating = Number(rating);
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    throw new AppError("Rating must be an integer between 1 and 5", 400);
  }

  const order = await Order.findById(orderId).select("customerName items status");
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  const orderedItem = (order.items || []).find((i) => String(i.menuItem) === String(menuItem));
  if (!orderedItem) {
    throw new AppError("This item was not part of the order", 400);
  }

  const menuExists = await Menu.exists({ _id: menuItem });
  if (!menuExists) {
    throw new AppError("Menu item not found", 404);
  }

  const existing = await Review.findOne({ order: orderId, menuItem });
  if (existing) {
    throw new AppError("You have already reviewed this item for this order", 409);
  }

  const review = await Review.create({
    order: order._id,
    menuItem,
    customerName: order.customerName,
    rating: parsedRating,
    comment: String(comment || "").trim().slice(0, 500),
  });

  res.status(201).json(review);
});

const getReviews = asyncHandler(async (req, res) => {
  const filter = {};
  const { menuItem, orderId } = req.query || {};

  if (menuItem !== undefined) {
    assertObjectId(menuItem, "menu item id");
    filter.menuItem = menuItem;
  }
  if (orderId !== undefined) {
    assertObjectId(orderId, "order id");
    filter.order = orderId;
  }

  const reviews = await Review.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("menuItem", "name");
  res.status(200).json(reviews);
});

const getReviewSummaries = asyncHandler(async (req, res) => {
  const idsRaw = String(req.query?.menuItemIds || "").trim();
  const match = {};
  if (idsRaw) {
    const ids = idsRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const valid = ids.filter((id) => mongoose.isValidObjectId(id));
    if (valid.length) {
      match.menuItem = { $in: valid.map((id) => new mongoose.Types.ObjectId(id)) };
    }
  }

  const rows = await Review.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$menuItem",
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  const summaries = {};
  for (const row of rows) {
    summaries[String(row._id)] = {
      avgRating: Math.round(row.avgRating * 10) / 10,
      count: row.count,
    };
  }
  res.status(200).json(summaries);
});

const deleteReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertObjectId(id, "review id");

  const review = await Review.findByIdAndDelete(id);
  if (!review) {
    throw new AppError("Review not found", 404);
  }
  res.status(200).json({ message: "Review deleted", review });
});

module.exports = { createReview, getReviews, getReviewSummaries, deleteReview };
