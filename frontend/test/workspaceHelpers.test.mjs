import assert from "node:assert/strict";
import test from "node:test";
import {
  addAnnouncement,
  formatDate,
  getTaskAssigneeList,
  getTaskAssignees,
  mergeAnnouncements,
  toggleAssigneeId,
  upsertTask
} from "../src/lib/workspaceHelpers.js";

test("getTaskAssigneeList and getTaskAssignees support multiple assignedUsers", () => {
  const task = {
    assignedTo: { name: "Alice" },
    assignedUsers: [{ name: "Alice" }, { name: "Bob" }, { name: "Charlie" }]
  };

  assert.deepEqual(getTaskAssigneeList(task), ["Alice", "Bob", "Charlie"]);
  assert.equal(getTaskAssignees(task), "Alice, Bob, Charlie");
});

test("getTaskAssigneeList falls back to assignedTo when assignedUsers is empty", () => {
  const task = { assignedTo: { name: "Alice" }, assignedUsers: [] };
  assert.deepEqual(getTaskAssigneeList(task), ["Alice"]);
});

test("toggleAssigneeId adds and removes user IDs cleanly without duplicates", () => {
  let selected = [];
  selected = toggleAssigneeId(selected, "u1");
  selected = toggleAssigneeId(selected, "u2");
  assert.deepEqual(selected, ["u1", "u2"]);

  selected = toggleAssigneeId(selected, "u1");
  assert.deepEqual(selected, ["u2"]);
});

test("addAnnouncement and mergeAnnouncements deduplicate and sort newest first", () => {
  const older = { _id: "1", message: "Old", createdAt: "2026-12-01T10:00:00.000Z" };
  const newer = { _id: "2", message: "New", createdAt: "2026-12-08T10:00:00.000Z" };

  const added = addAnnouncement([older], newer);
  assert.deepEqual(added.map((a) => a._id), ["2", "1"]);

  const merged = mergeAnnouncements([older], [older, newer]);
  assert.deepEqual(merged.map((a) => a._id), ["2", "1"]);
});

test("upsertTask replaces existing task by _id", () => {
  const initial = [{ _id: "t1", status: "Pending" }, { _id: "t2", status: "Pending" }];
  const updated = upsertTask(initial, { _id: "t1", status: "Completed" });
  assert.equal(updated.length, 2);
  assert.equal(updated[0].status, "Completed");
});

test("formatDate handles missing and valid dates", () => {
  assert.equal(formatDate(""), "No due date");
  assert.equal(formatDate("invalid-date"), "No due date");
  assert.match(formatDate("2027-01-15T00:00:00.000Z"), /2027/);
});
