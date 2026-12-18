const AppError = require("../utils/AppError");

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let error = err;

  // Mongoose bad ObjectId (cast)
  if (err.name === "CastError") {
    error = new AppError(`Invalid ${err.path}`, 400);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    error = new AppError(`${field} already exists`, 400);
  }

  // Mongoose validation
  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((e) => e.message).join(", ");
    error = new AppError(message || "Validation failed", 400);
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    error = new AppError("Not authorized, token invalid", 401);
  }
  if (err.name === "TokenExpiredError") {
    error = new AppError("Not authorized, token expired", 401);
  }

  // Body parser JSON error
  if (err.type === "entity.parse.failed") {
    error = new AppError("Invalid JSON payload", 400);
  }

  const statusCode = error.statusCode || 500;
  const message = error.isOperational ? error.message : "Internal server error";

  if (!error.isOperational) {
    console.error("Unhandled error:", err);
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};

module.exports = errorHandler;
