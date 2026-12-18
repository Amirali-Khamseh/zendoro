import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useGoalTreeStore } from "./goalTreeStore";
import { useGoalStore } from "./goalStore";
import { task, tree } from "@/test/goalBuilders";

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
