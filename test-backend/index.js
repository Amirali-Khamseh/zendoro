const express = require("express");
const { Pool, types, defaults } = require("pg");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const cors = require("cors");

// Local stand-in for the real backend: same routes and response shapes for the
// goal-first model (see seed.js for the tables). Simplifications: no
// transactions, lighter validation, no time zone conversion of reminders,
// and canned answers instead of the AI.

// TIMESTAMP columns hold UTC: send Dates as UTC (pg defaults to the machine's
// zone) and read them back as UTC. DATE as "YYYY-MM-DD", counts as numbers.
defaults.parseInputDatesAsUTC = true;
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => new Date(v.replace(" ", "T") + "Z"));
types.setTypeParser(20, (v) => Number(v));

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/zendoro_test",
});

const JWT_SECRET = process.env.JWT_SECRET || "zendoro-test-secret";

function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ message: "No token" });
  try {
    const decoded = jwt.verify(header.split(" ")[1], JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps a route: HttpError → its status, anything else → 500.
const route = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

const camel = (row) =>
  row &&
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v])
  );
const rows = async (sql, params = []) => (await pool.query(sql, params)).rows.map(camel);
const one = async (sql, params = []) => (await rows(sql, params))[0];

const id = (raw, what = "id") => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${what}`);
  return n;
};
const STATUSES = ["TODO", "In Progress", "Done", "Kill"];
const PRIORITIES = ["low", "medium", "high"];
const requireTitle = (v, field = "title") => {
  if (typeof v !== "string" || !v.trim()) throw new HttpError(400, `${field} is required`);
  return v.trim();
};
const checkEnum = (v, options, field) => {
  if (v !== undefined && !options.includes(v)) throw new HttpError(400, `${field} must be one of: ${options.join(", ")}`);
  return v;
};

async function requireOwned(table, userId, rowId, what) {
  const row = await one(`SELECT * FROM ${table} WHERE id = $1 AND user_id = $2`, [rowId, userId]);
  if (!row) throw new HttpError(404, `${what} not found`);
  return row;
}
const requireGoal = (userId, goalId) => requireOwned("goals", userId, goalId, "Goal");
const requireTask = (userId, taskId) => requireOwned("tasks", userId, taskId, "Task");
const requireHabit = (userId, habitId) => requireOwned("habits", userId, habitId, "Habit");
const requireReminder = (userId, reminderId) => requireOwned("reminders", userId, reminderId, "Reminder");
async function requireTaskTodo(userId, todoId) {
  const todo = await one(
    "SELECT d.* FROM task_todos d JOIN tasks t ON t.id = d.task_id WHERE d.id = $1 AND t.user_id = $2",
    [todoId, userId]
  );
  if (!todo) throw new HttpError(404, "Todo not found");
  return todo;
}

const DAY = 24 * 60 * 60 * 1000;
const isoDate = (d) => d.toISOString().slice(0, 10);
function weekDates(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const monday = d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => isoDate(new Date(monday + i * DAY)));
}

async function generalGoal(userId) {
  const found = await one("SELECT * FROM goals WHERE user_id = $1 AND is_general", [userId]);
  if (found) return found;
  await pool.query(
    `INSERT INTO goals (user_id, title, description, is_general, position)
     VALUES ($1, 'General', 'Tasks that are not filed under a goal yet.', true,
       (SELECT COALESCE(MAX(position) + 1, 0) FROM goals WHERE user_id = $1))
     ON CONFLICT DO NOTHING`,
    [userId]
  );
  return one("SELECT * FROM goals WHERE user_id = $1 AND is_general", [userId]);
}

const nextTaskPosition = async (goalId) =>
  (await one("SELECT COALESCE(MAX(position) + 1, 0) AS p FROM tasks WHERE goal_id = $1", [goalId])).p;

// Same rules as the real task service: one deadline reminder per task, kept
// in step with the due date; `lead` undefined keeps an existing lead time.
async function syncDeadlineReminder(task, lead) {
  const existing = await one("SELECT * FROM reminders WHERE task_id = $1 AND kind = 'deadline'", [task.id]);
  if (!task.dueAt || lead === null) {
    if (existing) await pool.query("DELETE FROM reminders WHERE id = $1", [existing.id]);
    return;
  }
  if (lead === undefined && !existing) return;
  const iso = new Date(task.dueAt).toISOString();
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16);
  const minutes = lead === undefined ? existing.remindBeforeMinutes : lead;
  const completed = task.status === "Done" || task.status === "Kill";
  if (existing) {
    const rearm = existing.date !== date || existing.time !== time || existing.remindBeforeMinutes !== minutes;
    await pool.query(
      `UPDATE reminders SET title = $1, description = $2, date = $3, time = $4, priority = $5, completed = $6,
         remind_before_minutes = $7, reminder_email_sent_at = CASE WHEN $8 THEN NULL ELSE reminder_email_sent_at END
       WHERE id = $9`,
      [task.title, task.description, date, time, task.priority, completed, minutes, rearm, existing.id]
    );
  } else {
    await pool.query(
      `INSERT INTO reminders (user_id, task_id, kind, title, description, date, time, priority, completed, remind_before_minutes)
       VALUES ($1, $2, 'deadline', $3, $4, $5, $6, $7, $8, $9)`,
      [task.userId, task.id, task.title, task.description, date, time, task.priority, completed, minutes]
    );
  }
}

async function syncRemindersToStatus(task) {
  const finished = task.status === "Done" || task.status === "Kill";
  await pool.query("UPDATE reminders SET completed = $1 WHERE task_id = $2", [finished, task.id]);
}

async function setTaskStatus(taskId, status) {
  const task = await one("UPDATE tasks SET status = $1, completed_at = $2 WHERE id = $3 RETURNING *", [
    status,
    status === "Done" ? new Date() : null,
    taskId,
  ]);
  await syncRemindersToStatus(task);
  return task;
}

// All checklist todos done → Done; a Done task with an open todo → In Progress.
async function applyChecklistStatus(taskId) {
  const task = await one("SELECT * FROM tasks WHERE id = $1", [taskId]);
  if (task.status === "Kill") return task;
  const todos = await rows("SELECT done FROM task_todos WHERE task_id = $1", [taskId]);
  if (todos.length === 0) return task;
  const allDone = todos.every((t) => t.done);
  if (allDone && task.status !== "Done") return setTaskStatus(taskId, "Done");
  if (!allDone && task.status === "Done") return setTaskStatus(taskId, "In Progress");
  return task;
}

// Old reminder page: every reminder of a task done → Done, one reopened → In Progress.
async function applyReminderStatus(taskId) {
  const task = await one("SELECT * FROM tasks WHERE id = $1", [taskId]);
  if (task.status === "Kill") return task;
  const siblings = await rows("SELECT completed FROM reminders WHERE task_id = $1", [taskId]);
  if (siblings.length === 0) return task;
  const allDone = siblings.every((r) => r.completed);
  if (allDone && task.status !== "Done") {
    return one("UPDATE tasks SET status = 'Done', completed_at = NOW() WHERE id = $1 RETURNING *", [taskId]);
  }
  if (!allDone && task.status === "Done") {
    return one("UPDATE tasks SET status = 'In Progress', completed_at = NULL WHERE id = $1 RETURNING *", [taskId]);
  }
  return task;
}

async function upsertHabit(task, daysOfWeek = [0, 1, 2, 3, 4, 5, 6]) {
  const existing = await one("SELECT * FROM habits WHERE task_id = $1", [task.id]);
  if (existing) {
    return one("UPDATE habits SET days_of_week = $1 WHERE id = $2 RETURNING *", [daysOfWeek, existing.id]);
  }
  return one(
    "INSERT INTO habits (user_id, task_id, name, days_of_week) VALUES ($1, $2, $3, $4) RETURNING *",
    [task.userId, task.id, task.title, daysOfWeek]
  );
}

function parseTaskInput(body, { requireTitleField }) {
  const input = {};
  if (requireTitleField || body.title !== undefined) input.title = requireTitle(body.title);
  if (body.description !== undefined) input.description = body.description;
  input.status = checkEnum(body.status, STATUSES, "status");
  input.priority = checkEnum(body.priority, PRIORITIES, "priority");
  if (body.dueAt !== undefined) {
    if (body.dueAt !== null && body.dueAt !== "" && Number.isNaN(new Date(body.dueAt).getTime())) {
      throw new HttpError(400, "dueAt must be an ISO date string");
    }
    input.dueAt = body.dueAt ? new Date(body.dueAt) : null;
  }
  if (body.estimatedPomodoros !== undefined) input.estimatedPomodoros = body.estimatedPomodoros;
  input.remindBeforeMinutes = body.remindBeforeMinutes;
  return input;
}

async function createTask(userId, goalId, body) {
  const input = parseTaskInput(body, { requireTitleField: true });
  const status = input.status ?? "TODO";
  const task = await one(
    `INSERT INTO tasks (user_id, goal_id, title, description, status, priority, due_at, estimated_pomodoros, position, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      userId,
      goalId,
      input.title,
      input.description ?? null,
      status,
      input.priority ?? "medium",
      input.dueAt ?? null,
      input.estimatedPomodoros ?? null,
      await nextTaskPosition(goalId),
      status === "Done" ? new Date() : null,
    ]
  );
  for (const [position, title] of (body.todos ?? []).entries()) {
    await pool.query("INSERT INTO task_todos (task_id, title, position) VALUES ($1, $2, $3)", [
      task.id,
      requireTitle(title, `todos[${position}]`),
      position,
    ]);
  }
  if (body.habit) await upsertHabit(task, body.habit.daysOfWeek);
  if (input.remindBeforeMinutes != null) await syncDeadlineReminder(task, input.remindBeforeMinutes);
  return task;
}

async function updateTask(userId, taskId, body) {
  const current = await requireTask(userId, taskId);
  const { remindBeforeMinutes, ...input } = parseTaskInput(body, { requireTitleField: false });
  const sets = [];
  const params = [];
  const set = (column, value) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };
  if (input.title !== undefined) set("title", input.title);
  if (input.description !== undefined) set("description", input.description);
  if (input.priority !== undefined) set("priority", input.priority);
  if (input.dueAt !== undefined) set("due_at", input.dueAt);
  if (input.estimatedPomodoros !== undefined) set("estimated_pomodoros", input.estimatedPomodoros);
  if (input.status !== undefined && input.status !== current.status) {
    set("status", input.status);
    set("completed_at", input.status === "Done" ? new Date() : null);
  }
  if (body.goalId !== undefined && Number(body.goalId) !== current.goalId) {
    const goal = await requireGoal(userId, id(body.goalId, "goalId"));
    set("goal_id", goal.id);
    set("position", await nextTaskPosition(goal.id));
  }
  let task = current;
  if (sets.length) {
    params.push(taskId);
    task = await one(`UPDATE tasks SET ${sets.join(", ")} WHERE id = $${params.length} RETURNING *`, params);
  }
  if (input.title !== undefined) await pool.query("UPDATE habits SET name = $1 WHERE task_id = $2", [task.title, taskId]);
  if (input.status !== undefined && input.status !== current.status) await syncRemindersToStatus(task);
  const deadlineChanged =
    remindBeforeMinutes !== undefined ||
    ["dueAt", "title", "description", "priority"].some((k) => input[k] !== undefined);
  if (deadlineChanged) await syncDeadlineReminder(task, remindBeforeMinutes);
  return task;
}

async function listGoals(userId) {
  const goals = await rows("SELECT * FROM goals WHERE user_id = $1 ORDER BY position, id", [userId]);
  const tasks = await rows("SELECT id, goal_id, status FROM tasks WHERE user_id = $1", [userId]);
  const habits = await rows(
    "SELECT h.id, t.goal_id FROM habits h JOIN tasks t ON t.id = h.task_id WHERE h.user_id = $1",
    [userId]
  );
  const reminders = await rows(
    "SELECT r.id, t.goal_id FROM reminders r JOIN tasks t ON t.id = r.task_id WHERE r.user_id = $1",
    [userId]
  );
  return goals.map((g) => {
    const own = tasks.filter((t) => t.goalId === g.id);
    return {
      ...g,
      taskCount: own.filter((t) => t.status !== "Kill").length,
      doneCount: own.filter((t) => t.status === "Done").length,
      todoIds: own.map((t) => t.id),
      habitIds: habits.filter((h) => h.goalId === g.id).map((h) => h.id),
      reminderIds: reminders.filter((r) => r.goalId === g.id).map((r) => r.id),
    };
  });
}

async function goalTree(userId, goalId, since) {
  const goal = await requireGoal(userId, goalId);
  const tasks = await rows("SELECT * FROM tasks WHERE goal_id = $1 ORDER BY position, id", [goalId]);
  const ids = tasks.map((t) => t.id);
  const todos = await rows("SELECT * FROM task_todos WHERE task_id = ANY($1) ORDER BY position, id", [ids]);
  const reminders = await rows("SELECT * FROM reminders WHERE task_id = ANY($1) ORDER BY id", [ids]);
  const habits = await rows("SELECT * FROM habits WHERE task_id = ANY($1)", [ids]);
  const checkins = await rows(
    "SELECT habit_id, date FROM habit_checkins WHERE habit_id = ANY($1) AND date >= $2 ORDER BY date",
    [habits.map((h) => h.id), since]
  );
  const focus = await rows(
    `SELECT task_id, COUNT(*) AS sessions, COALESCE(SUM(actual_minutes), 0)::int AS minutes
     FROM focus_sessions WHERE task_id = ANY($1) AND completed GROUP BY task_id`,
    [ids]
  );
  return {
    ...goal,
    tasks: tasks.map((t) => {
      const own = reminders.filter((r) => r.taskId === t.id);
      const habit = habits.find((h) => h.taskId === t.id);
      const f = focus.find((x) => x.taskId === t.id);
      return {
        ...t,
        remindBeforeMinutes: own.find((r) => r.kind === "deadline")?.remindBeforeMinutes ?? null,
        todos: todos.filter((d) => d.taskId === t.id),
        reminders: own,
        habit: habit
          ? {
              id: habit.id,
              taskId: habit.taskId,
              name: habit.name,
              daysOfWeek: habit.daysOfWeek,
              checkins: checkins.filter((c) => c.habitId === habit.id).map((c) => c.date),
            }
          : null,
        focus: { sessions: f?.sessions ?? 0, minutes: f?.minutes ?? 0 },
      };
    }),
  };
}

async function currentWeek(habitIds) {
  const week = weekDates();
  const found = await rows(
    "SELECT habit_id, date FROM habit_checkins WHERE habit_id = ANY($1) AND date BETWEEN $2 AND $3",
    [habitIds, week[0], week[6]]
  );
  const grid = new Map(habitIds.map((h) => [h, week.map(() => false)]));
  for (const c of found) grid.get(c.habitId)[week.indexOf(c.date)] = true;
  return grid;
}

async function setCurrentWeek(habitId, completions) {
  const week = weekDates();
  await pool.query("DELETE FROM habit_checkins WHERE habit_id = $1 AND date BETWEEN $2 AND $3", [
    habitId,
    week[0],
    week[6],
  ]);
  for (const [i, done] of completions.entries()) {
    if (done) await pool.query("INSERT INTO habit_checkins (habit_id, date) VALUES ($1, $2)", [habitId, week[i]]);
  }
}

// ── Auth ─────────────────────────────────────────────────────────────────────

app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    const user = rows[0];
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, {
      expiresIn: "7d",
    });
    res.json({
      message: "Login successful",
      user: { id: user.id, name: user.name, email: user.email },
      token,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const hashed = bcrypt.hashSync(password, 10);
    const { rows } = await pool.query(
      "INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name, email, hashed]
    );
    const user = rows[0];
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, {
      expiresIn: "7d",
    });
    res.json({ message: "User created", user, token });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Goals ─────────────────────────────────────────────────────────────────────

app.get("/goal", auth, route(async (req, res) => res.json(await listGoals(req.userId))));

// Old goals page: "linking" an item moves its task into the goal; with all
// three lists sent, tasks left out move back to General.
async function applyLegacyLinks(userId, goal, { todoIds, habitIds, reminderIds }) {
  if (!todoIds && !habitIds && !reminderIds) return;
  const ids = new Set((todoIds ?? []).map(Number));
  for (const h of habitIds?.length ? await rows("SELECT task_id FROM habits WHERE id = ANY($1) AND user_id = $2", [habitIds, userId]) : []) ids.add(h.taskId);
  for (const r of reminderIds?.length ? await rows("SELECT task_id FROM reminders WHERE id = ANY($1) AND user_id = $2", [reminderIds, userId]) : []) ids.add(r.taskId);
  const list = [...ids];
  if (list.length) await pool.query("UPDATE tasks SET goal_id = $1 WHERE id = ANY($2) AND user_id = $3", [goal.id, list, userId]);
  if (todoIds && habitIds && reminderIds && !goal.isGeneral) {
    const general = await generalGoal(userId);
    await pool.query("UPDATE tasks SET goal_id = $1 WHERE goal_id = $2 AND NOT (id = ANY($3))", [general.id, goal.id, list]);
  }
}

const goalSummary = async (userId, goalId) => (await listGoals(userId)).find((g) => g.id === goalId);

app.post("/goal", auth, route(async (req, res) => {
  const b = req.body ?? {};
  const goal = await one(
    `INSERT INTO goals (user_id, title, description, why, color, target_date, status, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT COALESCE(MAX(position) + 1, 0) FROM goals WHERE user_id = $1)) RETURNING *`,
    [req.userId, requireTitle(b.title), b.description ?? null, b.why ?? null, b.color ?? null, b.targetDate || null, b.status ?? "active"]
  );
  await applyLegacyLinks(req.userId, goal, b);
  res.status(201).json(await goalSummary(req.userId, goal.id));
}));

app.put("/goal/order", auth, route(async (req, res) => {
  const goalIds = (req.body?.goalIds ?? []).map((g) => id(g, "goalIds"));
  const own = await rows("SELECT id FROM goals WHERE user_id = $1 ORDER BY position, id", [req.userId]);
  if (goalIds.some((g) => !own.some((o) => o.id === g))) throw new HttpError(400, "Unknown goal in goalIds");
  const order = [...new Set(goalIds), ...own.map((o) => o.id).filter((o) => !goalIds.includes(o))];
  for (const [position, goalId] of order.entries()) {
    await pool.query("UPDATE goals SET position = $1 WHERE id = $2", [position, goalId]);
  }
  res.json(await listGoals(req.userId));
}));

app.get("/goal/:id/tree", auth, route(async (req, res) => {
  const since = req.query.since || isoDate(new Date(Date.now() - 56 * DAY));
  res.json(await goalTree(req.userId, id(req.params.id), since));
}));

app.put("/goal/:id", auth, route(async (req, res) => {
  const goalId = id(req.params.id);
  await requireGoal(req.userId, goalId);
  const b = req.body ?? {};
  const fields = { title: b.title, description: b.description, why: b.why, color: b.color, target_date: b.targetDate, status: b.status };
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (b.title !== undefined) requireTitle(b.title);
  if (entries.length) {
    const sql = entries.map(([k], i) => `${k} = $${i + 1}`).join(", ");
    await pool.query(`UPDATE goals SET ${sql}, updated_at = NOW() WHERE id = $${entries.length + 1}`, [
      ...entries.map(([k, v]) => (k === "target_date" ? v || null : v)),
      goalId,
    ]);
  }
  await applyLegacyLinks(req.userId, await requireGoal(req.userId, goalId), b);
  res.json(await goalSummary(req.userId, goalId));
}));

app.delete("/goal/:id", auth, route(async (req, res) => {
  const goal = await requireGoal(req.userId, id(req.params.id));
  const withTasks = req.query.withTasks === "true";
  if (!withTasks) {
    const { n } = await one("SELECT COUNT(*) AS n FROM tasks WHERE goal_id = $1", [goal.id]);
    if (n > 0) {
      if (goal.isGeneral) {
        return res.status(409).json({ error: "The General goal still has tasks. Move them or delete it with its tasks." });
      }
      const general = await generalGoal(req.userId);
      const offset = await nextTaskPosition(general.id);
      await pool.query("UPDATE tasks SET goal_id = $1, position = position + $2 WHERE goal_id = $3", [general.id, offset, goal.id]);
    }
  }
  await pool.query("DELETE FROM goals WHERE id = $1", [goal.id]);
  res.json({ message: withTasks ? "Goal and its tasks deleted" : "Goal deleted" });
}));

app.post("/goal/:id/tasks", auth, route(async (req, res) => {
  const goal = await requireGoal(req.userId, id(req.params.id));
  res.status(201).json(await createTask(req.userId, goal.id, req.body ?? {}));
}));

app.post("/goal/:id/tasks/bulk", auth, route(async (req, res) => {
  const goal = await requireGoal(req.userId, id(req.params.id));
  const list = req.body?.tasks;
  if (!Array.isArray(list) || list.length === 0 || list.length > 30) throw new HttpError(400, "tasks must be a list of 1 to 30 tasks");
  list.forEach((t) => requireTitle(t?.title));
  const created = [];
  for (const t of list) created.push(await createTask(req.userId, goal.id, t));
  res.status(201).json(created);
}));

app.put("/goal/:id/tasks/order", auth, route(async (req, res) => {
  const goal = await requireGoal(req.userId, id(req.params.id));
  const taskIds = (req.body?.taskIds ?? []).map((t) => id(t, "taskIds"));
  const own = await rows("SELECT id FROM tasks WHERE goal_id = $1 ORDER BY position, id", [goal.id]);
  if (taskIds.some((t) => !own.some((o) => o.id === t))) throw new HttpError(400, "taskIds must only contain tasks of this goal");
  const order = [...new Set(taskIds), ...own.map((o) => o.id).filter((o) => !taskIds.includes(o))];
  for (const [position, taskId] of order.entries()) {
    await pool.query("UPDATE tasks SET position = $1 WHERE id = $2", [position, taskId]);
  }
  res.json({ taskIds: order });
}));

// ── Tasks, checklist, habits ──────────────────────────────────────────────────

app.put("/task/:id", auth, route(async (req, res) => {
  res.json(await updateTask(req.userId, id(req.params.id), req.body ?? {}));
}));

app.delete("/task/:id", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  await pool.query("DELETE FROM tasks WHERE id = $1", [task.id]);
  res.json({ message: "Task deleted" });
}));

app.post("/task/:id/todos", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  const todo = await one(
    "INSERT INTO task_todos (task_id, title, position) VALUES ($1, $2, (SELECT COALESCE(MAX(position) + 1, 0) FROM task_todos WHERE task_id = $1)) RETURNING *",
    [task.id, requireTitle(req.body?.title)]
  );
  res.status(201).json({ todo, task: await applyChecklistStatus(task.id) });
}));

app.put("/task-todo/:id", auth, route(async (req, res) => {
  const current = await requireTaskTodo(req.userId, id(req.params.id));
  const b = req.body ?? {};
  const todo = await one(
    "UPDATE task_todos SET title = COALESCE($1, title), done = COALESCE($2, done), position = COALESCE($3, position) WHERE id = $4 RETURNING *",
    [b.title === undefined ? null : requireTitle(b.title), b.done ?? null, b.position ?? null, current.id]
  );
  res.json({ todo, task: await applyChecklistStatus(current.taskId) });
}));

app.delete("/task-todo/:id", auth, route(async (req, res) => {
  const todo = await requireTaskTodo(req.userId, id(req.params.id));
  await pool.query("DELETE FROM task_todos WHERE id = $1", [todo.id]);
  res.json({ task: await applyChecklistStatus(todo.taskId) });
}));

app.put("/task/:id/habit", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  res.json(await upsertHabit(task, req.body?.daysOfWeek));
}));

app.delete("/task/:id/habit", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  await pool.query("DELETE FROM habits WHERE task_id = $1", [task.id]);
  res.json({ message: "Habit removed" });
}));

const checkinDate = (raw) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new HttpError(400, "date must be YYYY-MM-DD");
  return raw;
};

app.put("/habit/:id/checkins/:date", auth, route(async (req, res) => {
  const habit = await requireHabit(req.userId, id(req.params.id));
  const date = checkinDate(req.params.date);
  await pool.query("INSERT INTO habit_checkins (habit_id, date) VALUES ($1, $2) ON CONFLICT DO NOTHING", [habit.id, date]);
  res.json({ habitId: habit.id, date, done: true });
}));

app.delete("/habit/:id/checkins/:date", auth, route(async (req, res) => {
  const habit = await requireHabit(req.userId, id(req.params.id));
  const date = checkinDate(req.params.date);
  await pool.query("DELETE FROM habit_checkins WHERE habit_id = $1 AND date = $2", [habit.id, date]);
  res.json({ habitId: habit.id, date, done: false });
}));

// ── Focus sessions ────────────────────────────────────────────────────────────

app.post("/focus-session", auth, route(async (req, res) => {
  const b = req.body ?? {};
  const taskId = b.taskId == null ? null : (await requireTask(req.userId, id(b.taskId, "taskId"))).id;
  if (!b.plannedMinutes || b.actualMinutes == null || !b.startedAt || !b.endedAt) {
    throw new HttpError(400, "plannedMinutes, actualMinutes, startedAt and endedAt are required");
  }
  const completed = b.completed ?? true;
  const session = await one(
    `INSERT INTO focus_sessions (user_id, task_id, mode_name, planned_minutes, actual_minutes, started_at, ended_at, completed)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [req.userId, taskId, b.modeName ?? null, b.plannedMinutes, b.actualMinutes, new Date(b.startedAt), new Date(b.endedAt), completed]
  );
  if (completed) {
    const day = b.date || isoDate(new Date(b.endedAt));
    const existing = await one("SELECT id FROM session_counts WHERE user_id = $1 AND date = $2", [req.userId, day]);
    if (existing) await pool.query("UPDATE session_counts SET session_count = session_count + 1 WHERE id = $1", [existing.id]);
    else await pool.query("INSERT INTO session_counts (session_count, date, user_id) VALUES (1, $1, $2)", [day, req.userId]);
  }
  res.status(201).json(session);
}));

app.get("/focus-session", auth, route(async (req, res) => {
  const params = [req.userId];
  let where = "user_id = $1";
  if (req.query.taskId) where += ` AND task_id = $${params.push(id(req.query.taskId, "taskId"))}`;
  if (req.query.from) where += ` AND ended_at >= $${params.push(req.query.from)}::date`;
  if (req.query.to) where += ` AND ended_at < ($${params.push(req.query.to)}::date + 1)`;
  res.json(await rows(`SELECT * FROM focus_sessions WHERE ${where} ORDER BY ended_at DESC LIMIT 500`, params));
}));

// ── User ──────────────────────────────────────────────────────────────────────

app.get("/user/me", auth, route(async (req, res) => {
  const [user] = await rows("SELECT id, name, email FROM users WHERE id = $1", [req.userId]);
  if (!user) throw new HttpError(404, "User not found");
  // The mock has no avatar uploads.
  res.json({ ...user, avatarUrl: null });
}));

app.put("/user/timezone", auth, route(async (req, res) => {
  const tz = req.body?.timezone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
  } catch {
    throw new HttpError(400, "timezone must be an IANA zone name");
  }
  // The mock stores the zone but doesn't convert reminder times.
  await pool.query("UPDATE users SET timezone = $1 WHERE id = $2", [tz, req.userId]);
  res.json({ timezone: tz, converted: 0 });
}));

// ── Legacy: TODO board (/todo) ────────────────────────────────────────────────
// A "todo" is a task, in the old shape. New ones go to the General goal.

const legacyTodo = (t) => ({
  id: t.id,
  userId: t.userId,
  goalId: t.goalId,
  title: t.title,
  description: t.description ?? "",
  status: t.status,
  dueDate: t.dueAt,
});

app.get("/todo", auth, route(async (req, res) => {
  res.json((await rows("SELECT * FROM tasks WHERE user_id = $1 ORDER BY id", [req.userId])).map(legacyTodo));
}));

app.post("/todo", auth, route(async (req, res) => {
  const b = req.body ?? {};
  const general = await generalGoal(req.userId);
  const task = await createTask(req.userId, general.id, { ...b, dueAt: b.dueDate });
  res.json(legacyTodo(task));
}));

app.put("/todo/:id", auth, route(async (req, res) => {
  const b = req.body ?? {};
  const { title, description, status } = b;
  const task = await updateTask(req.userId, id(req.params.id), { title, description, status, dueAt: b.dueDate });
  res.json(legacyTodo(task));
}));

app.delete("/todo/:id", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  await pool.query("DELETE FROM tasks WHERE id = $1", [task.id]);
  res.json({ message: "Todo deleted" });
}));

// ── Legacy: habit tracker (/hobby) ────────────────────────────────────────────
// `completions` is this week (Mon..Sun), read from and written to check-ins.

async function legacyHabits(habits) {
  const grid = await currentWeek(habits.map((h) => h.id));
  return habits.map((h) => ({ id: h.id, userId: h.userId, taskId: h.taskId, name: h.name, daysOfWeek: h.daysOfWeek, completions: grid.get(h.id) }));
}

app.get("/hobby", auth, route(async (req, res) => {
  res.json(await legacyHabits(await rows("SELECT * FROM habits WHERE user_id = $1 ORDER BY id", [req.userId])));
}));

app.post("/hobby", auth, route(async (req, res) => {
  const name = requireTitle(req.body?.name, "name");
  const general = await generalGoal(req.userId);
  const task = await createTask(req.userId, general.id, { title: name, status: "In Progress", habit: {} });
  const habit = await one("SELECT * FROM habits WHERE task_id = $1", [task.id]);
  if (Array.isArray(req.body.completions)) await setCurrentWeek(habit.id, req.body.completions);
  res.json((await legacyHabits([habit]))[0]);
}));

app.put("/hobby/:id", auth, route(async (req, res) => {
  const habit = await requireHabit(req.userId, id(req.params.id));
  const { name, completions } = req.body ?? {};
  if (name !== undefined) {
    await pool.query("UPDATE habits SET name = $1 WHERE id = $2", [requireTitle(name, "name"), habit.id]);
    await pool.query("UPDATE tasks SET title = $1 WHERE id = $2", [name.trim(), habit.taskId]);
  }
  if (Array.isArray(completions)) await setCurrentWeek(habit.id, completions);
  res.json((await legacyHabits([await one("SELECT * FROM habits WHERE id = $1", [habit.id])]))[0]);
}));

app.delete("/hobby/:id", auth, route(async (req, res) => {
  const habit = await requireHabit(req.userId, id(req.params.id));
  await pool.query("DELETE FROM habits WHERE id = $1", [habit.id]);
  res.json({ message: "Habit deleted" });
}));

// ── Legacy: reminder calendar (/reminder) ─────────────────────────────────────
// Every reminder belongs to a task: one made without a todoId becomes a task
// in General with this reminder as its deadline.

const legacyReminder = (r) => ({
  id: r.id,
  userId: r.userId,
  todoId: r.taskId,
  kind: r.kind,
  title: r.title,
  description: r.description,
  date: r.date,
  time: r.time,
  priority: r.priority,
  completed: r.completed,
  remindBeforeMinutes: r.remindBeforeMinutes,
});

app.get("/reminder", auth, route(async (req, res) => {
  res.json((await rows("SELECT * FROM reminders WHERE user_id = $1 ORDER BY id", [req.userId])).map(legacyReminder));
}));

app.post("/reminder", auth, route(async (req, res) => {
  const b = req.body ?? {};
  const title = requireTitle(b.title);
  if (!b.date || !b.time) throw new HttpError(400, "date and time are required");
  const priority = checkEnum(b.priority, PRIORITIES, "priority") ?? "medium";
  let taskId;
  let kind = "custom";
  if (b.todoId != null) {
    taskId = (await requireTask(req.userId, id(b.todoId, "todoId"))).id;
  } else {
    const general = await generalGoal(req.userId);
    const hhmm = String(b.time).slice(0, 5).padStart(5, "0");
    const task = await createTask(req.userId, general.id, { title, description: b.description ?? null, priority, dueAt: `${b.date}T${hhmm}:00Z` });
    taskId = task.id;
    kind = "deadline";
  }
  const reminder = await one(
    `INSERT INTO reminders (user_id, task_id, kind, title, description, date, time, priority, completed, remind_before_minutes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9) RETURNING *`,
    [req.userId, taskId, kind, title, b.description ?? null, b.date, b.time, priority, b.remindBeforeMinutes ?? null]
  );
  res.json(legacyReminder(reminder));
}));

app.put("/reminder/:id", auth, route(async (req, res) => {
  const current = await requireReminder(req.userId, id(req.params.id));
  const b = req.body ?? {};
  const trigger = b.date !== undefined || b.time !== undefined || b.remindBeforeMinutes !== undefined;
  const reminder = await one(
    `UPDATE reminders SET
       title = COALESCE($1, title), description = COALESCE($2, description), date = COALESCE($3::date, date),
       time = COALESCE($4, time), priority = COALESCE($5, priority), completed = COALESCE($6, completed),
       remind_before_minutes = CASE WHEN $7 THEN $8 ELSE remind_before_minutes END,
       reminder_email_sent_at = CASE WHEN $9 THEN NULL ELSE reminder_email_sent_at END
     WHERE id = $10 RETURNING *`,
    [
      b.title ?? null,
      b.description ?? null,
      b.date ?? null,
      b.time ?? null,
      checkEnum(b.priority, PRIORITIES, "priority") ?? null,
      b.completed ?? null,
      b.remindBeforeMinutes !== undefined,
      b.remindBeforeMinutes ?? null,
      trigger,
      current.id,
    ]
  );
  if (current.kind === "deadline" && (b.date !== undefined || b.time !== undefined || b.title !== undefined)) {
    const hhmm = String(reminder.time).slice(0, 5).padStart(5, "0");
    await pool.query("UPDATE tasks SET due_at = $1, title = $2 WHERE id = $3", [
      new Date(`${reminder.date}T${hhmm}:00Z`),
      reminder.title,
      reminder.taskId,
    ]);
  }
  if (b.completed !== undefined && b.completed !== current.completed) await applyReminderStatus(current.taskId);
  res.json(legacyReminder(reminder));
}));

app.delete("/reminder/:id", auth, route(async (req, res) => {
  const reminder = await requireReminder(req.userId, id(req.params.id));
  await pool.query("DELETE FROM reminders WHERE id = $1", [reminder.id]);
  res.json({ message: "Reminder deleted" });
}));

// ── Timer modes ───────────────────────────────────────────────────────────────

app.get("/timer", auth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM timer_modes WHERE user_id = $1",
      [req.userId]
    );
    res.json(
      rows.map((r) => ({
        name: r.name,
        focusTime: r.focus_time,
        shortBreak: r.short_break,
        longBreak: r.long_break,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/timer", auth, async (req, res) => {
  try {
    const { name, focusTime, shortBreak, longBreak } = req.body;
    const { rows: existing } = await pool.query(
      "SELECT id FROM timer_modes WHERE user_id = $1 AND name = $2",
      [req.userId, name]
    );
    if (existing.length > 0) {
      await pool.query(
        "UPDATE timer_modes SET focus_time = $1, short_break = $2, long_break = $3 WHERE user_id = $4 AND name = $5",
        [focusTime, shortBreak, longBreak, req.userId, name]
      );
    } else {
      await pool.query(
        "INSERT INTO timer_modes (name, focus_time, short_break, long_break, user_id) VALUES ($1, $2, $3, $4, $5)",
        [name, focusTime, shortBreak, longBreak, req.userId]
      );
    }
    res.json({ message: "Timer mode saved" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get("/timer/session-count", auth, async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const { rows } = await pool.query(
      "SELECT session_count FROM session_counts WHERE user_id = $1 AND date = $2",
      [req.userId, today]
    );
    res.json({ data: { sessionCount: rows[0]?.session_count || 0 } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post("/timer/session-count", auth, async (req, res) => {
  try {
    const { sessionCount, date } = req.body;
    const d = date
      ? new Date(date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0];
    const { rows: existing } = await pool.query(
      "SELECT id FROM session_counts WHERE user_id = $1 AND date = $2",
      [req.userId, d]
    );
    if (existing.length > 0) {
      await pool.query(
        "UPDATE session_counts SET session_count = $1 WHERE user_id = $2 AND date = $3",
        [sessionCount, req.userId, d]
      );
    } else {
      await pool.query(
        "INSERT INTO session_counts (session_count, date, user_id) VALUES ($1, $2, $3)",
        [sessionCount, d, req.userId]
      );
    }
    res.json({ message: "Session count updated" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── AI assistant (canned) ────────────────────────────────────────────────────
// Same endpoints and answer shapes as the real backend, with made-up answers
// built from the goal, so the screens work without a Gemini key. Chats live
// in memory and reset when the mock restarts.

const AI_DELAY_MS = 700;
const pause = () => new Promise((r) => setTimeout(r, AI_DELAY_MS));
const todayIso = () => isoDate(new Date());
const plusDays = (n) => isoDate(new Date(Date.now() + n * DAY));
const isOpenTask = (t) => t.status !== "Done" && t.status !== "Kill";
const instructionsOf = (body) => (typeof body?.instructions === "string" ? body.instructions.trim().slice(0, 500) : "");
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

function cannedTasks(goal, existing) {
  const taken = new Set(existing.map((t) => t.title.toLowerCase()));
  const span = goal.targetDate
    ? Math.max(7, Math.round((Date.parse(goal.targetDate) - Date.now()) / DAY))
    : 60;
  const at = (f) => plusDays(Math.max(1, Math.round(span * f)));
  return [
    { title: "Write down what done looks like", priority: "high", estimatedPomodoros: 1, dueDate: at(0.05), habitDays: [],
      description: "One page: the result, how you'll measure it, and the date." },
    { title: "Research what it takes", priority: "medium", estimatedPomodoros: 3, dueDate: at(0.15), habitDays: [],
      description: "Find two people or guides who did it and note their steps." },
    { title: "Practice three times a week", priority: "high", estimatedPomodoros: 2, dueDate: null, habitDays: [0, 2, 4],
      description: `Short, regular sessions toward "${goal.title}".` },
    { title: "Finish the first milestone", priority: "medium", estimatedPomodoros: 6, dueDate: at(0.4), habitDays: [],
      description: "The first piece you could show someone." },
    { title: "Review progress every Sunday", priority: "low", estimatedPomodoros: 1, dueDate: null, habitDays: [6],
      description: "Check the tree, adjust deadlines, pick next week's focus." },
    { title: "Plan the final push", priority: "medium", estimatedPomodoros: 2, dueDate: at(0.85), habitDays: [],
      description: "What's left, and when each piece happens." },
  ].filter((t) => !taken.has(t.title.toLowerCase()));
}

function cannedPlan(task) {
  const have = new Set(task.todos.map((d) => d.title.toLowerCase()));
  const todos = [
    `List what "${task.title}" needs`,
    "Block two focus sessions in your calendar",
    "Do the first 25 minutes",
    "Check the result and note the next step",
  ].filter((t) => !have.has(t.toLowerCase()));
  return {
    todos,
    estimatedPomodoros: task.estimatedPomodoros === 4 ? null : 4,
    dueDate: task.dueAt ? null : plusDays(7),
    habitDays: [],
    tip: "Local test mode: a canned plan.",
  };
}

function cannedOrganize(tree) {
  const today = todayIso();
  const open = tree.tasks.filter(isOpenTask);
  if (!open.length) {
    return {
      summary: tree.tasks.length
        ? "Every task in this goal is done or dropped. Add new tasks to keep going."
        : "This goal has no tasks yet. Break it down first.",
      focusToday: [],
      changes: [],
    };
  }
  const overdue = open.filter((t) => t.dueAt && isoDate(new Date(t.dueAt)) < today);
  const ranked = [...open].sort(
    (a, b) =>
      Number(Boolean(b.dueAt && isoDate(new Date(b.dueAt)) < today)) - Number(Boolean(a.dueAt && isoDate(new Date(a.dueAt)) < today)) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  );
  const current = (t) => ({ priority: t.priority, status: t.status, dueAt: t.dueAt ? new Date(t.dueAt).toISOString() : null });
  const changes = overdue.slice(0, 3).map((t) => ({
    taskId: t.id,
    taskTitle: t.title,
    ...(t.priority !== "high" ? { priority: "high" } : {}),
    dueDate: plusDays(2),
    reason: "It's overdue; give it a date you can keep.",
    current: current(t),
  }));
  const idle = open.find((t) => t.status === "TODO" && !overdue.includes(t) && t.priority === "high");
  if (idle) {
    changes.push({ taskId: idle.id, taskTitle: idle.title, status: "In Progress", reason: "High priority and not started yet.", current: current(idle) });
  }
  return {
    summary: `${open.length} open task${open.length === 1 ? "" : "s"}${overdue.length ? `, ${overdue.length} overdue` : ""}. Clear the late ones first, then keep the habits going. (Local test mode: canned advice.)`,
    focusToday: ranked.slice(0, 3).map((t) => ({ taskId: t.id, taskTitle: t.title, reason: overdue.includes(t) ? "It's overdue." : `Priority ${t.priority}.` })),
    changes,
  };
}

app.post("/ai/goal/refine", auth, route(async (req, res) => {
  const title = requireTitle(req.body?.title);
  await pause();
  const clean = title.charAt(0).toUpperCase() + title.slice(1);
  res.json({
    title: /\d/.test(clean) ? clean : `${clean} by ${plusDays(90)}`,
    why: req.body?.why?.trim() || `So "${clean}" stops being a someday plan.`,
    description: req.body?.description?.trim() || `I can show the finished result of "${clean}" to someone.`,
    targetDate: req.body?.targetDate && req.body.targetDate >= todayIso() ? req.body.targetDate : plusDays(90),
    questions: ["How many hours a week can you give this?", "What would the first sign of progress be?"],
    tip: "Local test mode: this is a canned suggestion.",
  });
}));

app.post("/ai/goal/:id/breakdown", auth, route(async (req, res) => {
  const tree = await goalTree(req.userId, id(req.params.id), todayIso());
  await pause();
  res.json({ tasks: cannedTasks(tree, tree.tasks), tip: instructionsOf(req.body) ? `Noted: "${instructionsOf(req.body)}".` : "Start with the first one today." });
}));

app.post("/ai/task/:id/plan", auth, route(async (req, res) => {
  const task = await requireTask(req.userId, id(req.params.id));
  const tree = await goalTree(req.userId, task.goalId, todayIso());
  const full = tree.tasks.find((t) => t.id === task.id);
  await pause();
  res.json({ taskId: task.id, taskTitle: task.title, plan: cannedPlan(full) });
}));

app.post("/ai/goal/:id/organize", auth, route(async (req, res) => {
  const tree = await goalTree(req.userId, id(req.params.id), todayIso());
  await pause();
  res.json(cannedOrganize(tree));
}));

const chats = new Map(); // goalId → messages
let nextAiMessageId = 1;

app.get("/ai/goal/:id/chat", auth, route(async (req, res) => {
  const goalId = id(req.params.id);
  await requireGoal(req.userId, goalId);
  res.json({ messages: chats.get(goalId) ?? [] });
}));

app.post("/ai/goal/:id/chat", auth, route(async (req, res) => {
  const goalId = id(req.params.id);
  const message = requireTitle(req.body?.message, "message").slice(0, 2000);
  const tree = await goalTree(req.userId, goalId, todayIso());
  await pause();
  const lower = message.toLowerCase();
  const proposals = [];
  let text;
  if (/plan|checklist/.test(lower)) {
    const task = tree.tasks.find((t) => isOpenTask(t) && t.todos.length === 0) ?? tree.tasks.find(isOpenTask);
    if (task) proposals.push({ kind: "plan", status: "open", taskId: task.id, taskTitle: task.title, plan: cannedPlan(task) });
    text = task ? `A plan for **${task.title}**:` : "There's no open task to plan yet.";
  } else if (/task|break|step|start/.test(lower)) {
    const tasks = cannedTasks(tree, tree.tasks).slice(0, 4);
    if (tasks.length) proposals.push({ kind: "tasks", status: "open", tasks });
    text = tasks.length ? "Here are a few tasks that would move this goal forward:" : "Your goal already covers the basics. Try planning one task in detail.";
  } else if (/week|today|organi|priorit|late|overdue/.test(lower)) {
    const org = cannedOrganize(tree);
    if (org.changes.length) proposals.push({ kind: "changes", status: "open", changes: org.changes });
    text = org.summary + (org.focusToday.length ? `\n\n**Today:** ${org.focusToday.map((f) => f.taskTitle).join(", ")}.` : "");
  } else {
    text = `You have ${tree.tasks.filter(isOpenTask).length} open tasks in **${tree.title}**. Ask me to break it down, plan a task, or organize your week.\n\n_Local test mode: canned answers._`;
  }
  const list = chats.get(goalId) ?? [];
  const now = new Date().toISOString();
  const userMessage = { id: nextAiMessageId++, role: "user", content: { text: message }, createdAt: now };
  const reply = { id: nextAiMessageId++, role: "assistant", content: proposals.length ? { text, proposals } : { text }, createdAt: now };
  list.push(userMessage, reply);
  chats.set(goalId, list);
  res.status(201).json({ userMessage, reply });
}));

app.delete("/ai/goal/:id/chat", auth, route(async (req, res) => {
  const goalId = id(req.params.id);
  await requireGoal(req.userId, goalId);
  chats.delete(goalId);
  res.json({ cleared: true });
}));

app.put("/ai/goal/:id/chat/messages/:messageId/proposals/:index", auth, route(async (req, res) => {
  const goalId = id(req.params.id);
  await requireGoal(req.userId, goalId);
  const status = checkEnum(req.body?.status, ["open", "applied", "dismissed"], "status");
  const message = (chats.get(goalId) ?? []).find((m) => m.id === Number(req.params.messageId));
  const proposal = message?.content.proposals?.[Number(req.params.index)];
  if (!message || !proposal || !status) throw new HttpError(404, "Message not found");
  proposal.status = status;
  res.json(message);
}));

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;
app.listen(PORT, () =>
  console.log(`Zendoro test backend running on http://localhost:${PORT}`)
);
