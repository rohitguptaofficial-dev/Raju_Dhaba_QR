const express = require("express");
const {
  getInvoices,
  getInvoiceById,
  getInvoiceHtml,
  downloadInvoice,
} = require("../controllers/invoiceController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.get("/", getInvoices);
router.get("/:id", getInvoiceById);
router.get("/:id/html", getInvoiceHtml);
router.get("/:id/download", downloadInvoice);

module.exports = router;
