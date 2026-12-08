
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const protect = async (req, res, next) => {
  let decoded;
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Token missing."
      });
    }

    const token = authHeader.split(" ")[1];
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
  }

  if (!mongoose.isValidObjectId(decoded.id)) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
  }

  try {
    const user = await User.findById(decoded.id).select("name role isActive tokenVersion");
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "This account is not active."
      });
    }

    const tokenVersion = typeof decoded.version === "number" ? decoded.version : 0;
    if (tokenVersion !== user.tokenVersion) {
      return res.status(401).json({
        success: false,
        message: "Your session has expired. Please sign in again."
      });
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      role: user.role
    };

    return next();
  } catch (error) {
    console.error("Authentication user lookup failed:", error);
    return res.status(503).json({
      success: false,
      message: "Unable to verify your account right now."
    });
  }
};

// Role-based authorization
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission"
      });
    }

    next();
  };
};

module.exports = { protect, authorize };
