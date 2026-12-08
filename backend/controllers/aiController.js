const Task = require("../models/Task");
const {
  createLocalTaskDraft,
  createLocalAssistantReply,
  generateAssistantReply,
  generateTaskDraft,
  isConfigured
} = require("../services/geminiService");
const { isConfigured: isCloudinaryConfigured } = require("../services/cloudinaryService");
const { logger } = require("../utils/logger");

exports.getAiStatus = (req, res) => {
  const geminiConfigured = isConfigured();
  return res.json({
    success: true,
    provider: geminiConfigured ? "gemini" : "local",
    geminiConfigured,
    cloudinaryConfigured: isCloudinaryConfigured()
  });
};

exports.chatWithAssistant = async (req, res) => {
  const { message, history = [] } = req.body || {};
  if (
    typeof message !== "string"
    || !message.trim()
    || message.length > 1200
    || !Array.isArray(history)
    || history.length > 10
    || history.some((item) => (
      !item
      || !["user", "assistant"].includes(item.role)
      || typeof item.content !== "string"
      || !item.content.trim()
      || item.content.length > 1200
    ))
  ) {
    return res.status(400).json({
      success: false,
      message: "Send a message up to 1,200 characters and at most 10 recent chat messages."
    });
  }

  try {
    const filter = req.user.role === "manager"
      ? { createdBy: req.user.id }
      : { $or: [{ assignedTo: req.user.id }, { assignedUsers: req.user.id }] };
    const tasks = await Task.find(filter)
      .select("title description status priority dueDate assignedTo assignedUsers")
      .populate("assignedTo", "name email")
      .populate("assignedUsers", "name email")
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(25)
      .lean();

    if (!isConfigured()) {
      logger.info("ai.chat_local", { userId: req.user.id, taskCount: tasks.length });
      return res.json({
        success: true,
        provider: "local",
        reply: createLocalAssistantReply(message.trim(), tasks, req.user)
      });
    }

    try {
      const reply = await generateAssistantReply(message.trim(), history, tasks);
      logger.info("ai.chat_gemini", { userId: req.user.id, taskCount: tasks.length });
      return res.json({ success: true, provider: "gemini", reply });
    } catch (geminiError) {
      logger.warn("ai.chat_gemini_fallback", {
        userId: req.user.id,
        error: geminiError.message
      });
      return res.json({
        success: true,
        provider: "local",
        reply: createLocalAssistantReply(message.trim(), tasks, req.user)
      });
    }
  } catch (error) {
    logger.error("ai.chat_failed", { userId: req.user.id, error });
    return res.status(502).json({
      success: false,
      message: "The AI assistant is temporarily unavailable. Please try again."
    });
  }
};

exports.createTaskDraft = async (req, res) => {
  const { goal, context = "" } = req.body || {};

  if (
    typeof goal !== "string"
    || !goal.trim()
    || goal.length > 500
    || typeof context !== "string"
    || context.length > 1000
  ) {
    return res.status(400).json({
      success: false,
      message: "Provide a goal (up to 500 characters) and context (up to 1,000 characters)."
    });
  }

  try {
    if (!isConfigured()) {
      logger.info("ai.task_draft_local", { userId: req.user.id });
      return res.json({
        success: true,
        provider: "local",
        draft: createLocalTaskDraft(goal, context)
      });
    }

    try {
      const draft = await generateTaskDraft(goal.trim(), context.trim());
      logger.info("ai.task_draft_gemini", { userId: req.user.id });
      return res.json({ success: true, provider: "gemini", draft });
    } catch (geminiError) {
      logger.warn("ai.task_draft_gemini_fallback", {
        userId: req.user.id,
        error: geminiError.message
      });
      return res.json({
        success: true,
        provider: "local",
        draft: createLocalTaskDraft(goal, context)
      });
    }
  } catch (error) {
    logger.error("ai.task_draft_failed", { userId: req.user.id, error });
    return res.status(502).json({
      success: false,
      message: "Task drafting failed. Please try again."
    });
  }
};
