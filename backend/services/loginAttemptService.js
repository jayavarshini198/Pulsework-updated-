const { createHash } = require("crypto");
const LoginAttempt = require("../models/LoginAttempt");

const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_MS = 3 * 60 * 1000;
const FAILURE_WINDOW_MS = LOCKOUT_MS;
const RECORD_RETENTION_MS = 24 * 60 * 60 * 1000;
const EMPTY_DATE = new Date(0);

function getLoginAttemptKey(email, ipAddress = "") {
  return createHash("sha256")
    .update(`${email}\n${ipAddress}`)
    .digest("hex");
}

function getIpAttemptKey(ipAddress = "") {
  return createHash("sha256")
    .update(`ip:${ipAddress}`)
    .digest("hex");
}

function getRemainingLockSeconds(lockedUntil, now = new Date()) {
  if (!lockedUntil || lockedUntil <= now) return 0;
  return Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
}

async function getActiveLock(key, now = new Date()) {
  const attempt = await LoginAttempt.findOne({ key }).select("lockedUntil lastAttemptAt");
  if (!attempt?.lockedUntil) return null;

  const lockStartedAt = attempt.lastAttemptAt || attempt.lockedUntil;
  const effectiveLockedUntil = new Date(Math.min(
    attempt.lockedUntil.getTime(),
    lockStartedAt.getTime() + LOCKOUT_MS
  ));
  if (effectiveLockedUntil <= now) return null;
  return effectiveLockedUntil;
}

async function getEarliestActiveLock(keys, now = new Date()) {
  const uniqueKeys = [...new Set(keys.filter(Boolean))];
  if (uniqueKeys.length === 0) return null;
  const locks = await Promise.all(uniqueKeys.map((key) => getActiveLock(key, now)));
  const active = locks.filter(Boolean);
  if (active.length === 0) return null;
  return active.reduce((latest, current) => (current > latest ? current : latest));
}

async function recordLoginFailure(key, now = new Date()) {
  const isLocked = {
    $gt: [
      {
        $min: [
          { $ifNull: ["$lockedUntil", EMPTY_DATE] },
          {
            $add: [
              { $ifNull: ["$lastAttemptAt", { $ifNull: ["$lockedUntil", EMPTY_DATE] }] },
              LOCKOUT_MS
            ]
          }
        ]
      },
      now
    ]
  };
  const priorAttemptsInWindow = {
    $cond: [
      { $gt: [{ $ifNull: ["$lastAttemptAt", EMPTY_DATE] }, new Date(now.getTime() - FAILURE_WINDOW_MS)] },
      { $ifNull: ["$failedAttempts", 0] },
      0
    ]
  };
  const nextAttempts = { $add: [priorAttemptsInWindow, 1] };
  const lockedUntil = new Date(now.getTime() + LOCKOUT_MS);

  const attempt = await LoginAttempt.findOneAndUpdate(
    { key },
    [{
      $set: {
        key: { $literal: key },
        failedAttempts: {
          $cond: [isLocked, { $ifNull: ["$failedAttempts", 0] }, nextAttempts]
        },
        lastAttemptAt: {
          $cond: [isLocked, { $ifNull: ["$lastAttemptAt", now] }, now]
        },
        lockedUntil: {
          $cond: [
            isLocked,
            "$lockedUntil",
            { $cond: [{ $gte: [nextAttempts, MAX_FAILED_ATTEMPTS] }, lockedUntil, null] }
          ]
        },
        expiresAt: { $literal: new Date(now.getTime() + RECORD_RETENTION_MS) }
      }
    }],
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: false,
      updatePipeline: true
    }
  );

  return {
    failedAttempts: attempt.failedAttempts,
    lockedUntil: attempt.lockedUntil
  };
}

async function clearLoginFailures(...keys) {
  const uniqueKeys = [...new Set(keys.filter(Boolean))];
  if (uniqueKeys.length === 0) return;
  await LoginAttempt.deleteMany({ key: { $in: uniqueKeys } });
}

module.exports = {
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  clearLoginFailures,
  getActiveLock,
  getEarliestActiveLock,
  getIpAttemptKey,
  getLoginAttemptKey,
  getRemainingLockSeconds,
  recordLoginFailure
};
