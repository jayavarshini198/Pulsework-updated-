const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { logger } = require("../utils/logger");

async function authenticateSocket(socket, next) {
  const token = socket.handshake.auth?.token;
  if (!token) {
    logger.warn("socket.auth_missing_token", {});
    return next(new Error("Authentication required."));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    logger.warn("socket.auth_invalid_token", {});
    return next(new Error("Invalid or expired session."));
  }

  try {
    const user = await User.findById(decoded.id).select("name role isActive tokenVersion");
    const tokenVersion = typeof decoded.version === "number" ? decoded.version : 0;
    if (!user || !user.isActive || tokenVersion !== user.tokenVersion) {
      logger.warn("socket.auth_inactive_or_revoked", { userId: decoded.id });
      return next(new Error("This account is not active."));
    }

    socket.data.user = {
      id: user._id.toString(),
      name: user.name,
      role: user.role
    };
    return next();
  } catch (error) {
    logger.error("socket.auth_failed", { error });
    return next(new Error("Unable to authenticate this connection."));
  }
}

module.exports = { authenticateSocket };
