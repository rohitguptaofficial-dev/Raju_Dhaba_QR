const express = require("express");
const {
  getTables,
  createTable,
  updateTable,
  deleteTable,
} = require("../controllers/tableController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getTables);
router.post("/", protect, createTable);
router.put("/:id", protect, updateTable);
router.delete("/:id", protect, deleteTable);

module.exports = router;
