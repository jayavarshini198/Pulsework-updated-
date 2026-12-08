const fs = require("fs");
const path = require("path");

const DEFAULT_LOG_DIR = path.resolve(__dirname, "../logs");

function resolveLogDir() {
  return process.env.LOG_DIR ? path.resolve(process.env.LOG_DIR) : DEFAULT_LOG_DIR;
}

function sanitizeMeta(meta = {}) {
  if (!meta || typeof meta !== "object") return {};
  const redactedKeys = new Set(["password", "confirmPassword", "token", "authorization", "jwt"]);
  const cleaned = {};
  for (const [key, value] of Object.entries(meta)) {
    if (redactedKeys.has(key.toLowerCase())) {
      cleaned[key] = "[REDACTED]";
    } else if (value instanceof Error) {
      cleaned[key] = value.message;
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function formatEntry(level, event, meta = {}) {
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitizeMeta(meta)
  });
}

function appendLogFile(fileName, line) {
  if (process.env.DISABLE_FILE_LOGGING === "true") return;
  try {
    const logDir = resolveLogDir();
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(path.join(logDir, fileName), `${line}\n`, "utf8");
  } catch {
    // Keep app running if log directory is read-only
  }
}

function writeLog(level, event, meta = {}) {
  const line = formatEntry(level, event, meta);
  if (level === "ERROR") {
    console.error(line);
    appendLogFile("error.log", line);
  } else if (level === "WARN") {
    console.warn(line);
  } else {
    console.info(line);
  }
  appendLogFile("app.log", line);
  return line;
}

const logger = {
  info: (event, meta) => writeLog("INFO", event, meta),
  warn: (event, meta) => writeLog("WARN", event, meta),
  error: (event, meta) => writeLog("ERROR", event, meta)
};

function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    const level = res.statusCode >= 500 ? "ERROR" : res.statusCode >= 400 ? "WARN" : "INFO";
    writeLog(level, "http.request", {
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs,
      ip: req.ip || req.socket?.remoteAddress || "",
      userId: req.user?.id || null
    });
  });
  next();
}

module.exports = {
  formatEntry,
  logger,
  requestLogger,
  resolveLogDir,
  sanitizeMeta
};
