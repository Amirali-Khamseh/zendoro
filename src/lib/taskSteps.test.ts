import { describe, it, expect } from "vitest";
import { firstTaskStep, getTaskSteps, spreadDays } from "./taskSteps";
import { habit, task, todos } from "@/test/goalBuilders";

const answers = (t: Parameters<typeof getTaskSteps>[0]) =>
  Object.fromEntries(getTaskSteps(t).map((s) => [s.id, s.answer]));

describe("getTaskSteps", () => {
  it("has only a priority for a new task", () => {
    expect(answers(task(1))).toEqual({
      priority: "Medium",
      checklist: null,
      habit: null,
      deadline: null,
      focus: null,
    });
  });

  it("sums up each answer", () => {
    const planned = task(1, {
      priority: "high",
      todos: todos(1, 1, 3),
      habit: habit(1, [0, 2, 4]),
      dueAt: new Date(2027, 0, 5, 9),
      estimatedPomodoros: 4,
      focus: { sessions: 2, minutes: 50 },
    });
    expect(answers(planned)).toEqual({
      priority: "High",
      checklist: "1/3",
      habit: "3x a week",
      deadline: "Jan 5",
      focus: "2/4",
    });
  });

  it("shows sessions done without an estimate", () => {
    expect(answers(task(1, { focus: { sessions: 2, minutes: 50 } })).focus).toBe("2 done");
  });
});

describe("firstTaskStep", () => {
  it("starts an unplanned task at the first question", () => {
    expect(firstTaskStep(task(1))).toBe("priority");
  });

  it("opens a planned task at its plan", () => {
    const dueAt = new Date(2027, 0, 5);
    expect(firstTaskStep(task(1, { todos: todos(1, 0, 2), habit: habit(1, [0]), dueAt }))).toBe("checklist");
    expect(firstTaskStep(task(1, { habit: habit(1, [0]), dueAt }))).toBe("habit");
    expect(firstTaskStep(task(1, { dueAt }))).toBe("deadline");
  });
});

describe("spreadDays", () => {
  it("gives as many different days as asked for", () => {
    for (let n = 1; n <= 7; n++) expect(new Set(spreadDays(n)).size).toBe(n);
  });
});
