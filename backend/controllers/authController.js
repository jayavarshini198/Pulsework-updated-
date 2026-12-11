const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { deleteAsset, isConfigured, uploadBuffer } = require("../services/cloudinaryService");
const { deleteLocalFile, getLocalFilePath, saveLocalFile } = require("../services/localFileService");
const { logger } = require("../utils/logger");
const {
  clearLoginFailures,
  getEarliestActiveLock,
  getIpAttemptKey,
  getLoginAttemptKey,
  getRemainingLockSeconds,
  recordLoginFailure
} = require("../services/loginAttemptService");

const generateToken = (user) => jwt.sign(
  { id: user._id, role: user.role, version: user.tokenVersion || 0 },
  process.env.JWT_SECRET,
  { expiresIn: "7d" }
);

function authPayload(user) {
  return {
    token: generateToken(user),
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage
    }
  };
}

function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

exports.register = async (req, res) => {
  try {
    const body = req.body || {};
    const { name, password, confirmPassword } = body;
    const email = normalizeEmail(body.email);

    if (
      typeof name !== "string"
      || !name.trim()
      || !isValidEmail(email)
      || typeof password !== "string"
      || typeof confirmPassword !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match."
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered."
      });
    }

    const initialAdminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
    const admin = await User.findOne({
      role: "manager",
      isActive: true
    }).sort({ createdAt: 1 });

    if (!admin && (!initialAdminEmail || email !== initialAdminEmail)) {
      return res.status(403).json({
        success: false,
        message: "Only the configured initial Admin can create the first account."
      });
    }

    const user = await User.create({
      name: name.trim(),
      email,
      password: await bcrypt.hash(password, 12),
      role: admin ? "employee" : "manager",
      managerId: admin ? admin._id : null
    });

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      ...authPayload(user)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already registered."
      });
    }

    logger.error("auth.register_error", { error });
    return res.status(500).json({
      success: false,
      message: "Registration failed."
    });
  }
};

exports.login = async (req, res) => {
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const { password } = body;
    const clientIp = req.ip || req.socket?.remoteAddress || "";
    const ipKey = getIpAttemptKey(clientIp);
    const accountKey = email ? getLoginAttemptKey(email, clientIp) : null;
    const now = new Date();

    const activeLock = await getEarliestActiveLock([accountKey, ipKey], now);
    if (activeLock) {
      const retryAfterSeconds = getRemainingLockSeconds(activeLock, now);
      res.set("Retry-After", String(retryAfterSeconds));
      logger.warn("auth.login_blocked_locked", {
        identifier: (accountKey || ipKey).slice(0, 12),
        retryAfterSeconds
      });
      return res.status(429).json({
        success: false,
        code: "LOGIN_LOCKED",
        retryAfterSeconds,
        message: "Too many invalid login attempts. Try logging in after 3 minutes."
      });
    }

    if (!email || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Email/username and password are required."
      });
    }

    const user = isValidEmail(email) ? await User.findOne({ email }) : null;
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.password))) {
      const updates = [recordLoginFailure(ipKey, now)];
      if (accountKey) updates.push(recordLoginFailure(accountKey, now));
      const results = await Promise.all(updates);
      const maxAttempts = Math.max(...results.map((item) => item.failedAttempts || 0));
      const lockDate = results.find((item) => item.lockedUntil && item.lockedUntil > now)?.lockedUntil || null;
      const locked = Boolean(lockDate);

      logger.warn(locked ? "auth.login_locked" : "auth.login_failed", {
        identifier: (accountKey || ipKey).slice(0, 12),
        failedAttempts: maxAttempts,
        reason: !user ? "invalid_username" : !user.isActive ? "inactive_account" : "invalid_password"
      });

      if (locked) {
        const retryAfterSeconds = getRemainingLockSeconds(lockDate, now);
        res.set("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({
          success: false,
          code: "LOGIN_LOCKED",
          retryAfterSeconds,
          message: "Too many invalid login attempts. Try logging in after 3 minutes."
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    await clearLoginFailures(accountKey, ipKey);
    logger.info("auth.login_success", {
      userId: user._id.toString(),
      role: user.role
    });

    return res.json({
      success: true,
      message: "Login successful.",
      ...authPayload(user)
    });
  } catch (error) {
    logger.error("auth.login_error", { error });
    return res.status(500).json({
      success: false,
      message: "Login failed."
    });
  }
};

exports.updateProfileImage = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "Choose an image to upload." });
  }

  let uploadedImage;
  let profileSaved = false;
  let warning = "";

  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (isConfigured()) {
      try {
        const cloudImage = await uploadBuffer(req.file.buffer, {
          folder: "pulsework/profile-images",
          resource_type: "image"
        });
        uploadedImage = {
          storage: "cloudinary",
          url: cloudImage.secure_url,
          publicId: cloudImage.public_id,
          resourceType: cloudImage.resource_type
        };
      } catch (error) {
        console.error("Cloudinary profile upload unavailable; using local storage:", error.message);
        warning = "Cloudinary is unavailable; your photo was stored locally on this server.";
      }
    } else {
      warning = "Cloudinary is not configured; your photo was stored locally on this server.";
    }

    if (!uploadedImage) {
      const localImage = await saveLocalFile(req.file.buffer, req.file.mimetype);
      uploadedImage = {
        storage: "local",
        fileName: localImage.fileName,
        url: `/api/auth/profile-image/${localImage.fileName}`
      };
    }

    const previousPublicId = user.cloudinaryPublicId;
    const previousStorage = user.profileImageStorage;
    const previousLocalFileName = user.profileImageLocalFileName;
    user.profileImage = uploadedImage.url;
    user.profileImageStorage = uploadedImage.storage;
    user.profileImageLocalFileName = uploadedImage.fileName || "";
    user.cloudinaryPublicId = uploadedImage.publicId || "";
    await user.save();
    profileSaved = true;

    if (previousStorage === "local" && previousLocalFileName) {
      try {
        await deleteLocalFile(previousLocalFileName);
      } catch (error) {
        console.error("Previous local profile image cleanup failed:", error);
        warning = "Photo updated, but the previous local image could not be removed.";
      }
    } else if (previousPublicId) {
      try {
        await deleteAsset(previousPublicId, "image");
      } catch (error) {
        console.error("Previous profile image cleanup failed:", error);
        warning = "Profile photo updated, but the previous image could not be removed.";
      }
    }

    return res.json({
      success: true,
      profileImage: user.profileImage,
      warning
    });
  } catch (error) {
    if (uploadedImage?.storage === "local" && uploadedImage.fileName && !profileSaved) {
      try {
        await deleteLocalFile(uploadedImage.fileName);
      } catch (cleanupError) {
        console.error("New local profile image cleanup failed:", cleanupError);
      }
    } else if (uploadedImage?.publicId && !profileSaved) {
      try {
        await deleteAsset(uploadedImage.publicId, uploadedImage.resourceType);
      } catch (cleanupError) {
        console.error("New profile image cleanup failed:", cleanupError);
      }
    }

    console.error("Profile image upload failed:", error);
    return res.status(error.message.includes("not configured") ? 503 : 502).json({
      success: false,
      message: error.message.includes("not configured")
        ? error.message
        : "Unable to upload the profile image."
    });
  }
};

exports.getProfileImage = async (req, res) => {
  const filePath = getLocalFilePath(req.params.fileName);
  if (!filePath) {
    return res.status(404).json({ success: false, message: "Profile photo not found." });
  }

  try {
    const owner = await User.findOne({
      profileImageLocalFileName: req.params.fileName,
      profileImageStorage: "local"
    }).select("_id managerId");
    if (!owner) {
      return res.status(404).json({ success: false, message: "Profile photo not found." });
    }

    const viewer = await User.findById(req.user.id).select("managerId");
    const sameTeam = viewer?.managerId
      && owner.managerId
      && viewer.managerId.toString() === owner.managerId.toString();
    const canView = owner._id.toString() === req.user.id
      || owner.managerId?.toString() === req.user.id
      || sameTeam;
    if (!canView) {
      return res.status(404).json({ success: false, message: "Profile photo not found." });
    }

    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    return res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) {
        if (error.code === "ENOENT") {
          res.status(404).json({ success: false, message: "Profile photo not found." });
          return;
        }
        console.error("Profile photo delivery failed:", error);
        res.status(500).json({ success: false, message: "Unable to load this profile photo." });
      }
    });
  } catch (error) {
    console.error("Profile photo lookup failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load this profile photo."
    });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password -tokenVersion");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    return res.json({ success: true, user });
  } catch (error) {
    console.error("Get Profile Error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch user profile."
    });
  }
};
