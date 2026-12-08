
const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      default: ""
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    assignedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium"
    },

    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending"
    },

    dueDate: {
      type: Date,
      required: true
    },

    attachment: {
      url: {
        type: String,
        default: ""
      },
      publicId: {
        type: String,
        default: ""
      },
      resourceType: {
        type: String,
        default: "image"
      },
      storage: {
        type: String,
        enum: ["cloudinary", "local"],
        default: "cloudinary"
      },
      localFileName: {
        type: String,
        default: ""
      },
      originalName: {
        type: String,
        default: ""
      }
    },

    aiGenerated: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Task", taskSchema);
