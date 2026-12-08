const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const test = require("node:test");
const Task = require("../models/Task");
const User = require("../models/User");
const { createTask, listTasks, updateTaskStatus } = require("../controllers/taskController");

function createResponse() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function createRequestBody(assignedTo) {
  return {
    title: "Shared project review",
    description: "Review project deliverables together.",
    assignedTo,
    priority: "High",
    dueDate: "2027-01-15T00:00:00.000Z"
  };
}

test("Admin can assign one task to multiple active team Users", async (t) => {
  process.env.DISABLE_FILE_LOGGING = "true";
  const originalFind = User.find;
  const originalCreate = Task.create;
  const adminId = new mongoose.Types.ObjectId();
  const firstUser = { _id: new mongoose.Types.ObjectId(), name: "First User" };
  const secondUser = { _id: new mongoose.Types.ObjectId(), name: "Second User" };
  const emissions = [];
  let savedTask;

  User.find = async (filter) => {
    assert.deepEqual(filter._id.$in, [firstUser._id.toString(), secondUser._id.toString()]);
    assert.equal(filter.managerId, adminId.toString());
    assert.equal(filter.isActive, true);
    return [firstUser, secondUser];
  };
  Task.create = async (data) => {
    savedTask = { ...data, populate: async () => savedTask };
    return savedTask;
  };
  t.after(() => {
    User.find = originalFind;
    Task.create = originalCreate;
  });

  const response = createResponse();
  await createTask({
    user: { id: adminId.toString() },
    body: createRequestBody([firstUser._id.toString(), secondUser._id.toString()]),
    app: {
      get: () => ({
        to: (room) => ({ emit: (event, payload) => emissions.push({ room, event, payload }) })
      })
    }
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(savedTask.assignedTo.toString(), firstUser._id.toString());
  assert.deepEqual(savedTask.assignedUsers.map(String), [
    firstUser._id.toString(),
    secondUser._id.toString()
  ]);
  assert.deepEqual(new Set(emissions.map(({ room }) => room)), new Set([
    `user:${adminId}`,
    `user:${firstUser._id}`,
    `user:${secondUser._id}`
  ]));
  assert.ok(emissions.every(({ event }) => event === "task:assigned"));
});

test("Task assignment rejects Users outside the Admin's active team", async (t) => {
  process.env.DISABLE_FILE_LOGGING = "true";
  const originalFind = User.find;
  const originalCreate = Task.create;
  let createCalled = false;
  User.find = async () => [{ _id: new mongoose.Types.ObjectId() }];
  Task.create = async () => { createCalled = true; };
  t.after(() => {
    User.find = originalFind;
    Task.create = originalCreate;
  });

  const response = createResponse();
  await createTask({
    user: { id: new mongoose.Types.ObjectId().toString() },
    body: createRequestBody([
      new mongoose.Types.ObjectId().toString(),
      new mongoose.Types.ObjectId().toString()
    ]),
    app: { get: () => ({}) }
  }, response);

  assert.equal(response.statusCode, 400);
  assert.equal(createCalled, false);
});

test("listTasks queries assignedTo and assignedUsers for employee users", async (t) => {
  const origFind = Task.find;
  let capturedFilter;
  Task.find = (filter) => {
    capturedFilter = filter;
    return {
      populate() { return this; },
      sort: async () => []
    };
  };
  t.after(() => { Task.find = origFind; });

  const response = createResponse();
  await listTasks({ user: { id: "emp-1", role: "employee" } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(capturedFilter, {
    $or: [{ assignedTo: "emp-1" }, { assignedUsers: "emp-1" }]
  });
});

test("updateTaskStatus notifies all assigned users", async (t) => {
  process.env.DISABLE_FILE_LOGGING = "true";
  const origFindOneAndUpdate = Task.findOneAndUpdate;
  const emissions = [];
  const updatedTask = {
    _id: "task-99",
    createdBy: "mgr-1",
    assignedTo: "emp-1",
    assignedUsers: ["emp-1", "emp-2"],
    status: "Completed"
  };

  Task.findOneAndUpdate = () => ({
    populate() { return this; },
    then(resolve) { return resolve(updatedTask); }
  });
  t.after(() => { Task.findOneAndUpdate = origFindOneAndUpdate; });

  const response = createResponse();
  await updateTaskStatus({
    params: { id: "task-99" },
    user: { id: "emp-2", role: "employee" },
    body: { status: "Completed" },
    app: {
      get: () => ({
        to: (room) => ({ emit: (event, payload) => emissions.push({ room, event, payload }) })
      })
    }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(new Set(emissions.map((e) => e.room)), new Set([
    "user:mgr-1",
    "user:emp-1",
    "user:emp-2"
  ]));
});
