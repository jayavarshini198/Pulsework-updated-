const Announcement = require("../models/Announcement");
const { logger } = require("../utils/logger");

exports.listAnnouncements = async (req, res) => {
  try {
    const announcements = await Announcement.find()
      .sort({ createdAt: -1 })
      .limit(30)
      .select("message senderName createdAt")
      .lean();

    return res.json({ success: true, announcements });
  } catch (error) {
    console.error("List announcements failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load announcements."
    });
  }
};

exports.createAnnouncement = async (req, res) => {
  const message = typeof (req.body || {}).message === "string"
    ? req.body.message.trim()
    : "";

  if (!message || message.length > 1000) {
    return res.status(400).json({
      success: false,
      message: "Enter an announcement with 1 to 1,000 characters."
    });
  }

  try {
    const announcement = await Announcement.create({
      message,
      senderName: req.user.name,
      createdBy: req.user.id
    });
    const payload = {
      _id: announcement._id,
      message: announcement.message,
      senderName: announcement.senderName,
      createdAt: announcement.createdAt
    };

    req.app.get("io").emit("announcement:new", payload);
    logger.info("announcement.created", {
      announcementId: announcement._id.toString(),
      createdBy: req.user.id
    });

    return res.status(201).json({
      success: true,
      announcement: payload
    });
  } catch (error) {
    console.error("Create announcement failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send the announcement."
    });
  }
};
