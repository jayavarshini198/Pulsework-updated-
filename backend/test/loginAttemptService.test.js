const assert = require("node:assert/strict");
const test = require("node:test");
const LoginAttempt = require("../models/LoginAttempt");
const {
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  clearLoginFailures,
  getActiveLock,
  getEarliestActiveLock,
  getIpAttemptKey,
  getLoginAttemptKey,
  getRemainingLockSeconds,
  recordLoginFailure
} = require("../services/loginAttemptService");

test("login throttle keys are stable and scoped to the client address", () => {
  const first = getLoginAttemptKey("user@example.test", "127.0.0.1");
  assert.equal(first, getLoginAttemptKey("user@example.test", "127.0.0.1"));
  assert.notEqual(first, getLoginAttemptKey("user@example.test", "127.0.0.2"));
  assert.notEqual(first, getLoginAttemptKey("other@example.test", "127.0.0.1"));
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(getIpAttemptKey("127.0.0.1"), getIpAttemptKey("127.0.0.2"));
});

test("third failed login atomically starts a three-minute lockout", async (t) => {
  const originalFindOneAndUpdate = LoginAttempt.findOneAndUpdate;
  const now = new Date("2026-12-08T10:00:00.000Z");
  const lockedUntil = new Date(now.getTime() + LOCKOUT_MS);
  let captured;
  LoginAttempt.findOneAndUpdate = async (...args) => {
    captured = args;
    return { failedAttempts: MAX_FAILED_ATTEMPTS, lockedUntil };
  };
  t.after(() => { LoginAttempt.findOneAndUpdate = originalFindOneAndUpdate; });

  const result = await recordLoginFailure("hashed-attempt-key", now);
  assert.equal(result.failedAttempts, 3);
  assert.equal(result.lockedUntil, lockedUntil);
  assert.deepEqual(captured[0], { key: "hashed-attempt-key" });
  assert.equal(captured[2].upsert, true);
  assert.equal(captured[2].updatePipeline, true);
  assert.equal(captured[1][0].$set.key.$literal, "hashed-attempt-key");
  assert.equal(
    captured[1][0].$set.lockedUntil.$cond[2].$cond[0].$gte[1],
    MAX_FAILED_ATTEMPTS
  );
  assert.deepEqual(captured[1][0].$set.lockedUntil.$cond[2].$cond[1], lockedUntil);
});

test("expired login locks are not treated as active", async (t) => {
  const originalFindOne = LoginAttempt.findOne;
  LoginAttempt.findOne = () => ({
    select: async () => ({ lockedUntil: new Date("2026-12-08T09:00:00.000Z") })
  });
  t.after(() => { LoginAttempt.findOne = originalFindOne; });

  assert.equal(await getActiveLock("hashed-attempt-key", new Date("2026-12-08T10:00:00.000Z")), null);
});

test("legacy ten-minute locks expire after the new three-minute duration", async (t) => {
  const originalFindOne = LoginAttempt.findOne;
  const lockStartedAt = new Date("2026-12-08T10:00:00.000Z");
  LoginAttempt.findOne = () => ({
    select: async () => ({
      lockedUntil: new Date(lockStartedAt.getTime() + 10 * 60 * 1000),
      lastAttemptAt: lockStartedAt
    })
  });
  t.after(() => { LoginAttempt.findOne = originalFindOne; });

  assert.equal(await getActiveLock("hashed-attempt-key", new Date(lockStartedAt.getTime() + LOCKOUT_MS + 1)), null);
});

test("getEarliestActiveLock returns latest active lock across keys and remaining seconds", async (t) => {
  const now = new Date("2026-12-08T10:00:00.000Z");
  const lockA = new Date(now.getTime() + 120_000);
  const lockB = new Date(now.getTime() + LOCKOUT_MS);
  const originalFindOne = LoginAttempt.findOne;
  LoginAttempt.findOne = ({ key }) => ({
    select: async () => (key === "k1" ? { lockedUntil: lockA } : { lockedUntil: lockB })
  });
  t.after(() => { LoginAttempt.findOne = originalFindOne; });

  const lock = await getEarliestActiveLock(["k1", "k2"], now);
  assert.equal(lock.getTime(), lockB.getTime());
  assert.equal(getRemainingLockSeconds(lock, now), LOCKOUT_MS / 1000);
});

test("clearLoginFailures deletes all non-empty keys", async (t) => {
  const originalDeleteMany = LoginAttempt.deleteMany;
  let capturedFilter;
  LoginAttempt.deleteMany = async (filter) => {
    capturedFilter = filter;
    return { deletedCount: 2 };
  };
  t.after(() => { LoginAttempt.deleteMany = originalDeleteMany; });

  await clearLoginFailures("k1", null, "k2", "k1");
  assert.deepEqual(capturedFilter, { key: { $in: ["k1", "k2"] } });
});
