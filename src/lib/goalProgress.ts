import { format, parseISO } from "date-fns";
import { habitTotals, inPeriod } from "@/lib/habitPeriod";
import type { GoalTask, GoalTree, TaskHabit } from "@/zustand/goalTreeStore";

export type GoalProgress = {
  percent: number; // 0 to 100, the headline number
  tasks: { done: number; total: number; killed: number }; // total excludes killed
  todos: { done: number; total: number }; // checklist items of live tasks
  habits: { count: number; ratio: number }; // this week, averaged over habits
  isEmpty: boolean; // no live tasks yet
};

/** A local date as YYYY-MM-DD. */
export function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Monday to Sunday of the week `today` is in, as local YYYY-MM-DD dates. */
export function weekDates(today: Date): string[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return localDateString(day);
  });
}

/** This week's scheduled days for a habit, inside its dates, and how many are checked off. */
export function habitWeekCount(habit: TaskHabit, today: Date): { checked: number; scheduled: number } {
  const week = weekDates(today);
  const scheduled = habit.daysOfWeek.filter((d) => d >= 0 && d <= 6 && inPeriod(habit, week[d]));
  const checked = new Set(habit.checkins);
  return { checked: scheduled.filter((d) => checked.has(week[d])).length, scheduled: scheduled.length };
}

/** Where a habit stands this week, in a few words: "1/3 this week", "Starts Jan 5", "Ended". */
export function habitWeekText(habit: TaskHabit, today: Date): string {
  const { checked, scheduled } = habitWeekCount(habit, today);
  if (scheduled > 0) return `${checked}/${scheduled} this week`;
  const date = localDateString(today);
  if (habit.startDate && habit.startDate > date) return `Starts ${format(parseISO(habit.startDate), "MMM d")}`;
  if (habit.endDate && habit.endDate < date) return "Ended";
  return "No days this week";
}

/**
 * Share of this week's scheduled days that are checked off (0 to 1). A
 * habit with no scheduled days counts as on track.
 */
export function habitWeekRatio(habit: TaskHabit, today: Date): number {
  const { checked, scheduled } = habitWeekCount(habit, today);
  return scheduled === 0 ? 1 : checked / scheduled;
}

/**
 * How far along one task is, 0 to 1, or null for a killed task (abandoned,
 * so it doesn't count either way):
 *  - Done counts in full,
 *  - a habit counts the share of its days, from start to end, checked off
 *    (or of this week's days if it has no start or end),
 *  - otherwise the share of its checklist that's done, and 0 without one.
 */
export function taskProgress(task: GoalTask, today = new Date()): number | null {
  if (task.status === "Kill") return null;
  if (task.status === "Done") return 1;
  if (task.habit) {
    const totals = habitTotals(task.habit);
    if (!totals) return habitWeekRatio(task.habit, today);
    return totals.total === 0 ? 0 : totals.checked / totals.total;
  }
  if (task.todos.length === 0) return 0;
  return task.todos.filter((t) => t.done).length / task.todos.length;
}

/** A goal's progress: the average of its live tasks. */
export function computeGoalProgress(tree: GoalTree, today = new Date()): GoalProgress {
  const live = tree.tasks.filter((t) => t.status !== "Kill");
  const scores = live.map((t) => taskProgress(t, today) ?? 0);
  const habits = live.filter((t) => t.habit);
  const habitRatios = habits.map((t) => habitWeekRatio(t.habit!, today));
  const todos = live.flatMap((t) => t.todos);

  return {
    percent: live.length
      ? Math.round((scores.reduce((a, b) => a + b, 0) / live.length) * 100)
      : 0,
    tasks: {
      done: live.filter((t) => t.status === "Done").length,
      total: live.length,
      killed: tree.tasks.length - live.length,
    },
    todos: { done: todos.filter((t) => t.done).length, total: todos.length },
    habits: {
      count: habits.length,
      ratio: habits.length ? habitRatios.reduce((a, b) => a + b, 0) / habits.length : 0,
    },
    isEmpty: live.length === 0,
  };
}
