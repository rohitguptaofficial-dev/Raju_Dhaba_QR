const mongoose = require("mongoose");

let connectionPromise;

const connectDB = () => {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose.connection);
  }

  if (!connectionPromise) {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      return Promise.reject(new Error("MONGO_URI is not defined"));
    }
    connectionPromise = mongoose.connect(uri).catch((err) => {
      connectionPromise = undefined;
      throw err;
    });
  }

  return connectionPromise;
};

module.exports = connectDB;
