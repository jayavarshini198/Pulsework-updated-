
const express = require("express");
const router = express.Router();

const {
  register,
  login,
  getMe,
  getProfileImage,
  updateProfileImage
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");
const { imageTypes, singleUpload } = require("../middleware/uploadMiddleware");

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.get("/profile-image/:fileName", protect, getProfileImage);
router.put("/profile-image", protect, singleUpload("image", imageTypes), updateProfileImage);

module.exports = router;
