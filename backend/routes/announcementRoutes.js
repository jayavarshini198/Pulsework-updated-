const express = require("express");
const {
  createAnnouncement,
  listAnnouncements
} = require("../controllers/announcementController");
const { authorize, protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);
router.get("/", listAnnouncements);
router.post("/", authorize("manager"), createAnnouncement);

module.exports = router;
