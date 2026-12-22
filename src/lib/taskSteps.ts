import { format } from "date-fns";
import type { GoalTask } from "@/zustand/goalTreeStore";
import { isTaskPlanned } from "@/lib/journey";

export type TaskStepId = "priority" | "checklist" | "habit" | "deadline" | "focus";

export type TaskStep = {
  id: TaskStepId;
  label: string;
  question: string;
  hint: string; // what the answer is used for
  /** The answer so far, short enough for the timeline; null when there is none. */
  answer: string | null;
};

const TASK_STEPS: ReadonlyArray<Omit<TaskStep, "answer">> = [
  {
    id: "priority",
    label: "Priority",
    question: "What is the priority of this task?",
    hint: "It helps you choose what to work on first.",
  },
  {
    id: "checklist",
    label: "Checklist",
    question: "What are the steps to finish it?",
    hint: "Break it into small pieces you can check off one by one.",
  },
  {
    id: "habit",
    label: "Habit",
    question: "When and how often do you want to work on it?",
    hint: "Pick a start and an end, then your days in between. It becomes a habit to check off. Skip this for a one-off task.",
  },
  {
    id: "deadline",
    label: "Deadline",
    question: "When does it need to be done?",
    hint: "You can get a reminder email before it's due.",
  },
  {
    id: "focus",
    label: "Focus",
    question: "How many focus sessions will it take?",
    hint: "A rough guess is enough. Each session is one Pomodoro.",
  },
];

const PRIORITY_ANSWER = { high: "High", medium: "Medium", low: "Low" };

function answerFor(id: TaskStepId, task: GoalTask): string | null {
  switch (id) {
    case "priority":
      return PRIORITY_ANSWER[task.priority];
    case "checklist":
      return task.todos.length ? `${task.todos.filter((t) => t.done).length}/${task.todos.length}` : null;
    case "habit":
      return task.habit ? `${task.habit.daysOfWeek.length}x a week` : null;
    case "deadline":
      return task.dueAt ? format(task.dueAt, "MMM d") : null;
    case "focus": {
      const { sessions } = task.focus;
      if (task.estimatedPomodoros) return `${sessions}/${task.estimatedPomodoros}`;
      return sessions ? `${sessions} done` : null;
    }
  }
}

/** The questions that plan a task, in order, with this task's answers. */
export const getTaskSteps = (task: GoalTask): TaskStep[] =>
  TASK_STEPS.map((s) => ({ ...s, answer: answerFor(s.id, task) }));

/**
 * Where a task's panel opens: at the first question for a task with no plan,
 * else at the part of the plan you come back to (its checklist, habit or deadline).
 */
export function firstTaskStep(task: GoalTask): TaskStepId {
  if (!isTaskPlanned(task)) return "priority";
  if (task.todos.length) return "checklist";
  return task.habit ? "habit" : "deadline";
}

const SPREAD: Record<number, number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
};

/** Days (0 = Monday) for a habit done `times` a week, with rest days in between where they fit. */
export const spreadDays = (times: number): number[] => SPREAD[Math.min(7, Math.max(1, times))];
