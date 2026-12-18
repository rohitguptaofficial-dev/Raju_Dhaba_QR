const express = require("express");
const { loginAdmin } = require("../controllers/adminController");
const { getDashboard } = require("../controllers/dashboardController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/login", loginAdmin);
router.get("/dashboard", protect, getDashboard);

module.exports = router;
