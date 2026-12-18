import { describe, it, expect } from "vitest";
import { getJourneyState, isTaskPlanned, unplannedTasks } from "./journey";
import { habit, task, todos, tree } from "@/test/goalBuilders";

const today = new Date(2026, 11, 16);
const states = (t: Parameters<typeof getJourneyState>[0]) =>
  getJourneyState(t, today).steps.map((s) => s.state);

describe("isTaskPlanned", () => {
  it("needs a checklist, a deadline or a habit", () => {
    expect(isTaskPlanned(task(1))).toBe(false);
    expect(isTaskPlanned(task(1, { todos: todos(1, 0, 1) }))).toBe(true);
    expect(isTaskPlanned(task(1, { dueAt: new Date(2027, 0, 1) }))).toBe(true);
    expect(isTaskPlanned(task(1, { habit: habit(1, [0]) }))).toBe(true);
  });

  it("only asks open tasks for a plan", () => {
    const t = tree([task(1), task(2, { status: "Done" }), task(3, { status: "Kill" })]);
    expect(unplannedTasks(t).map((x) => x.id)).toEqual([1]);
  });
});

describe("getJourneyState", () => {
  it("starts at choosing a goal before one exists", () => {
    const j = getJourneyState(null, today);
    expect(j.current).toBe("goal");
    expect(states(null)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
  });

  it("asks for tasks once the goal exists", () => {
    const j = getJourneyState(tree([]), today);
    expect(j.current).toBe("tasks");
    expect(j.steps[0].detail).toBe("Run a marathon");
  });

  it("killed tasks don't count as breaking the goal down", () => {
    expect(getJourneyState(tree([task(1, { status: "Kill" })]), today).current).toBe("tasks");
  });

  it("asks to plan until every open task has a plan", () => {
    const j = getJourneyState(tree([task(1, { todos: todos(1, 0, 2) }), task(2)]), today);
    expect(j.current).toBe("plan");
    expect(j.steps[2].detail).toBe("1 of 2 planned");
  });

  it("moves to focus once everything is planned", () => {
    const j = getJourneyState(
      tree([task(1, { todos: todos(1, 0, 2) }), task(2, { status: "Done" })]),
      today,
    );
    expect(j.current).toBe("focus");
    expect(j.steps[2].state).toBe("done");
  });

  it("marks focus done on its own, even before planning is finished", () => {
    const j = getJourneyState(tree([task(1, { focus: { sessions: 2, minutes: 50 } })]), today);
    expect(j.current).toBe("plan");
    expect(j.steps[3]).toMatchObject({ state: "done", detail: "2 sessions · 50 min" });
  });

  it("tracks progress until the goal is complete", () => {
    const working = tree([
      task(1, { todos: todos(1, 1, 2), focus: { sessions: 1, minutes: 25 } }),
    ]);
    const j = getJourneyState(working, today);
    expect(j.current).toBe("track");
    expect(j.steps[4].detail).toBe("50% done");

    const finished = tree([task(1, { status: "Done", focus: { sessions: 1, minutes: 25 } })]);
    expect(getJourneyState(finished, today).current).toBeNull();
    expect(states(finished)).toEqual(["done", "done", "done", "done", "done"]);
  });

  it("counts a goal marked completed as tracked", () => {
    const t = tree([task(1, { todos: todos(1, 0, 1), focus: { sessions: 1, minutes: 25 } })], {
      status: "completed",
    });
    expect(getJourneyState(t, today).current).toBeNull();
  });
});
