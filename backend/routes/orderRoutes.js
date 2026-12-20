const express = require("express");
const {
  createOrder,
  getOrders,
  getOrderCategories,
  getCustomerOrderHistory,
  getOrderById,
  getOrderStatus,
  markWhatsappSent,
  confirmWhatsappOrder,
  updateOrderStatus,
} = require("../controllers/orderController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", createOrder);
router.get("/history", getCustomerOrderHistory);
router.get("/categories", protect, getOrderCategories);
router.post("/:id/whatsapp-sent", markWhatsappSent);
router.post("/:id/whatsapp-confirm", confirmWhatsappOrder);
router.get("/:id/status", getOrderStatus);
router.get("/", protect, getOrders);
router.get("/:id", protect, getOrderById);
router.put("/:id/status", protect, updateOrderStatus);

module.exports = router;
