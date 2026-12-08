const mongoose = require("mongoose");

const loginAttemptSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true
    },
    failedAttempts: {
      type: Number,
      default: 0
    },
    lastAttemptAt: {
      type: Date,
      default: Date.now
    },
    lockedUntil: {
      type: Date,
      default: null
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("LoginAttempt", loginAttemptSchema);
