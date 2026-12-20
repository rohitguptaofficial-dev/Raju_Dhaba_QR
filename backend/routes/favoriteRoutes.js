const express = require("express");
const {
  getCustomerFavorites,
  addFavorite,
  removeFavorite,
} = require("../controllers/favoriteController");

const router = express.Router();

router.get("/", getCustomerFavorites);
router.post("/", addFavorite);
router.delete("/:menuItem", removeFavorite);

module.exports = router;
