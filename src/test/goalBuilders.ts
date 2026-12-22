import type { HabitPeriod } from "@/lib/habitPeriod";
import type { GoalTask, GoalTree, TaskHabit } from "@/zustand/goalTreeStore";

// Builders for goal trees in tests. Every field has a plain default.

export const task = (id: number, over: Partial<GoalTask> = {}): GoalTask => ({
  id,
  goalId: 1,
  title: `task ${id}`,
  description: null,
  status: "TODO",
  priority: "medium",
  dueAt: null,
  estimatedPomodoros: null,
  position: id,
  completedAt: null,
  remindBeforeMinutes: null,
  todos: [],
  reminders: [],
  habit: null,
  focus: { sessions: 0, minutes: 0 },
  ...over,
});

/** A checklist with `done` of `total` items checked. */
export const todos = (taskId: number, done: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({
    id: taskId * 100 + i,
    taskId,
    title: `todo ${i}`,
    done: i < done,
    position: i,
  }));

export const habit = (
  taskId: number,
  daysOfWeek: number[],
  checkins: string[] = [],
  period: HabitPeriod = { startDate: null, endDate: null },
): TaskHabit => ({
  id: taskId,
  taskId,
  name: `habit ${taskId}`,
  daysOfWeek,
  ...period,
  checkins,
});

export const tree = (tasks: GoalTask[], over: Partial<GoalTree> = {}): GoalTree => ({
  id: 1,
  title: "Run a marathon",
  description: null,
  why: null,
  color: null,
  targetDate: null,
  status: "active",
  position: 0,
  isGeneral: false,
  tasks,
  ...over,
});
