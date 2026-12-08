
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true
    },

    role: {
      type: String,
      enum: ["manager", "employee"],
      default: "employee"
    },

    profileImage: {
      type: String,
      default: ""
    },

    profileImageStorage: {
      type: String,
      enum: ["cloudinary", "local"],
      default: "cloudinary"
    },

    profileImageLocalFileName: {
      type: String,
      default: ""
    },

    cloudinaryPublicId: {
      type: String,
      default: ""
    },

    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    isActive: {
      type: Boolean,
      default: true
    },

    tokenVersion: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);
