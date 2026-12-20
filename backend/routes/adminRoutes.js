const express = require("express");
const { loginAdmin } = require("../controllers/adminController");
const { getDashboard } = require("../controllers/dashboardController");
const { getAnalytics } = require("../controllers/analyticsController");
const { getFavoriteSummary } = require("../controllers/favoriteController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", loginAdmin);
router.get("/dashboard", protect, getDashboard);
router.get("/analytics", protect, getAnalytics);
router.get("/favorites", protect, getFavoriteSummary);

module.exports = router;
