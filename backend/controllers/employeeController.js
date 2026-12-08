const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const { logger } = require("../utils/logger");

exports.listEmployees = async (req, res) => {
  try {
    const [employees, unassignedEmployees] = await Promise.all([
      User.find({ managerId: req.user.id })
        .select("name email role profileImage isActive createdAt")
        .sort({ createdAt: -1 }),
      User.find({ managerId: null, role: "employee", isActive: true })
        .select("name email role profileImage isActive createdAt")
        .sort({ createdAt: -1 })
    ]);

    res.json({ success: true, employees, unassignedEmployees });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.claimEmployee = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Select a valid user." });
  }

  try {
    const employee = await User.findOneAndUpdate(
      {
        _id: req.params.id,
        managerId: null,
        role: "employee",
        isActive: true
      },
      { $set: { managerId: req.user.id } },
      { returnDocument: "after", runValidators: true }
    ).select("name email role profileImage isActive createdAt");

    if (!employee) {
      return res.status(409).json({
        success: false,
        message: "This user is no longer available to add."
      });
    }

    return res.json({ success: true, employee });
  } catch (error) {
    console.error("Claim user failed:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to add this user to your team."
    });
  }
};

exports.createEmployee = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (
      typeof name !== "string"
      || !name.trim()
      || typeof email !== "string"
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof password !== "string"
      || !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingEmployee = await User.findOne({ email: normalizedEmail });

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    const employee = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
      role: "employee",
      managerId: req.user.id
    });

    logger.info("employee.created", {
      employeeId: employee._id.toString(),
      managerId: req.user.id
    });

    res.status(201).json({
      success: true,
      message: "User created successfully.",
      employee: {
        id: employee._id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
        createdAt: employee.createdAt
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    console.error("Create user failed:", error);
    res.status(500).json({ success: false, message: "Unable to create this user." });
  }
};

exports.updateEmployee = async (req, res) => {
  const { name, email, password, role, isActive } = req.body || {};
  const hasName = name !== undefined;
  const hasEmail = email !== undefined;
  const hasPassword = password !== undefined && password !== "";
  const hasRole = role !== undefined;
  const hasStatus = isActive !== undefined;

  if (!hasName && !hasEmail && !hasPassword && !hasRole && !hasStatus) {
    return res.status(400).json({
      success: false,
      message: "Provide at least one account field to update."
    });
  }

  if (hasName && (typeof name !== "string" || !name.trim())) {
    return res.status(400).json({ success: false, message: "Enter a valid name." });
  }

  const normalizedEmail = hasEmail && typeof email === "string"
    ? email.trim().toLowerCase()
    : "";
  if (hasEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ success: false, message: "Enter a valid email address." });
  }

  if (hasPassword && (typeof password !== "string" || password.length < 8)) {
    return res.status(400).json({
      success: false,
      message: "A new password must contain at least 8 characters."
    });
  }

  if (hasRole && !["manager", "employee"].includes(role)) {
    return res.status(400).json({ success: false, message: "Select a valid account role." });
  }

  if (hasStatus && typeof isActive !== "boolean") {
    return res.status(400).json({ success: false, message: "Select a valid account status." });
  }

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Select a valid user." });
  }

  try {
    const user = await User.findOne({
      _id: req.params.id,
      managerId: req.user.id
    });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found in your team." });
    }

    if (hasEmail && normalizedEmail !== user.email) {
      const emailInUse = await User.exists({
        email: normalizedEmail,
        _id: { $ne: user._id }
      });
      if (emailInUse) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists."
        });
      }
      user.email = normalizedEmail;
    }
    if (hasName) user.name = name.trim();
    if (hasPassword) {
      user.password = await bcrypt.hash(password, 12);
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    if (hasRole) user.role = role;
    if (hasStatus) user.isActive = isActive;
    await user.save();

    const updatedUser = {
      _id: user._id,
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage,
      isActive: user.isActive,
      createdAt: user.createdAt
    };
    const io = req.app.get("io");
    const userRoom = `user:${user._id}`;
    if (user.isActive) {
      if (hasPassword) {
        io.to(userRoom).emit("session:revoked");
        io.in(userRoom).disconnectSockets(true);
      } else {
        io.to(userRoom).emit("user:updated", updatedUser);
      }
    } else {
      io.to(userRoom).emit("account:deactivated");
      io.in(userRoom).disconnectSockets(true);
    }

    logger.info("employee.updated", {
      employeeId: user._id.toString(),
      updatedBy: req.user.id,
      isActive: user.isActive,
      role: user.role
    });

    return res.json({ success: true, user: updatedUser });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists."
      });
    }

    console.error("Update user failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update this user." });
  }
};

exports.deactivateEmployee = async (req, res) => {
  try {
    const result = await User.updateOne(
      {
        _id: req.params.id,
        managerId: req.user.id,
        isActive: true
      },
      { $set: { isActive: false } }
    );

    if (!result.modifiedCount) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const userRoom = `user:${req.params.id}`;
    const io = req.app.get("io");
    io.to(userRoom).emit("account:deactivated");
    io.in(userRoom).disconnectSockets(true);
    res.json({ success: true, message: "User deactivated." });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
