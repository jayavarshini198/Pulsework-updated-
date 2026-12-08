 
const express = require("express");
const http = require("http");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const { Server } = require("socket.io");
const { authenticateSocket } = require("./middleware/socketAuth");
const { logger, requestLogger } = require("./utils/logger");

dotenv.config();

const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174"
];
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(express.json());
app.use(requestLogger);
app.set("io", io);

io.use(authenticateSocket);
io.on("connection", (socket) => {
  socket.join(`user:${socket.data.user.id}`);
  logger.info("socket.connected", { userId: socket.data.user.id, role: socket.data.user.role });
  socket.on("disconnect", (reason) => {
    logger.info("socket.disconnected", { userId: socket.data.user.id, reason });
  });
});

// Home route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Pulsework AI Backend is Running!"
  });
});

// Authentication routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/employees", require("./routes/employeeRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));
app.use("/api/ai", require("./routes/aiRoutes"));
app.use("/api/announcements", require("./routes/announcementRoutes"));

// Start server
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  mongoose.connect(process.env.MONGO_URI)
    .then(() => {
      logger.info("db.connected", { database: mongoose.connection.name });
      server.listen(PORT, () => {
        logger.info("server.started", { port: PORT });
      });
    })
    .catch((error) => {
      logger.error("db.connection_failed", { error });
      process.exitCode = 1;
    });
}

module.exports = { app, io, server };
