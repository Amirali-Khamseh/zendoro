import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { useGoalStore } from "./goalStore";

// Mock auth and the time zone report so requests are only the ones under test.
vi.mock("@/lib/authHelpers", () => ({ getAuthToken: () => "test-token" }));
vi.mock("@/lib/timezoneSync", () => ({ ensureTimezoneSynced: async () => {} }));

const apiGoal = (over: Record<string, unknown> = {}) => ({
  id: 1,
  title: "Ship v1",
  description: "desc",
  why: "Users are waiting",
  color: "#60a5fa",
  targetDate: "2026-07-31",
  status: "active",
  position: 0,
  isGeneral: false,
  taskCount: 4,
  doneCount: 1,
  todoIds: [1, 2],
  habitIds: [5],
  reminderIds: [3],
  userId: 1,
  ...over,
});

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
const bodyOf = (fetchMock: ReturnType<typeof vi.fn>, call = 0) =>
  JSON.parse(fetchMock.mock.calls[call][1].body);

const reset = () =>
  useGoalStore.setState({ goals: [], isLoading: false, hasInitialized: false, error: null });

beforeEach(reset);
afterEach(() => vi.unstubAllGlobals());

describe("goalStore.fetchGoals", () => {
  it("maps API goals into the store", async () => {
    mockFetch({ body: [apiGoal(), apiGoal({ id: 2, title: "General", isGeneral: true })] });
    await useGoalStore.getState().fetchGoals();

    const goals = useGoalStore.getState().goals;
    expect(goals).toHaveLength(2);
    expect(goals[0]).toMatchObject({
      title: "Ship v1",
      why: "Users are waiting",
      color: "#60a5fa",
      isGeneral: false,
      taskCount: 4,
      doneCount: 1,
    });
    expect(goals[1].isGeneral).toBe(true);
    expect(useGoalStore.getState().hasInitialized).toBe(true);
  });

  it("parses targetDate as a LOCAL date (no UTC off-by-one)", async () => {
    mockFetch({ body: [apiGoal({ targetDate: "2026-07-31" })] });
    await useGoalStore.getState().fetchGoals();

    const d = useGoalStore.getState().goals[0].targetDate!;
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 6, 31]);
  });

  it("keeps the loaded goals and reports an error when a reload fails", async () => {
    useGoalStore.setState({ goals: [apiGoal() as never] });
    mockFetch({ body: { error: "boom" }, ok: false, status: 500 });
    await useGoalStore.getState().fetchGoals();
    expect(useGoalStore.getState().goals).toHaveLength(1);
    expect(useGoalStore.getState().error).toMatch(/couldn't load/i);
  });
});

describe("goalStore.addGoal", () => {
  it("appends and returns the created goal, sending the date as YYYY-MM-DD", async () => {
    const fetchMock = mockFetch({ body: apiGoal() });
    const created = await useGoalStore.getState().addGoal({
      title: "Ship v1",
      why: "Users are waiting",
      targetDate: new Date(2026, 6, 31), // local July 31
    });

    expect(created.id).toBe(1);
    expect(useGoalStore.getState().goals).toHaveLength(1);
    expect(bodyOf(fetchMock)).toEqual({
      title: "Ship v1",
      why: "Users are waiting",
      targetDate: "2026-07-31",
    });
  });

  it("throws the server's message", async () => {
    mockFetch({ body: { error: "title is required" }, ok: false });
    await expect(useGoalStore.getState().addGoal({ title: "" })).rejects.toThrow(
      "title is required",
    );
  });
});

describe("goalStore.updateGoal / deleteGoal", () => {
  it("replaces the updated goal in place", async () => {
    useGoalStore.setState({ goals: [apiGoal() as never] });
    mockFetch({ body: apiGoal({ title: "Renamed", status: "completed" }) });

    await useGoalStore.getState().updateGoal(1, { title: "Renamed" });
    expect(useGoalStore.getState().goals[0]).toMatchObject({
      title: "Renamed",
      status: "completed",
    });
  });

  it("sends only the fields being changed", async () => {
    const fetchMock = mockFetch({ body: apiGoal() });
    await useGoalStore.getState().updateGoal(1, { status: "archived" });
    expect(bodyOf(fetchMock)).toEqual({ status: "archived" });
  });

  it("can clear the target date on purpose", async () => {
    const fetchMock = mockFetch({ body: apiGoal({ targetDate: null }) });
    await useGoalStore.getState().updateGoal(1, { targetDate: null });
    expect(bodyOf(fetchMock)).toEqual({ targetDate: null });
  });

  it("deleting with tasks removes the goal locally", async () => {
    useGoalStore.setState({ goals: [apiGoal() as never, apiGoal({ id: 2 }) as never] });
    const fetchMock = mockFetch({ body: { message: "Deleted" } });

    await useGoalStore.getState().deleteGoal(1, { withTasks: true });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/goal\/1\?withTasks=true$/);
    expect(useGoalStore.getState().goals.map((g) => g.id)).toEqual([2]);
  });

  it("deleting a goal but keeping its tasks reloads the list (General changed)", async () => {
    useGoalStore.setState({ goals: [apiGoal() as never] });
    const fetchMock = mockFetch(
      { body: { message: "Deleted" } },
      { body: [apiGoal({ id: 9, title: "General", isGeneral: true, taskCount: 5 })] },
    );

    await useGoalStore.getState().deleteGoal(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/goal\/1$/);
    expect(useGoalStore.getState().goals).toMatchObject([{ id: 9, taskCount: 5 }]);
  });

  it("keeps state intact and rethrows when delete fails", async () => {
    useGoalStore.setState({ goals: [apiGoal() as never] });
    mockFetch({ body: { error: "no" }, ok: false, status: 409 });

    await expect(useGoalStore.getState().deleteGoal(1)).rejects.toThrow("no");
    expect(useGoalStore.getState().goals).toHaveLength(1);
  });
});
