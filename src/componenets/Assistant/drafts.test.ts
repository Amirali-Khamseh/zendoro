import { describe, expect, it } from "vitest";
import type { GoalTask } from "@/zustand/goalTreeStore";
import { changeToPatch, daysText, draftToTaskInput, planToInput } from "./drafts";

const task = (overrides: Partial<GoalTask> = {}): GoalTask =>
  ({
    id: 7,
    goalId: 1,
    title: "Practice speaking",
    description: null,
    status: "TODO",
    priority: "medium",
    dueAt: null,
    remindBeforeMinutes: null,
    estimatedPomodoros: null,
    position: 0,
    completedAt: null,
    todos: [],
    reminders: [],
    habit: null,
    focus: { sessions: 0, minutes: 0 },
    ...overrides,
  }) as GoalTask;

const local = (d: Date | null | undefined) =>
  d ? [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()] : null;

describe("draftToTaskInput", () => {
  it("gives a dated draft a 17:00 deadline with the usual reminder, and a habit when it repeats", () => {
    const input = draftToTaskInput({
      title: "  Join a course ",
      description: "",
      priority: "high",
      estimatedPomodoros: 3,
      dueDate: "2027-01-15",
      habitDays: [1, 3],
    });
    expect(input).toMatchObject({
      title: "Join a course",
      description: null,
      priority: "high",
      estimatedPomodoros: 3,
      remindBeforeMinutes: 60,
      habit: { daysOfWeek: [1, 3] },
    });
    expect(local(input.dueAt)).toEqual([2027, 1, 15, 17, 0]);
  });

  it("leaves out the deadline and habit when there are none", () => {
    const input = draftToTaskInput({
      title: "Read",
      description: "One chapter",
      priority: "low",
      estimatedPomodoros: null,
      dueDate: null,
      habitDays: [],
    });
    expect(input).toEqual({ title: "Read", description: "One chapter", priority: "low", estimatedPomodoros: null });
  });
});

describe("planToInput", () => {
  const plan = { todos: ["Make flashcards", " "], estimatedPomodoros: 4, dueDate: "2027-02-01", habitDays: [0, 2], tip: "" };

  it("applies only what was ticked, keeping the task's time of day", () => {
    const t = task({ dueAt: new Date(2027, 0, 20, 9, 30), remindBeforeMinutes: 30 });
    const input = planToInput(t, plan, { todos: ["Make flashcards", " "], estimate: false, dueDate: true, habit: false });
    expect(input.todos).toEqual(["Make flashcards"]);
    expect(input.habitDays).toBeUndefined();
    expect(input.patch?.estimatedPomodoros).toBeUndefined();
    expect(local(input.patch?.dueAt)).toEqual([2027, 2, 1, 9, 30]);
    // The task already has a reminder lead time: keep it.
    expect(input.patch?.remindBeforeMinutes).toBeUndefined();
  });

  it("adds a reminder to a new deadline and sets the habit", () => {
    const input = planToInput(task(), plan, { todos: [], estimate: true, dueDate: true, habit: true });
    expect(input.patch).toMatchObject({ estimatedPomodoros: 4, remindBeforeMinutes: 60 });
    expect(local(input.patch?.dueAt)).toEqual([2027, 2, 1, 17, 0]);
    expect(input.habitDays).toEqual([0, 2]);
  });
});

describe("changeToPatch", () => {
  it("turns a suggested change into a task update", () => {
    const t = task({ dueAt: new Date(2026, 11, 10, 8, 0), remindBeforeMinutes: 60 });
    const patch = changeToPatch(
      {
        taskId: 7,
        taskTitle: t.title,
        priority: "high",
        status: "In Progress",
        dueDate: "2026-12-22",
        reason: "",
        current: { priority: "medium", status: "TODO", dueAt: t.dueAt!.toISOString() },
      },
      t,
    );
    expect(patch).toMatchObject({ priority: "high", status: "In Progress" });
    expect(local(patch.dueAt)).toEqual([2026, 12, 22, 8, 0]);
    expect(patch.remindBeforeMinutes).toBeUndefined();
  });
});

describe("daysText", () => {
  it("names the days, or says every day", () => {
    expect(daysText([0, 2, 4])).toBe("Mon, Wed, Fri");
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe("every day");
  });
});
