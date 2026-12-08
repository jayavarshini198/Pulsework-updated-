const express = require("express");
const { chatWithAssistant, createTaskDraft, getAiStatus } = require("../controllers/aiController");
const { authorize, protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/status", protect, getAiStatus);
router.post("/chat", protect, chatWithAssistant);
router.post("/task-draft", protect, authorize("manager"), createTaskDraft);

module.exports = router;
