const express = require("express");
const {
  getMenuItems,
  getMenuCategories,
  getMenuItem,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
} = require("../controllers/menuController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getMenuItems);
router.get("/categories", getMenuCategories);
router.get("/:id", getMenuItem);
router.post("/", protect, createMenuItem);
router.put("/:id", protect, updateMenuItem);
router.delete("/:id", protect, deleteMenuItem);

module.exports = router;
