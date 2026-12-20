const mongoose = require("mongoose");

const favoriteSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: [true, "Mobile number is required"],
      trim: true,
      validate: {
        validator: (value) => /^[6-9]\d{9}$/.test(value),
        message: "Mobile number must be a valid 10-digit Indian number",
      },
    },
    menuItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Menu",
      required: [true, "Menu item is required"],
    },
    name: {
      type: String,
      trim: true,
      required: true,
    },
    category: {
      type: String,
      trim: true,
    },
    price: {
      type: Number,
      min: [0, "Price cannot be negative"],
    },
    image: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

favoriteSchema.index({ phone: 1, menuItem: 1 }, { unique: true });
favoriteSchema.index({ menuItem: 1, createdAt: -1 });

module.exports = mongoose.model("Favorite", favoriteSchema);
