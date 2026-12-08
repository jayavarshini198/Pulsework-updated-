const assert = require("node:assert/strict");
const test = require("node:test");
const Task = require("../models/Task");
const { chatWithAssistant, getAiStatus } = require("../controllers/aiController");
const { createLocalAssistantReply } = require("../services/geminiService");

function createResponse() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test("local assistant summarizes only the task context it receives", () => {
  const reply = createLocalAssistantReply("What tasks are assigned to me?", [
    {
      title: "Prepare sprint notes",
      status: "In Progress",
      priority: "High",
      dueDate: "2027-01-15T00:00:00.000Z",
      assignedUsers: [{ name: "Priya" }, { name: "Arun" }]
    }
  ]);

  assert.match(reply, /Prepare sprint notes/);
  assert.match(reply, /In Progress/);
  assert.match(reply, /High priority/);
  assert.match(reply, /Priya, Arun/);
  assert.match(reply, /1\/15\/2027|15\/1\/2027|2027/);
});

test("local assistant guides a User with no tasks to contact their Admin", () => {
  const reply = createLocalAssistantReply("Show my tasks", []);
  assert.match(reply, /Ask your Admin to assign a task/);
});

test("local assistant filters high priority and overdue tasks accurately", () => {
  const tasks = [
    {
      title: "Fix login timeout",
      status: "Pending",
      priority: "High",
      dueDate: "2020-01-01T00:00:00.000Z"
    },
    {
      title: "Update documentation",
      status: "Completed",
      priority: "Low",
      dueDate: "2027-05-01T00:00:00.000Z"
    }
  ];

  const highReply = createLocalAssistantReply("Show high priority tasks", tasks);
  assert.match(highReply, /Fix login timeout/);
  assert.doesNotMatch(highReply, /Update documentation/);

  const overdueReply = createLocalAssistantReply("Any overdue tasks?", tasks);
  assert.match(overdueReply, /Fix login timeout/);
  assert.doesNotMatch(overdueReply, /Update documentation/);
});

test("chatWithAssistant validates empty message and returns local response when Gemini key is absent", async (t) => {
  const origKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "your-gemini-api-key";
  process.env.DISABLE_FILE_LOGGING = "true";

  const origFind = Task.find;
  Task.find = () => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => ([
      { title: "Deploy staging", status: "Pending", priority: "Medium", dueDate: "2027-02-01T00:00:00.000Z" }
    ])
  });

  t.after(() => {
    Task.find = origFind;
    if (origKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origKey;
  });

  const badRes = createResponse();
  await chatWithAssistant({ user: { id: "u1", role: "employee" }, body: { message: "   " } }, badRes);
  assert.equal(badRes.statusCode, 400);

  const okRes = createResponse();
  await chatWithAssistant({
    user: { id: "u1", role: "employee", name: "Kavya" },
    body: { message: "Summarize my tasks", history: [] }
  }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.success, true);
  assert.equal(okRes.body.provider, "local");
  assert.match(okRes.body.reply, /Deploy staging/);

  const statusRes = createResponse();
  getAiStatus({}, statusRes);
  assert.equal(statusRes.statusCode, 200);
  assert.equal(statusRes.body.provider, "local");
});
