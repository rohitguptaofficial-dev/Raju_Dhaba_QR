const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const Menu = require("../models/Menu");

const items = [
  { name: "Dal Tadka", category: "Main Course", description: "Yellow lentils tempered with ghee, cumin, garlic, and fresh coriander.", price: 160, image: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Paneer Butter Masala", category: "Main Course", description: "Soft paneer cubes simmered in a rich tomato-butter gravy with aromatic spices.", price: 260, image: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Kadai Paneer", category: "Main Course", description: "Paneer tossed with capsicum, onions, and crushed spices in a kadai-style masala.", price: 240, image: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Chole Masala", category: "Main Course", description: "Punjabi-style chickpeas cooked in a tangy onion-tomato gravy.", price: 180, image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Rajma Masala", category: "Main Course", description: "Slow-cooked red kidney beans in a hearty North Indian masala.", price: 170, image: "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Aloo Paratha", category: "Breads", description: "Stuffed whole wheat paratha with spiced potato filling, served with butter.", price: 120, image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Butter Naan", category: "Breads", description: "Soft tandoor-baked naan brushed generously with butter.", price: 100, image: "https://images.unsplash.com/photo-1628294895950-9805252327bc?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Tandoori Roti", category: "Breads", description: "Whole wheat roti cooked in a clay tandoor for a smoky flavor.", price: 100, image: "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Veg Biryani", category: "Rice", description: "Fragrant basmati rice layered with mixed vegetables, saffron, and whole spices.", price: 220, image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Jeera Rice", category: "Rice", description: "Steamed basmati rice tempered with cumin seeds and ghee.", price: 140, image: "https://images.unsplash.com/photo-1596560548464-f010549b84d7?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Chicken Curry", category: "Main Course", description: "Homestyle chicken curry cooked with onions, tomatoes, and dhaba spices.", price: 320, image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Butter Chicken", category: "Main Course", description: "Tender chicken pieces in a creamy, mildly spiced tomato-butter gravy.", price: 360, image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Egg Curry", category: "Main Course", description: "Boiled eggs simmered in a spicy onion-tomato masala gravy.", price: 200, image: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Tandoori Chicken", category: "Starters", description: "Chicken marinated in yogurt and spices, roasted in the tandoor till smoky.", price: 380, image: "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Paneer Tikka", category: "Starters", description: "Char-grilled paneer cubes marinated with yogurt, capsicum, and spices.", price: 260, image: "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Masala Papad", category: "Starters", description: "Crispy roasted papad topped with chopped onion, tomato, and chaat masala.", price: 100, image: "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Mixed Veg Sabzi", category: "Main Course", description: "Seasonal vegetables cooked in a traditional dhaba-style masala.", price: 190, image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Lassi (Sweet)", category: "Beverages", description: "Chilled Punjabi-style sweet lassi, thick and creamy.", price: 120, image: "https://images.unsplash.com/photo-1623065422902-30a2d299bbe4?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Masala Chaas", category: "Beverages", description: "Refreshing spiced buttermilk with roasted cumin and coriander.", price: 100, image: "https://images.unsplash.com/photo-1527661591475-527312dd65f5?auto=format&fit=crop&w=800&q=80", available: true },
  { name: "Gulab Jamun (2 pcs)", category: "Desserts", description: "Soft milk-solid dumplings soaked in warm cardamom sugar syrup.", price: 120, image: "https://images.unsplash.com/photo-1666190050451-0c5e4e87b59a?auto=format&fit=crop&w=800&q=80", available: true }
];

async function run() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not defined");
  await mongoose.connect(uri);
  console.log("Connected to MongoDB");

  let created = 0;
  let updated = 0;
  for (const item of items) {
    const res = await Menu.findOneAndUpdate(
      { name: item.name },
      { $set: item },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    if (res.createdAt && res.updatedAt && res.createdAt.getTime() === res.updatedAt.getTime()) {
      created++;
    } else {
      updated++;
    }
  }

  const total = await Menu.countDocuments();
  console.log(`Seed complete. Upserted ${items.length} items (created~${created}, updated~${updated}). Total in DB: ${total}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
