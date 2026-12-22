const { Pool, defaults } = require("pg");
const bcrypt = require("bcryptjs");

// TIMESTAMP columns hold UTC; pg would otherwise send Dates in the machine's zone.
defaults.parseInputDatesAsUTC = true;

// Schema and demo data for the local mock backend. The tables mirror the real
// backend's goal-first model (src/db/schema.ts in the real backend):
//
//   users ─< goals ─< tasks ─< task_todos
//                       ├──< reminders (kind = deadline | custom)
//                       ├──  habits ─< habit_checkins
//                       └──< focus_sessions
//
// Bump SCHEMA_VERSION whenever the tables change: on start the mock drops and
// recreates everything (it only holds throwaway demo data) when the stored
// version differs, so an old Docker volume can't leave stale tables behind.
const SCHEMA_VERSION = 3;

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/zendoro_test",
});

async function waitForDb(retries = 15, delayMs = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query("SELECT 1");
      console.log("Database ready.");
      return;
    } catch {
      console.log(`Waiting for database... (${i + 1}/${retries})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error("Could not connect to database after retries.");
}

const ALL_TABLES = [
  // current
  "focus_sessions",
  "habit_checkins",
  "habits",
  "reminders",
  "task_todos",
  "tasks",
  "goals",
  "timer_modes",
  "session_counts",
  "users",
  // from schema version 1
  "goal_todos",
  "goal_habits",
  "goal_reminders",
  "hobbies",
  "todos",
];

async function resetSchemaIfStale() {
  await pool.query("CREATE TABLE IF NOT EXISTS mock_schema (version INTEGER NOT NULL)");
  const { rows } = await pool.query("SELECT version FROM mock_schema LIMIT 1");
  if (rows[0]?.version === SCHEMA_VERSION) return false;
  console.log(`Mock schema is v${rows[0]?.version ?? 1}, rebuilding as v${SCHEMA_VERSION}.`);
  await pool.query(`DROP TABLE IF EXISTS ${ALL_TABLES.join(", ")} CASCADE`);
  await pool.query("DELETE FROM mock_schema");
  await pool.query("INSERT INTO mock_schema (version) VALUES ($1)", [SCHEMA_VERSION]);
  return true;
}

async function createTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      timezone VARCHAR(64),
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS goals (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      why TEXT,
      color VARCHAR(20),
      target_date DATE,
      status VARCHAR(20) DEFAULT 'active' NOT NULL,
      position INTEGER DEFAULT 0 NOT NULL,
      is_general BOOLEAN DEFAULT false NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW() NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS goals_one_general_per_user ON goals (user_id) WHERE is_general;

    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'TODO',
      priority VARCHAR(10) NOT NULL DEFAULT 'medium',
      due_at TIMESTAMP,
      estimated_pomodoros INTEGER,
      position INTEGER DEFAULT 0 NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL,
      completed_at TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS task_todos (
      id SERIAL PRIMARY KEY,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      done BOOLEAN DEFAULT false NOT NULL,
      position INTEGER DEFAULT 0 NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS habits (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      days_of_week SMALLINT[] DEFAULT '{0,1,2,3,4,5,6}' NOT NULL,
      start_date DATE,
      end_date DATE
    );

    CREATE TABLE IF NOT EXISTS habit_checkins (
      habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL,
      PRIMARY KEY (habit_id, date)
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      kind VARCHAR(10) NOT NULL DEFAULT 'custom',
      title VARCHAR(255) NOT NULL,
      description TEXT,
      date DATE NOT NULL,
      time VARCHAR(10) NOT NULL,
      priority VARCHAR(10) NOT NULL DEFAULT 'medium',
      completed BOOLEAN DEFAULT false NOT NULL,
      remind_before_minutes INTEGER,
      reminder_email_sent_at TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS reminders_one_deadline_per_task ON reminders (task_id) WHERE kind = 'deadline';

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
      mode_name VARCHAR(255),
      planned_minutes INTEGER NOT NULL,
      actual_minutes INTEGER NOT NULL,
      started_at TIMESTAMP NOT NULL,
      ended_at TIMESTAMP NOT NULL,
      completed BOOLEAN DEFAULT true NOT NULL,
      created_at TIMESTAMP DEFAULT NOW() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timer_modes (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50),
      focus_time INTEGER,
      short_break INTEGER,
      long_break INTEGER,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS session_counts (
      id SERIAL PRIMARY KEY,
      session_count INTEGER DEFAULT 0,
      date DATE DEFAULT CURRENT_DATE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

// ── Demo data ────────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
const isoDate = (d) => d.toISOString().slice(0, 10);
const daysFromNow = (n) => new Date(Date.now() + n * DAY);
// A UTC instant n days from today at hh:mm UTC.
const dueIn = (n, hh = 17, mm = 0) => {
  const d = daysFromNow(n);
  d.setUTCHours(hh, mm, 0, 0);
  return d;
};
const mondayThisWeek = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
};

async function insertOne(sql, params) {
  const { rows } = await pool.query(sql + " RETURNING id", params);
  return rows[0].id;
}

async function seedDemoUser() {
  const passwordHash = bcrypt.hashSync("password123", 10);
  const uid = await insertOne(
    "INSERT INTO users (name, email, password) VALUES ($1, $2, $3)",
    ["Alice Demo", "test@zendoro.dev", passwordHash]
  );

  const goal = (title, fields = {}) =>
    insertOne(
      "INSERT INTO goals (user_id, title, description, why, color, target_date, status, position, is_general) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [
        uid,
        title,
        fields.description ?? null,
        fields.why ?? null,
        fields.color ?? null,
        fields.targetDate ?? null,
        fields.status ?? "active",
        fields.position ?? 0,
        fields.isGeneral ?? false,
      ]
    );

  let position = 0;
  const task = async (goalId, title, f = {}) => {
    const id = await insertOne(
      `INSERT INTO tasks (user_id, goal_id, title, description, status, priority, due_at, estimated_pomodoros, position, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        uid,
        goalId,
        title,
        f.description ?? null,
        f.status ?? "TODO",
        f.priority ?? "medium",
        f.dueAt ?? null,
        f.estimate ?? null,
        position++,
        f.status === "Done" ? daysFromNow(-1) : null,
      ]
    );
    for (const [i, todo] of (f.todos ?? []).entries()) {
      const [todoTitle, done] = Array.isArray(todo) ? todo : [todo, false];
      await pool.query(
        "INSERT INTO task_todos (task_id, title, done, position) VALUES ($1, $2, $3, $4)",
        [id, todoTitle, done, i]
      );
    }
    if (f.dueAt && f.remindBefore !== undefined) {
      const iso = f.dueAt.toISOString();
      await pool.query(
        `INSERT INTO reminders (user_id, task_id, kind, title, description, date, time, priority, completed, remind_before_minutes)
         VALUES ($1, $2, 'deadline', $3, $4, $5, $6, $7, $8, $9)`,
        [uid, id, title, f.description ?? null, iso.slice(0, 10), iso.slice(11, 16), f.priority ?? "medium",
          f.status === "Done" || f.status === "Kill", f.remindBefore]
      );
    }
    if (f.habit) {
      const monday = mondayThisWeek();
      // Eight weeks, of which this is the fourth.
      const habitId = await insertOne(
        "INSERT INTO habits (user_id, task_id, name, days_of_week, start_date, end_date) VALUES ($1, $2, $3, $4, $5, $6)",
        [uid, id, title, f.habit.days ?? [0, 1, 2, 3, 4, 5, 6],
          isoDate(new Date(monday.getTime() - 21 * DAY)), isoDate(new Date(monday.getTime() + 34 * DAY))]
      );
      // Check-ins: given weekday offsets of this week, plus the earlier weeks.
      for (const offset of f.habit.thisWeek ?? []) {
        const d = new Date(monday.getTime() + offset * DAY);
        if (d <= new Date()) {
          await pool.query("INSERT INTO habit_checkins (habit_id, date) VALUES ($1, $2)", [habitId, isoDate(d)]);
        }
      }
      for (let week = 1; week <= 3; week++) {
        for (const offset of f.habit.days ?? [0, 1, 2, 3, 4, 5, 6]) {
          if ((offset + week) % 3 === 0) continue; // a realistic miss now and then
          const d = new Date(monday.getTime() - week * 7 * DAY + offset * DAY);
          await pool.query("INSERT INTO habit_checkins (habit_id, date) VALUES ($1, $2)", [habitId, isoDate(d)]);
        }
      }
    }
    return id;
  };

  const focus = async (taskId, daysAgo, minutes = 25, mode = "Standard") => {
    const end = new Date(Date.now() - daysAgo * DAY);
    const start = new Date(end.getTime() - minutes * 60 * 1000);
    await pool.query(
      `INSERT INTO focus_sessions (user_id, task_id, mode_name, planned_minutes, actual_minutes, started_at, ended_at, completed)
       VALUES ($1, $2, $3, $4, $4, $5, $6, true)`,
      [uid, taskId, mode, minutes, start, end]
    );
  };

  // Goal 1: a work project, mid-flight.
  const ship = await goal("Ship Zendoro v2", {
    description: "Release the goal-first redesign to everyone.",
    why: "So the app finally helps people go from a goal to today's next step.",
    color: "#60a5fa",
    targetDate: isoDate(daysFromNow(45)),
    position: 0,
  });
  const dashboard = await task(ship, "Onboarding tour", {
    description: "Walk new users through creating their first goal",
    status: "In Progress",
    priority: "high",
    dueAt: dueIn(5),
    remindBefore: 60,
    estimate: 8,
    todos: [["Write the copy", true], ["Step highlight component", true], "Skip and resume", "Empty states"],
  });
  const tests = await task(ship, "Write unit tests", {
    status: "Done",
    estimate: 4,
    todos: [["Store tests", true], ["Progress maths", true]],
  });
  await task(ship, "Mobile responsive layout", {
    priority: "medium",
    dueAt: dueIn(12),
    estimate: 6,
    todos: ["Top bar menu", "Goal tree outline view", "Focus mode"],
  });
  await task(ship, "Dark mode toggle", { priority: "low" });
  await task(ship, "Build native mobile app", { status: "Kill", description: "Deprioritized" });

  // Goal 2: health, habit-heavy.
  const fit = await goal("Get fit", {
    why: "More energy for everything else.",
    color: "#34d399",
    targetDate: isoDate(daysFromNow(90)),
    position: 1,
  });
  await task(fit, "Morning workout", {
    status: "In Progress",
    habit: { days: [0, 2, 4], thisWeek: [0, 2] },
  });
  await task(fit, "Drink 2L water", {
    status: "In Progress",
    habit: { thisWeek: [0, 1, 2, 3] },
  });
  await task(fit, "Run a 10k", {
    dueAt: dueIn(30, 8),
    remindBefore: 1440,
    todos: [["Buy running shoes", true], "Run 5k without stopping", "Sign up for a race"],
  });

  // Goal 3: learning.
  const german = await goal("Learn Spanish to A2", {
    description: "Hold a simple conversation",
    why: "To get by on next summer's trip to Spain.",
    color: "#f59e0b",
    targetDate: isoDate(daysFromNow(120)),
    position: 2,
  });
  const vocab = await task(german, "Daily vocab practice", {
    status: "In Progress",
    estimate: 20,
    habit: { thisWeek: [0, 1, 3] },
  });
  await task(german, "Book a conversation class", {
    priority: "high",
    dueAt: dueIn(2, 10),
    remindBefore: 120,
    todos: ["Compare schools", "Pick a weekly slot"],
  });
  await task(german, "Finish textbook chapter 5", {
    todos: [["Reading", true], "Grammar exercises", "Listening"],
  });

  // Goal 4: a side project, just getting going.
  const site = await goal("Launch my portfolio site", {
    why: "So recruiters see my work, not just a CV.",
    color: "#a78bfa",
    targetDate: isoDate(daysFromNow(30)),
    position: 3,
  });
  await task(site, "Pick a domain", { status: "Done", priority: "high", todos: [["Shortlist three names", true], ["Buy it", true]] });
  const about = await task(site, "Write the About page", {
    status: "In Progress",
    priority: "high",
    dueAt: dueIn(4, 18),
    remindBefore: 60,
    estimate: 3,
    todos: [["Draft the intro", true], "Add a photo", "Link my projects"],
  });
  await task(site, "Case study for each project", { estimate: 6, todos: ["Zendoro", "Weather app", "CLI tool"] });
  await task(site, "Deploy to Vercel", { priority: "medium", dueAt: dueIn(14, 12), remindBefore: 1440 });

  // General: what isn't filed under a goal (an overdue item included).
  const general = await goal("General", {
    description: "Tasks that are not filed under a goal yet.",
    isGeneral: true,
    position: 4,
  });
  await task(general, "Submit expense report", { priority: "high", dueAt: dueIn(-3), remindBefore: 0 });
  await task(general, "Call dentist", { priority: "low", dueAt: dueIn(1, 9), remindBefore: 30 });

  // Focus history.
  for (const daysAgo of [0, 0, 0, 1, 1, 2, 4]) await focus(dashboard, daysAgo);
  await focus(tests, 3, 45, "Extended");
  for (const daysAgo of [0, 1, 2, 3]) await focus(vocab, daysAgo, 25);
  for (const daysAgo of [1, 2]) await focus(about, daysAgo, 25);

  await pool.query(`
    INSERT INTO timer_modes (name, focus_time, short_break, long_break, user_id) VALUES
    ('Standard', ${25 * 60 * 1000}, ${5 * 60 * 1000}, ${15 * 60 * 1000}, ${uid}),
    ('Extended', ${45 * 60 * 1000}, ${10 * 60 * 1000}, ${20 * 60 * 1000}, ${uid}),
    ('Long run', ${90 * 60 * 1000}, ${15 * 60 * 1000}, ${30 * 60 * 1000}, ${uid})
  `);
  await pool.query(
    "INSERT INTO session_counts (session_count, date, user_id) VALUES ($1, $2, $3)",
    [4, isoDate(new Date()), uid]
  );
}

async function seed() {
  await waitForDb();
  await resetSchemaIfStale();
  await createTables();

  const { rows: existing } = await pool.query("SELECT id FROM users WHERE email = $1", ["test@zendoro.dev"]);
  if (existing.length > 0) {
    console.log("Seed data already present. Skipping.");
  } else {
    await seedDemoUser();
    console.log("Seeded database with test user: test@zendoro.dev / password123");
  }

  // A user with nothing yet, for trying the first-run "Start with a goal" screen.
  await pool.query(
    "INSERT INTO users (name, email, password) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING",
    ["New Demo", "new@zendoro.dev", bcrypt.hashSync("password123", 10)]
  );
  console.log("Empty test user: new@zendoro.dev / password123");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
