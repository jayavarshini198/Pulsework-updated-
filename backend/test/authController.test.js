const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const LoginAttempt = require("../models/LoginAttempt");
const { login } = require("../controllers/authController");

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function setupInMemoryAttemptStore(t) {
  const store = new Map();
  const origFindOne = LoginAttempt.findOne;
  const origFindOneAndUpdate = LoginAttempt.findOneAndUpdate;
  const origDeleteMany = LoginAttempt.deleteMany;

  LoginAttempt.findOne = ({ key }) => ({
    select: async () => store.get(key) || null
  });

  LoginAttempt.findOneAndUpdate = async ({ key }) => {
    const now = new Date();
    const existing = store.get(key);
    if (existing?.lockedUntil && existing.lockedUntil > now) {
      return existing;
    }
    const failedAttempts = (existing?.failedAttempts || 0) + 1;
    const lockedUntil = failedAttempts >= 3 ? new Date(now.getTime() + 10 * 60 * 1000) : null;
    const record = { key, failedAttempts, lastAttemptAt: now, lockedUntil };
    store.set(key, record);
    return record;
  };

  LoginAttempt.deleteMany = async ({ key }) => {
    const keys = key?.$in || [];
    keys.forEach((k) => store.delete(k));
    return { deletedCount: keys.length };
  };

  t.after(() => {
    LoginAttempt.findOne = origFindOne;
    LoginAttempt.findOneAndUpdate = origFindOneAndUpdate;
    LoginAttempt.deleteMany = origDeleteMany;
  });

  return store;
}

test("more than 3 invalid password attempts locks login for 10 minutes", async (t) => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
  process.env.DISABLE_FILE_LOGGING = "true";
  setupInMemoryAttemptStore(t);

  const hashedPassword = await bcrypt.hash("CorrectPass123", 4);
  const origUserFindOne = User.findOne;
  User.findOne = async ({ email }) => (
    email === "alice@example.test"
      ? {
        _id: "507f1f77bcf86cd799439011",
        name: "Alice",
        email: "alice@example.test",
        password: hashedPassword,
        role: "employee",
        isActive: true,
        tokenVersion: 0
      }
      : null
  );
  t.after(() => { User.findOne = origUserFindOne; });

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const res = createMockResponse();
    await login({
      ip: "10.0.0.5",
      body: { email: "alice@example.test", password: "WrongPassword" }
    }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
  }

  // 4th attempt (> 3 times) even with correct password is locked for 10 minutes
  const lockedRes = createMockResponse();
  await login({
    ip: "10.0.0.5",
    body: { email: "alice@example.test", password: "CorrectPass123" }
  }, lockedRes);

  assert.equal(lockedRes.statusCode, 429);
  assert.equal(lockedRes.body.code, "LOGIN_LOCKED");
  assert.match(lockedRes.body.message, /try logging in after 10 minutes/i);
  assert.ok(Number(lockedRes.headers["Retry-After"]) > 500);
});

test("more than 3 invalid username attempts from same IP locks login for 10 minutes", async (t) => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
  process.env.DISABLE_FILE_LOGGING = "true";
  setupInMemoryAttemptStore(t);

  const origUserFindOne = User.findOne;
  User.findOne = async () => null;
  t.after(() => { User.findOne = origUserFindOne; });

  const invalidUsernames = ["unknown1", "wrong2@test.com", "nobody3@test.com"];
  for (const username of invalidUsernames) {
    const res = createMockResponse();
    await login({
      ip: "10.0.0.9",
      body: { email: username, password: "SomePassword" }
    }, res);
    assert.equal(res.statusCode, 401);
  }

  const fourthRes = createMockResponse();
  await login({
    ip: "10.0.0.9",
    body: { email: "another4@test.com", password: "SomePassword" }
  }, fourthRes);

  assert.equal(fourthRes.statusCode, 429);
  assert.match(fourthRes.body.message, /try logging in after 10 minutes/i);
});

test("successful login clears prior failed attempts", async (t) => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
  process.env.DISABLE_FILE_LOGGING = "true";
  const store = setupInMemoryAttemptStore(t);

  const hashedPassword = await bcrypt.hash("CorrectPass123", 4);
  const origUserFindOne = User.findOne;
  User.findOne = async () => ({
    _id: "507f1f77bcf86cd799439012",
    name: "Bob",
    email: "bob@example.test",
    password: hashedPassword,
    role: "manager",
    isActive: true,
    tokenVersion: 0
  });
  t.after(() => { User.findOne = origUserFindOne; });

  const failRes = createMockResponse();
  await login({ ip: "10.0.0.15", body: { email: "bob@example.test", password: "Wrong" } }, failRes);
  assert.equal(failRes.statusCode, 401);
  assert.ok(store.size > 0);

  const okRes = createMockResponse();
  await login({ ip: "10.0.0.15", body: { email: "bob@example.test", password: "CorrectPass123" } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.success, true);
  assert.ok(okRes.body.token);
  assert.equal(store.size, 0);
});
