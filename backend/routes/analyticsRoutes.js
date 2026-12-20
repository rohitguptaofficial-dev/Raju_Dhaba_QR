const express = require("express");
const { getPopularDishes } = require("../controllers/analyticsController");

const router = express.Router();

router.get("/popular", getPopularDishes);

module.exports = router;
