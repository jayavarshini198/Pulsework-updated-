const mongoose = require("mongoose");
const Task = require("../models/Task");
const User = require("../models/User");
const { deleteAsset, isConfigured, uploadBuffer } = require("../services/cloudinaryService");
const { deleteLocalFile, getLocalFilePath, saveLocalFile } = require("../services/localFileService");
const { access } = require("fs/promises");
const { constants } = require("fs");
const { logger } = require("../utils/logger");

const taskStatuses = ["Pending", "In Progress", "Completed"];
const taskPriorities = ["Low", "Medium", "High"];

function normalizeRequestedAssignees(body = {}) {
  const raw = body.assignedUsers !== undefined ? body.assignedUsers : body.assignedTo;
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((id) => (typeof id === "string" ? id.trim() : id)).filter(Boolean))];
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return [...new Set(parsed.map((id) => (typeof id === "string" ? id.trim() : id)).filter(Boolean))];
        }
      } catch {
        // Fall through to comma-separated handling
      }
    }
    return [...new Set(trimmed.split(",").map((id) => id.trim()).filter(Boolean))];
  }
  return [];
}

function emitToTaskMembers(io, task, event, payload = task) {
  const assignees = task.assignedUsers?.length ? task.assignedUsers : [task.assignedTo];
  const memberIds = [task.createdBy, ...assignees]
    .map((member) => member?._id || member)
    .filter(Boolean);
  const rooms = new Set(memberIds.map((id) => `user:${id}`));

  rooms.forEach((room) => io.to(room).emit(event, payload));
}

exports.listTasks = async (req, res) => {
  try {
    const filter = req.user.role === "manager"
      ? { createdBy: req.user.id }
      : { $or: [{ assignedTo: req.user.id }, { assignedUsers: req.user.id }] };

    const tasks = await Task.find(filter)
      .populate("assignedTo", "name email")
      .populate("assignedUsers", "name email")
      .sort({ dueDate: 1, createdAt: -1 });

    res.json({ success: true, tasks });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createTask = async (req, res) => {
  let uploadedAttachment;
  let taskSaved = false;

  try {
    const { title, description, priority, dueDate } = req.body || {};
    const assignedToIds = normalizeRequestedAssignees(req.body);

    if (
      typeof title !== "string"
      || !title.trim()
      || title.length > 120
      || assignedToIds.length === 0
      || assignedToIds.length > 25
      || assignedToIds.some((id) => typeof id !== "string")
      || !dueDate
      || (description !== undefined && typeof description !== "string")
      || (typeof description === "string" && description.length > 2000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Title, assignee and due date are required."
      });
    }

    if (assignedToIds.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({
        success: false,
        message: "Select valid team users."
      });
    }

    if (Number.isNaN(Date.parse(dueDate))) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid due date."
      });
    }

    if (priority && !taskPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Select a valid priority."
      });
    }

    const matchingEmployees = await User.find({
      _id: { $in: assignedToIds },
      managerId: req.user.id,
      role: "employee",
      isActive: true
    });

    const employeesById = new Map(
      matchingEmployees.map((employee) => [employee._id.toString(), employee])
    );
    if (employeesById.size !== assignedToIds.length) {
      return res.status(400).json({
        success: false,
        message: "Select active Users who belong to your team."
      });
    }
    const employees = assignedToIds.map((id) => employeesById.get(id));

    if (req.file && isConfigured()) {
      try {
        uploadedAttachment = {
          ...await uploadBuffer(req.file.buffer, {
            folder: "pulsework/task-attachments"
          }),
          storage: "cloudinary"
        };
      } catch (error) {
        console.error("Cloudinary attachment upload unavailable; using local storage:", error.message);
      }
    }

    if (req.file && !uploadedAttachment) {
      uploadedAttachment = {
        ...await saveLocalFile(req.file.buffer, req.file.mimetype),
        storage: "local"
      };
    }

    const taskId = new mongoose.Types.ObjectId();
    const task = await Task.create({
      _id: taskId,
      title: title.trim(),
      description: description || "",
      assignedTo: employees[0]._id,
      assignedUsers: employees.map((employee) => employee._id),
      createdBy: req.user.id,
      priority: priority || "Medium",
      dueDate: new Date(dueDate),
      aiGenerated: req.body.aiGenerated === "true" || req.body.aiGenerated === true,
      attachment: uploadedAttachment
        ? {
          url: uploadedAttachment.storage === "local"
            ? `/api/tasks/${taskId}/attachment`
            : uploadedAttachment.secure_url,
          publicId: uploadedAttachment.public_id || "",
          resourceType: uploadedAttachment.resource_type || "local",
          storage: uploadedAttachment.storage,
          localFileName: uploadedAttachment.fileName || "",
          originalName: req.file.originalname.replace(/[^\w.-]+/g, "_").slice(0, 120)
        }
        : undefined
    });
    taskSaved = true;

    await task.populate("assignedTo", "name email");
    await task.populate("assignedUsers", "name email");
    emitToTaskMembers(req.app.get("io"), task, "task:assigned");
    logger.info("task.created", {
      taskId: task._id.toString(),
      createdBy: req.user.id,
      assigneeCount: employees.length,
      priority: task.priority
    });

    res.status(201).json({ success: true, task });
  } catch (error) {
    if (!taskSaved && uploadedAttachment?.storage === "local" && uploadedAttachment.fileName) {
      try {
        await deleteLocalFile(uploadedAttachment.fileName);
      } catch (cleanupError) {
        console.error("Local task attachment cleanup failed:", cleanupError);
      }
    } else if (!taskSaved && uploadedAttachment?.public_id) {
      try {
        await deleteAsset(uploadedAttachment.public_id, uploadedAttachment.resource_type);
      } catch (cleanupError) {
        console.error("Task attachment cleanup failed:", cleanupError);
      }
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Task details are invalid."
      });
    }

    console.error("Create task failed:", error);
    res.status(error.message.includes("not configured") ? 503 : 502).json({
      success: false,
      message: error.message.includes("not configured")
        ? error.message
        : "Unable to create the task."
    });
  }
};

exports.downloadTaskAttachment = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Select a valid task." });
  }

  try {
    const task = await Task.findById(req.params.id)
      .select("createdBy assignedTo assignedUsers attachment");

    if (!task || task.attachment?.storage !== "local") {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const isOwner = req.user.role === "manager"
      ? task.createdBy.toString() === req.user.id
      : task.assignedTo.toString() === req.user.id
        || task.assignedUsers?.some((userId) => userId.toString() === req.user.id);
    if (!isOwner) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const filePath = getLocalFilePath(task.attachment.localFileName);
    if (!filePath) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    try {
      await access(filePath, constants.R_OK);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ success: false, message: "Attachment not found." });
      }
      throw error;
    }

    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    return res.download(filePath, task.attachment.originalName || "attachment", (error) => {
      if (error && !res.headersSent) {
        console.error("Task attachment download failed:", error);
        res.status(500).json({ success: false, message: "Unable to download this attachment." });
      }
    });
  } catch (error) {
    console.error("Task attachment lookup failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load this attachment."
    });
  }
};

exports.updateTaskStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!taskStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Select a valid task status."
      });
    }

    const ownership = req.user.role === "manager"
      ? { createdBy: req.user.id }
      : { $or: [{ assignedTo: req.user.id }, { assignedUsers: req.user.id }] };

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, ...ownership },
      { $set: { status } },
      { returnDocument: "after", runValidators: true }
    ).populate("assignedTo", "name email").populate("assignedUsers", "name email");

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found."
      });
    }

    emitToTaskMembers(req.app.get("io"), task, "task:updated");
    logger.info("task.status_updated", {
      taskId: task._id.toString(),
      updatedBy: req.user.id,
      status: task.status
    });
    res.json({ success: true, task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findOne({
      _id: req.params.id,
      createdBy: req.user.id
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found."
      });
    }

    if (task.attachment?.storage === "local" && task.attachment.localFileName) {
      await deleteLocalFile(task.attachment.localFileName);
    } else if (task.attachment?.publicId) {
      await deleteAsset(task.attachment.publicId, task.attachment.resourceType);
    }
    await task.deleteOne();

    emitToTaskMembers(req.app.get("io"), task, "task:deleted", {
      _id: task._id.toString()
    });
    logger.info("task.deleted", {
      taskId: task._id.toString(),
      deletedBy: req.user.id
    });
    res.json({ success: true, message: "Task deleted." });
  } catch (error) {
    logger.error("task.delete_failed", { error, taskId: req.params.id });
    res.status(502).json({ success: false, message: "Unable to delete the task." });
  }
};
