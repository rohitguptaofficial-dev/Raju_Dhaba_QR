const express = require("express");
const {
  createReview,
  getReviews,
  getReviewSummaries,
  deleteReview,
} = require("../controllers/reviewController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", createReview);
router.get("/", getReviews);
router.get("/summaries", getReviewSummaries);
router.delete("/:id", protect, deleteReview);

module.exports = router;
