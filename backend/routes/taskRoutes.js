const express = require("express");
const {
  createTask,
  deleteTask,
  downloadTaskAttachment,
  listTasks,
  updateTaskStatus
} = require("../controllers/taskController");
const { authorize, protect } = require("../middleware/authMiddleware");
const { singleUpload } = require("../middleware/uploadMiddleware");

const router = express.Router();

router.get("/", protect, listTasks);
router.post("/", protect, authorize("manager"), singleUpload("attachment"), createTask);
router.get("/:id/attachment", protect, downloadTaskAttachment);
router.patch("/:id/status", protect, updateTaskStatus);
router.delete("/:id", protect, authorize("manager"), deleteTask);

module.exports = router;
