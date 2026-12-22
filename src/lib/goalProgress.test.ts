import { describe, it, expect } from "vitest";
import {
  computeGoalProgress,
  habitWeekCount,
  habitWeekRatio,
  habitWeekText,
  taskProgress,
  weekDates,
} from "./goalProgress";
import { habit, task, todos, tree } from "@/test/goalBuilders";

// Wednesday 2026-12-16, local time. Its week runs Mon 14 to Sun 20.
const today = new Date(2026, 11, 16, 15, 30);

describe("weekDates", () => {
  it("runs Monday to Sunday around the given day", () => {
    expect(weekDates(today)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });

  it("treats Sunday as the end of the week, not the start", () => {
    expect(weekDates(new Date(2026, 11, 20))[0]).toBe("2026-12-14");
    expect(weekDates(new Date(2026, 11, 21))[0]).toBe("2026-12-21");
  });
});

describe("habitWeekRatio", () => {
  it("counts check-ins on scheduled days of this week only", () => {
    // Mon, Wed, Fri scheduled; Mon and Tue checked, plus a Monday last week.
    const h = habit(1, [0, 2, 4], ["2026-12-07", "2026-12-14", "2026-12-15"]);
    expect(habitWeekRatio(h, today)).toBeCloseTo(1 / 3);
  });

  it("is on track when no days are scheduled", () => {
    expect(habitWeekRatio(habit(1, []), today)).toBe(1);
  });
});

describe("a habit's week inside its dates", () => {
  const wedToNextMon = { startDate: "2026-12-16", endDate: "2026-12-21" };

  it("leaves out scheduled days before the start and after the end", () => {
    // Mon, Wed, Fri: Monday came before the habit started.
    const h = habit(1, [0, 2, 4], ["2026-12-14", "2026-12-16"], wedToNextMon);
    expect(habitWeekCount(h, today)).toEqual({ checked: 1, scheduled: 2 });
    expect(habitWeekText(h, today)).toBe("1/2 this week");
  });

  it("says when it starts, that it ended, or that this week has none of its days", () => {
    const at = (startDate: string, endDate: string) => habitWeekText(habit(1, [0], [], { startDate, endDate }), today);
    expect(at("2027-01-04", "2027-02-01")).toBe("Starts Jan 4");
    expect(at("2026-11-02", "2026-12-07")).toBe("Ended");
    expect(at("2026-12-15", "2027-02-01")).toBe("No days this week");
  });
});

describe("taskProgress", () => {
  it("counts Done in full and excludes Kill", () => {
    expect(taskProgress(task(1, { status: "Done", todos: todos(1, 0, 3) }), today)).toBe(1);
    expect(taskProgress(task(1, { status: "Kill" }), today)).toBeNull();
  });

  it("uses the checklist share for open tasks, 0 without a checklist", () => {
    expect(taskProgress(task(1, { todos: todos(1, 1, 4) }), today)).toBe(0.25);
    expect(taskProgress(task(1, { status: "In Progress" }), today)).toBe(0);
  });

  it("counts a habit's days from its start to its end", () => {
    // Mondays: Dec 7, 14, 21 and 28.
    const period = { startDate: "2026-12-07", endDate: "2026-12-28" };
    const h = habit(1, [0], ["2026-12-07", "2026-12-14", "2026-12-21"], period);
    expect(taskProgress(task(1, { habit: h }), today)).toBe(0.75);
    // No Monday between the dates: nothing to do yet, not finished.
    const none = habit(1, [0], [], { startDate: "2026-12-15", endDate: "2026-12-16" });
    expect(taskProgress(task(1, { habit: none }), today)).toBe(0);
  });

  it("uses this week's check-ins for a habit without dates", () => {
    const h = habit(1, [0, 1], ["2026-12-14"]);
    expect(taskProgress(task(1, { habit: h, todos: todos(1, 0, 2) }), today)).toBe(0.5);
  });
});

describe("computeGoalProgress", () => {
  it("reports an empty goal", () => {
    expect(computeGoalProgress(tree([]), today)).toEqual({
      percent: 0,
      tasks: { done: 0, total: 0, killed: 0 },
      todos: { done: 0, total: 0 },
      habits: { count: 0, ratio: 0 },
      isEmpty: true,
    });
  });

  it("averages live tasks and leaves killed ones out", () => {
    const p = computeGoalProgress(
      tree([
        task(1, { status: "Done" }), // 1
        task(2, { todos: todos(2, 1, 2) }), // 0.5
        task(3), // 0
        task(4, { status: "Kill", todos: todos(4, 0, 5) }), // excluded
      ]),
      today,
    );
    expect(p.percent).toBe(50);
    expect(p.tasks).toEqual({ done: 1, total: 3, killed: 1 });
    expect(p.todos).toEqual({ done: 1, total: 2 });
    expect(p.isEmpty).toBe(false);
  });

  it("reports the average habit ratio for the week", () => {
    const p = computeGoalProgress(
      tree([
        task(1, { habit: habit(1, [0, 1], ["2026-12-14", "2026-12-15"]) }), // 1
        task(2, { habit: habit(2, [0, 1, 2, 3], ["2026-12-14"]) }), // 0.25
      ]),
      today,
    );
    expect(p.habits.count).toBe(2);
    expect(p.habits.ratio).toBeCloseTo(0.625);
    expect(p.percent).toBe(63);
  });

  it("is a full 100 when every live task is done", () => {
    const p = computeGoalProgress(
      tree([task(1, { status: "Done" }), task(2, { status: "Kill" })]),
      today,
    );
    expect(p.percent).toBe(100);
  });
});
