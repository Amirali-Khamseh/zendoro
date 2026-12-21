import { request, type APIRequestContext } from "@playwright/test";

/** The local test backend (test-backend/). Never the production API. */
export const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001";

/** localStorage key the app keeps its token under (src/constants/data.ts). */
export const AUTH_KEY = "zendoro-auth-token";

/** The demo account seeded by test-backend/seed.js, with a few goals and tasks. */
export const DEMO_USER = { email: "test@zendoro.dev", password: "password123" };

export type GoalSummary = { id: number; title: string; isGeneral: boolean };
export type Task = { id: number; title: string; goalId: number; status: string };
export type GoalTree = GoalSummary & { tasks: Task[] };

export type TaskInput = {
  title: string;
  description?: string;
  status?: "TODO" | "In Progress" | "Done" | "Kill";
  priority?: "low" | "medium" | "high";
  dueAt?: string;
  estimatedPomodoros?: number;
  todos?: string[];
};

if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(API_URL)) {
  throw new Error(`E2E tests only run against a local backend, not ${API_URL}`);
}

/** A signed-in client for the test backend. */
export class Api {
  private readonly ctx: APIRequestContext;
  readonly token: string;

  private constructor(ctx: APIRequestContext, token: string) {
    this.ctx = ctx;
    this.token = token;
  }

  private static async authenticate(path: string, body: object): Promise<Api> {
    const anon = await request.newContext({ baseURL: API_URL });
    const res = await anon.post(path, { data: body });
    if (!res.ok()) throw new Error(`${path} failed (${res.status()}): ${await res.text()}`);
    const { token } = (await res.json()) as { token: string };
    await anon.dispose();
    const ctx = await request.newContext({
      baseURL: API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });
    return new Api(ctx, token);
  }

  static login(email = DEMO_USER.email, password = DEMO_USER.password) {
    return Api.authenticate("/auth/login", { email, password });
  }

  /** A brand-new account, so a test can change data without touching others. */
  static signup(name = "Robin Tester") {
    const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@zendoro.test`;
    return Api.authenticate("/auth/signup", { name, email, password: "password123" });
  }

  private async call<T>(method: "get" | "post" | "put" | "delete", path: string, data?: object): Promise<T> {
    const res = await this.ctx[method](path, data === undefined ? undefined : { data });
    if (!res.ok()) throw new Error(`${method.toUpperCase()} ${path} failed (${res.status()}): ${await res.text()}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  goals() {
    return this.call<GoalSummary[]>("get", "/goal");
  }

  tree(goalId: number) {
    return this.call<GoalTree>("get", `/goal/${goalId}/tree`);
  }

  createGoal(goal: { title: string; why?: string; description?: string; targetDate?: string; color?: string }) {
    return this.call<GoalSummary>("post", "/goal", goal);
  }

  addTasks(goalId: number, tasks: TaskInput[]) {
    return this.call<Task[]>("post", `/goal/${goalId}/tasks/bulk`, { tasks });
  }

  setHabit(taskId: number, daysOfWeek: number[]) {
    return this.call("put", `/task/${taskId}/habit`, { daysOfWeek });
  }

  dispose() {
    return this.ctx.dispose();
  }
}

const inDays = (days: number, hour = 17) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

/**
 * A goal written to stress narrow screens: long titles, a long unbroken URL,
 * every status, deadlines, a checklist and a habit.
 */
export async function seedStressGoal(api: Api) {
  const goal = await api.createGoal({
    title: "Run the Berlin half marathon in under two hours this spring",
    why: "Because finishing something hard that I trained for over months would prove to me that slow, steady progress actually works.",
    description: "Cross the finish line at the Brandenburg Gate with a chip time below 1:59:59.",
    targetDate: inDays(60).toISOString().slice(0, 10),
    color: "#34d399",
  });
  const tasks = await api.addTasks(goal.id, [
    {
      title: "Build up to four runs a week without picking up an injury along the way",
      status: "In Progress",
      priority: "high",
      dueAt: inDays(3).toISOString(),
      estimatedPomodoros: 12,
      todos: ["Buy proper running shoes after a gait analysis", "Run 5 km without stopping", "Add one long run on Sundays"],
    },
    {
      title: "Read https://www.runnersworld.com/training/a20812270/half-marathon-training-plans/",
      priority: "medium",
      dueAt: inDays(-2).toISOString(),
    },
    { title: "Sign up for the race", status: "Done", priority: "high" },
    { title: "Find a training partner", priority: "low", dueAt: inDays(10).toISOString() },
    { title: "Cycle to work every day", status: "Kill", description: "Too far in winter." },
    { title: "Stretch after every run", status: "In Progress", priority: "medium" },
  ]);
  await api.setHabit(tasks[5].id, [0, 2, 4, 6]);
  return { goal, tasks };
}
