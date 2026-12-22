import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useGoalTreeStore } from "./goalTreeStore";
import { useGoalStore } from "./goalStore";
import { habit, task, todos, tree } from "@/test/goalBuilders";

vi.mock("@/lib/authHelpers", () => ({ getAuthToken: () => "test-token" }));
vi.mock("@/lib/timezoneSync", () => ({ ensureTimezoneSynced: async () => {} }));

const response = (body: unknown, ok = true, status = ok ? 200 : 400) => ({
  ok,
  status,
  text: async () => JSON.stringify(body),
});
const mockFetch = (...bodies: Array<{ body: unknown; ok?: boolean; status?: number }>) => {
  const fetchMock = vi.fn();
  for (const b of bodies) fetchMock.mockResolvedValueOnce(response(b.body, b.ok ?? true, b.status));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const apiTask = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  userId: 1,
  goalId: 1,
  title: `task ${id}`,
  description: null,
  status: "TODO",
  priority: "medium",
  dueAt: null,
  estimatedPomodoros: null,
  position: id,
  completedAt: null,
  ...over,
});

const store = () => useGoalTreeStore.getState();
const tasksOf = (goalId = 1) => store().trees[goalId].tasks;

beforeEach(() => {
  store().clear();
  useGoalStore.setState({
    goals: [{ ...tree([]), taskCount: 0, doneCount: 0 }],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("fetchTree", () => {
  it("loads a goal with its tasks and parses dates", async () => {
    mockFetch({
      body: {
        id: 1,
        title: "Ship v2",
        targetDate: "2027-02-01",
        status: "active",
        isGeneral: false,
        tasks: [
          {
            ...apiTask(5, { status: "Done", dueAt: "2027-01-10T08:00:00.000Z" }),
            remindBeforeMinutes: 60,
            todos: [{ id: 1, taskId: 5, title: "a", done: true, position: 0 }],
            reminders: [],
            habit: null,
            focus: { sessions: 3, minutes: 75 },
          },
          { ...apiTask(6) },
        ],
      },
    });
    const t = await store().fetchTree(1);

    expect(t?.targetDate?.getDate()).toBe(1);
    expect(t?.tasks[0]).toMatchObject({ id: 5, remindBeforeMinutes: 60, focus: { sessions: 3 } });
    expect(t?.tasks[0].dueAt?.toISOString()).toBe("2027-01-10T08:00:00.000Z");
    expect(t?.tasks[1]).toMatchObject({ todos: [], habit: null, focus: { sessions: 0 } });
    // Goal list counts follow the tree.
    expect(useGoalStore.getState().goals[0]).toMatchObject({ taskCount: 2, doneCount: 1 });
  });

  it("remembers a missing goal as not found", async () => {
    mockFetch({ body: { error: "Goal not found" }, ok: false, status: 404 });
    expect(await store().fetchTree(1)).toBeNull();
    expect(store().loadErrors[1]).toBe("not-found");
  });
});

describe("task changes", () => {
  beforeEach(() => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1), task(2), task(3)]) } });
  });

  it("adds a plain task to the end without reloading", async () => {
    const fetchMock = mockFetch({ body: apiTask(4, { position: 3 }) });
    await store().addTask(1, { title: "task 4" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(tasksOf().map((t) => t.id)).toEqual([1, 2, 3, 4]);
  });

  it("updates optimistically and keeps the server's answer", async () => {
    let resolve!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((r) => (resolve = r))),
    );
    const pending = store().updateTask(1, 2, { status: "Done" });

    expect(tasksOf()[1].status).toBe("Done"); // before the server answers
    expect(tasksOf()[1].completedAt).toBeInstanceOf(Date);

    resolve(response(apiTask(2, { status: "Done", completedAt: "2026-12-18T10:00:00.000Z" })));
    await pending;
    expect(tasksOf()[1].completedAt?.toISOString()).toBe("2026-12-18T10:00:00.000Z");
  });

  it("rolls a failed update back and reports it", async () => {
    mockFetch({ body: { error: "boom" }, ok: false, status: 500 });
    await store().updateTask(1, 2, { title: "Renamed", status: "Done" });
    expect(tasksOf()[1]).toMatchObject({ title: "task 2", status: "TODO" });
    expect(store().saveError).toMatch(/undone/);
  });

  it("reloads the goal after a deadline change", async () => {
    const fetchMock = mockFetch(
      { body: apiTask(2, { dueAt: "2027-01-01T09:00:00.000Z" }) },
      { body: { id: 1, title: "x", targetDate: null, status: "active", tasks: [apiTask(2)] } },
    );
    await store().updateTask(1, 2, { dueAt: new Date("2027-01-01T09:00:00.000Z"), remindBeforeMinutes: 30 });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      dueAt: "2027-01-01T09:00:00.000Z",
      remindBeforeMinutes: 30,
    });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/goal\/1\/tree$/);
  });

  it("reorders optimistically and rolls back on failure", async () => {
    mockFetch({ body: { error: "nope" }, ok: false, status: 400 });
    const pending = store().reorderTasks(1, [3, 1, 2]);
    expect(tasksOf().map((t) => t.id)).toEqual([3, 1, 2]);
    await pending;
    expect(tasksOf().map((t) => t.id)).toEqual([1, 2, 3]);
    expect(store().saveError).toBe("nope");
  });

  it("deletes and restores the task if the server refuses", async () => {
    mockFetch({ body: { error: "Task not found" }, ok: false, status: 404 });
    await store().deleteTask(1, 2);
    expect(tasksOf().map((t) => t.id)).toEqual([1, 2, 3]);
  });
});

describe("checklist", () => {
  beforeEach(() => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1, { todos: todos(1, 1, 2) })]) } });
  });

  it("shows a new item at once, then swaps in the saved one", async () => {
    const fetchMock = mockFetch({
      body: {
        todo: { id: 900, taskId: 1, title: "new", done: false, position: 2 },
        task: apiTask(1, { status: "In Progress" }),
      },
    });
    const pending = store().addTodo(1, 1, "new");
    const shown = tasksOf()[0].todos.at(-1)!;
    expect(shown).toMatchObject({ title: "new", done: false });
    expect(shown.id).toBeLessThan(0);

    await pending;
    expect(tasksOf()[0].todos.map((t) => t.id)).toEqual([100, 101, 900]);
    expect(tasksOf()[0].status).toBe("In Progress");
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/task\/1\/todos$/);
  });

  it("takes the task status the server sets when the list is finished", async () => {
    mockFetch({
      body: {
        todo: { id: 101, taskId: 1, title: "todo 1", done: true, position: 1 },
        task: apiTask(1, { status: "Done", completedAt: "2026-12-18T10:00:00.000Z" }),
      },
    });
    await store().updateTodo(1, 1, 101, { done: true });
    expect(tasksOf()[0].status).toBe("Done");
    expect(tasksOf()[0].todos.every((t) => t.done)).toBe(true);
  });

  it("rolls a failed check back", async () => {
    mockFetch({ body: { error: "nope" }, ok: false, status: 500 });
    await store().updateTodo(1, 1, 101, { done: true });
    expect(tasksOf()[0].todos[1].done).toBe(false);
    expect(store().saveError).toMatch(/undone/);
  });

  it("deletes an item", async () => {
    mockFetch({ body: { task: apiTask(1, { status: "Done" }) } });
    await store().deleteTodo(1, 1, 101);
    expect(tasksOf()[0].todos.map((t) => t.id)).toEqual([100]);
    expect(tasksOf()[0].status).toBe("Done");
  });

  it("only sends the items whose place changed", async () => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1, { todos: todos(1, 0, 3) })]) } });
    const fetchMock = mockFetch({ body: {} }, { body: {} });
    await store().reorderTodos(1, 1, [100, 102, 101]);
    expect(tasksOf()[0].todos.map((t) => t.id)).toEqual([100, 102, 101]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map((c) => c[0]).sort()).toEqual([
      expect.stringMatching(/task-todo\/101$/),
      expect.stringMatching(/task-todo\/102$/),
    ]);
  });
});

describe("habits", () => {
  it("makes a task a habit and keeps its check-ins when the days change", async () => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1)]) } });
    const period = { startDate: "2026-12-14", endDate: "2027-01-10" };
    const fetchMock = mockFetch({ body: { id: 7, taskId: 1, name: "task 1", daysOfWeek: [0, 2, 4], ...period } });
    await store().setHabit(1, 1, { daysOfWeek: [4, 0, 2], ...period });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ daysOfWeek: [0, 2, 4], ...period });
    expect(tasksOf()[0].habit).toMatchObject({ id: 7, daysOfWeek: [0, 2, 4], ...period, checkins: [] });

    useGoalTreeStore.setState({
      trees: { 1: tree([task(1, { habit: habit(1, [0, 2, 4], ["2026-12-14"]) })]) },
    });
    mockFetch({ body: { id: 1, taskId: 1, name: "habit 1", daysOfWeek: [0], ...period } });
    await store().setHabit(1, 1, { daysOfWeek: [0], ...period });
    expect(tasksOf()[0].habit).toMatchObject({ daysOfWeek: [0], checkins: ["2026-12-14"] });
  });

  it("gives an accepted draft's habit dates, and keeps the dates a habit already has", async () => {
    const targetDate = new Date(2099, 5, 1);
    useGoalTreeStore.setState({ trees: { 1: tree([task(1), task(2, { habit: habit(2, [0]) })], { targetDate }) } });
    const bodies = (mock: ReturnType<typeof mockFetch>, path: RegExp) =>
      mock.mock.calls.filter(([url]) => path.test(url)).map(([, init]) => JSON.parse(init.body));
    const reload = { body: { id: 1, title: "g", tasks: [apiTask(1), apiTask(2, { habit: { id: 2, daysOfWeek: [0] } })] } };

    let fetchMock = mockFetch({ body: [] }, reload);
    const dueAt = new Date(2099, 2, 1, 17);
    await store().addTasks(1, [{ title: "a", habit: { daysOfWeek: [1] } }, { title: "b", dueAt, habit: { daysOfWeek: [1] } }]);
    const [{ tasks }] = bodies(fetchMock, /bulk$/);
    expect(tasks[0].habit).toMatchObject({ daysOfWeek: [1], endDate: "2099-06-01" });
    expect(tasks[1].habit).toMatchObject({ daysOfWeek: [1], endDate: "2099-03-01" });

    useGoalTreeStore.setState({ trees: { 1: tree([task(1), task(2, { habit: habit(2, [0]) })], { targetDate }) } });
    fetchMock = mockFetch({ body: {} }, reload);
    await store().applyPlan(1, 1, { todos: [], habitDays: [3] });
    expect(bodies(fetchMock, /habit$/)[0]).toMatchObject({ daysOfWeek: [3], endDate: "2099-06-01" });

    fetchMock = mockFetch({ body: {} }, reload);
    await store().applyPlan(1, 2, { todos: [], habitDays: [3] });
    expect(bodies(fetchMock, /habit$/)[0]).toEqual({ daysOfWeek: [3] });
  });

  it("checks a day off and undoes it if the server refuses", async () => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1, { habit: habit(1, [0, 1]) })]) } });
    const fetchMock = mockFetch({ body: { done: true } }, { body: { error: "x" }, ok: false, status: 500 });

    await store().setCheckin(1, 1, "2026-12-14", true);
    expect(tasksOf()[0].habit?.checkins).toEqual(["2026-12-14"]);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/habit\/1\/checkins\/2026-12-14$/);

    await store().setCheckin(1, 1, "2026-12-14", false);
    expect(tasksOf()[0].habit?.checkins).toEqual(["2026-12-14"]);
    expect(store().saveError).toMatch(/check-in/);
  });

  it("stops a habit", async () => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1, { habit: habit(1, [0]) })]) } });
    mockFetch({ body: { message: "Habit removed" } });
    await store().removeHabit(1, 1);
    expect(tasksOf()[0].habit).toBeNull();
  });
});

describe("focus sessions", () => {
  beforeEach(() => {
    useGoalTreeStore.setState({ trees: { 1: tree([task(1, { focus: { sessions: 2, minutes: 50 } })]) } });
  });

  it("saves a finished session on the local day and counts it toward the task", async () => {
    const fetchMock = mockFetch({ body: { id: 1 } });
    const endedAt = new Date(2026, 11, 18, 23, 30); // late evening, local time
    await store().logFocusSession(1, {
      taskId: 1,
      modeName: "Standard",
      plannedMinutes: 25,
      actualMinutes: 25,
      startedAt: new Date(2026, 11, 18, 23, 5),
      endedAt,
      completed: true,
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ taskId: 1, actualMinutes: 25, completed: true, date: "2026-12-18" });
    expect(body.endedAt).toBe(endedAt.toISOString());
    expect(tasksOf()[0].focus).toEqual({ sessions: 3, minutes: 75 });
  });

  it("saves a skipped session without counting it", async () => {
    mockFetch({ body: { id: 2 } });
    await store().logFocusSession(1, {
      taskId: 1,
      plannedMinutes: 25,
      actualMinutes: 10,
      startedAt: new Date(),
      endedAt: new Date(),
      completed: false,
    });
    expect(tasksOf()[0].focus).toEqual({ sessions: 2, minutes: 50 });
  });
});
