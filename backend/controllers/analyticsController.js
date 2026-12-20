const Order = require("../models/Order");
const Menu = require("../models/Menu");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const {
  TIMEZONE,
  buildSeries,
  dayEnd,
  dayKey,
  dayStart,
  resolveRange,
  round2,
  shiftKey,
} = require("../utils/analytics");

const dishPipeline = (limit) => [
  { $unwind: "$items" },
  {
    $group: {
      _id: { id: "$items.menuItem", name: "$items.name" },
      quantity: { $sum: "$items.quantity" },
      revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
      orders: { $sum: 1 },
    },
  },
  { $sort: { quantity: -1, revenue: -1 } },
  { $limit: limit },
  {
    $lookup: {
      from: Menu.collection.name,
      localField: "_id.id",
      foreignField: "_id",
      as: "menu",
    },
  },
  {
    $project: {
      _id: 0,
      menuItem: { $toString: "$_id.id" },
      name: "$_id.name",
      category: { $ifNull: [{ $arrayElemAt: ["$menu.category", 0] }, null] },
      image: { $ifNull: [{ $arrayElemAt: ["$menu.image", 0] }, null] },
      price: { $ifNull: [{ $arrayElemAt: ["$menu.price", 0] }, null] },
      quantity: 1,
      revenue: { $round: ["$revenue", 2] },
      orders: 1,
    },
  },
];

const getAnalytics = asyncHandler(async (req, res) => {
  const { preset, group, from, to } = resolveRange(req.query);

  const activeOrders = { $match: { status: { $ne: "Cancelled" } } };

  const [result] = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: from, $lte: to },
      },
    },
    {
      $facet: {
        summary: [
          activeOrders,
          {
            $group: {
              _id: null,
              totalSales: { $sum: "$totalAmount" },
              totalOrders: { $sum: 1 },
              itemsSold: { $sum: { $sum: "$items.quantity" } },
            },
          },
        ],
        daily: [
          activeOrders,
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: TIMEZONE,
                },
              },
              sales: { $sum: "$totalAmount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        dishes: [activeOrders, ...dishPipeline(10)],
        cancelled: [{ $match: { status: "Cancelled" } }, { $count: "count" }],
      },
    },
  ]);

  const totals = result?.summary?.[0] || {
    totalSales: 0,
    totalOrders: 0,
    itemsSold: 0,
  };
  const totalSales = round2(totals.totalSales);
  const totalOrders = totals.totalOrders || 0;

  res.status(200).json({
    range: {
      preset,
      group,
      from: from.toISOString(),
      to: to.toISOString(),
    },
    summary: {
      totalSales,
      totalOrders,
      averageOrderValue: totalOrders ? round2(totalSales / totalOrders) : 0,
      itemsSold: totals.itemsSold || 0,
      cancelledOrders: result?.cancelled?.[0]?.count || 0,
    },
    points: buildSeries(result?.daily, group, from, to),
    topDishes: result?.dishes || [],
  });
});

const getPopularDishes = asyncHandler(async (req, res) => {
  const limitRaw = req.query?.limit === undefined ? 4 : Number(req.query.limit);
  const daysRaw = req.query?.days === undefined ? 30 : Number(req.query.days);

  if (!Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 12) {
    throw new AppError("limit must be an integer between 1 and 12", 400);
  }
  if (!Number.isInteger(daysRaw) || daysRaw < 1 || daysRaw > 365) {
    throw new AppError("days must be an integer between 1 and 365", 400);
  }

  const todayKey = dayKey(new Date());
  const from = dayStart(shiftKey(todayKey, -(daysRaw - 1)));
  const to = dayEnd(todayKey);

  const dishes = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: from, $lte: to },
        status: { $ne: "Cancelled" },
      },
    },
    ...dishPipeline(limitRaw),
    { $match: { price: { $ne: null } } },
  ]);

  res.status(200).json({
    range: { days: daysRaw, from: from.toISOString(), to: to.toISOString() },
    dishes,
  });
});

module.exports = { getAnalytics, getPopularDishes };
