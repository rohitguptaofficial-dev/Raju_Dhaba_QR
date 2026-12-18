const Table = require("../models/Table");
const Menu = require("../models/Menu");
const Order = require("../models/Order");
const asyncHandler = require("../utils/asyncHandler");

const getDashboard = asyncHandler(async (req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [totalTables, totalMenuItems, totalOrders, pendingOrders, salesAggregation] =
    await Promise.all([
      Table.countDocuments(),
      Menu.countDocuments(),
      Order.countDocuments(),
      Order.countDocuments({ status: "Pending" }),
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: startOfToday },
            status: { $ne: "Cancelled" },
          },
        },
        {
          $group: { _id: null, total: { $sum: "$totalAmount" } },
        },
      ]),
    ]);

  const todaySales = salesAggregation.length ? salesAggregation[0].total : 0;

  res.status(200).json({
    totalTables,
    totalMenuItems,
    totalOrders,
    pendingOrders,
    todaySales,
  });
});

module.exports = { getDashboard };
