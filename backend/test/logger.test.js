const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const test = require("node:test");

const {
  formatEntry,
  logger,
  requestLogger,
  sanitizeMeta
} = require("../utils/logger");

test("sanitizeMeta redacts sensitive credentials and extracts Error messages", () => {
  const cleaned = sanitizeMeta({
    userId: "u1",
    password: "secret-password",
    token: "jwt-token",
    error: new Error("Something broke")
  });

  assert.equal(cleaned.userId, "u1");
  assert.equal(cleaned.password, "[REDACTED]");
  assert.equal(cleaned.token, "[REDACTED]");
  assert.equal(cleaned.error, "Something broke");
});

test("formatEntry outputs structured JSON log lines", () => {
  const line = formatEntry("INFO", "task.created", { taskId: "t1", assigneeCount: 2 });
  const parsed = JSON.parse(line);
  assert.equal(parsed.level, "INFO");
  assert.equal(parsed.event, "task.created");
  assert.equal(parsed.taskId, "t1");
  assert.equal(parsed.assigneeCount, 2);
  assert.ok(Date.parse(parsed.timestamp));
});

test("logger writes app.log and error.log inside LOG_DIR", (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulsework-logs-"));
  const originalLogDir = process.env.LOG_DIR;
  const originalDisabled = process.env.DISABLE_FILE_LOGGING;
  process.env.LOG_DIR = tempDir;
  delete process.env.DISABLE_FILE_LOGGING;

  t.after(() => {
    if (originalLogDir === undefined) delete process.env.LOG_DIR;
    else process.env.LOG_DIR = originalLogDir;
    if (originalDisabled === undefined) delete process.env.DISABLE_FILE_LOGGING;
    else process.env.DISABLE_FILE_LOGGING = originalDisabled;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  logger.info("test.info_event", { ok: true });
  logger.error("test.error_event", { reason: "boom" });

  const appLog = fs.readFileSync(path.join(tempDir, "app.log"), "utf8");
  const errorLog = fs.readFileSync(path.join(tempDir, "error.log"), "utf8");
  assert.match(appLog, /test\.info_event/);
  assert.match(appLog, /test\.error_event/);
  assert.doesNotMatch(errorLog, /test\.info_event/);
  assert.match(errorLog, /test\.error_event/);
});

test("requestLogger logs completed HTTP requests with status and userId", (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pulsework-reqlog-"));
  const originalLogDir = process.env.LOG_DIR;
  process.env.LOG_DIR = tempDir;
  t.after(() => {
    if (originalLogDir === undefined) delete process.env.LOG_DIR;
    else process.env.LOG_DIR = originalLogDir;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const req = {
    method: "POST",
    originalUrl: "/api/tasks",
    ip: "127.0.0.1",
    user: { id: "user-42" }
  };
  const res = new EventEmitter();
  res.statusCode = 201;

  let nextCalled = false;
  requestLogger(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  res.emit("finish");
  const appLog = fs.readFileSync(path.join(tempDir, "app.log"), "utf8");
  assert.match(appLog, /http\.request/);
  assert.match(appLog, /"statusCode":201/);
  assert.match(appLog, /"userId":"user-42"/);
});
