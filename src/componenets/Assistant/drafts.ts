import { format, parseISO } from "date-fns";
import { dateAt, type TaskChange, type TaskDraft, type TaskPlan } from "@/lib/aiApi";
import type { GoalTask, NewTaskInput, TaskPatch, TaskPlanInput } from "@/zustand/goalTreeStore";
import { WEEKDAY_SHORT } from "@/componenets/GoalWorkspace/taskStyles";

// Turning the assistant's drafts into the saves the store already knows how
// to make. Suggested deadlines land at the task's current time of day, else
// 17:00, with the usual reminder an hour before.

const DEFAULT_TIME = "17:00";
const DEFAULT_LEAD_MINUTES = 60;

const timeOf = (d: Date | null) => (d ? format(d, "HH:mm") : DEFAULT_TIME);

/** "Fri, Dec 20" */
export const dayText = (date: string) => format(parseISO(date), "EEE, MMM d");

/** "Mon, Wed, Fri" */
export const daysText = (days: number[]) =>
  days.length === 7 ? "every day" : days.map((d) => WEEKDAY_SHORT[d]).join(", ");

export function draftToTaskInput(draft: TaskDraft): NewTaskInput {
  return {
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    priority: draft.priority,
    estimatedPomodoros: draft.estimatedPomodoros,
    ...(draft.dueDate
      ? { dueAt: dateAt(draft.dueDate, DEFAULT_TIME), remindBeforeMinutes: DEFAULT_LEAD_MINUTES }
      : {}),
    ...(draft.habitDays.length ? { habit: { daysOfWeek: draft.habitDays } } : {}),
  };
}

export type PlanSelection = {
  todos: string[];
  estimate: boolean;
  dueDate: boolean;
  habit: boolean;
};

export function planToInput(task: GoalTask, plan: TaskPlan, pick: PlanSelection): TaskPlanInput {
  const patch: TaskPatch = {};
  if (pick.estimate && plan.estimatedPomodoros != null) patch.estimatedPomodoros = plan.estimatedPomodoros;
  if (pick.dueDate && plan.dueDate) {
    patch.dueAt = dateAt(plan.dueDate, timeOf(task.dueAt));
    if (task.remindBeforeMinutes == null) patch.remindBeforeMinutes = DEFAULT_LEAD_MINUTES;
  }
  return {
    todos: pick.todos.map((t) => t.trim()).filter(Boolean),
    patch,
    habitDays: pick.habit && plan.habitDays.length ? plan.habitDays : undefined,
  };
}

export function changeToPatch(change: TaskChange, task: GoalTask | undefined): TaskPatch {
  const patch: TaskPatch = {};
  if (change.priority) patch.priority = change.priority;
  if (change.status) patch.status = change.status;
  if (change.dueDate) {
    patch.dueAt = dateAt(change.dueDate, timeOf(task?.dueAt ?? null));
    if (task && task.remindBeforeMinutes == null) patch.remindBeforeMinutes = DEFAULT_LEAD_MINUTES;
  }
  return patch;
}
