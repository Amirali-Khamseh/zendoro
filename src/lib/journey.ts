import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import { computeGoalProgress } from "@/lib/goalProgress";

export type JourneyStepId = "goal" | "tasks" | "plan" | "focus" | "track";
export type JourneyStepState = "done" | "current" | "upcoming";

export type JourneyStep = {
  id: JourneyStepId;
  label: string;
  hint: string; // what to do on this step
  state: JourneyStepState;
  detail?: string; // where this goal stands on it
};

export const JOURNEY_STEPS: ReadonlyArray<Pick<JourneyStep, "id" | "label" | "hint">> = [
  { id: "goal", label: "Choose your goal", hint: "Name what you want and why it matters." },
  { id: "tasks", label: "Break it into tasks", hint: "List the pieces of work that get you there." },
  { id: "plan", label: "Plan each task", hint: "Give tasks a checklist, a deadline or a weekly habit." },
  { id: "focus", label: "Focus", hint: "Work on a task in focused Pomodoro sessions." },
  { id: "track", label: "Track progress", hint: "Watch the goal fill up as tasks get done." },
];

/** A task is planned once it has a checklist, a deadline or a weekly habit. */
export function isTaskPlanned(task: GoalTask): boolean {
  return task.todos.length > 0 || task.dueAt !== null || task.habit !== null;
}

/** Live tasks that still need doing but have no plan yet, in list order. */
export function unplannedTasks(tree: GoalTree): GoalTask[] {
  return tree.tasks.filter(
    (t) => (t.status === "TODO" || t.status === "In Progress") && !isTaskPlanned(t),
  );
}

export type JourneyState = {
  steps: JourneyStep[];
  /** The first step that isn't done yet, or null once all are. */
  current: JourneyStepId | null;
};

/**
 * Where a goal is on the journey, derived from the goal itself (nothing is
 * stored). Each step is done on its own terms; the first step that isn't
 * done is the current one. Pass null before a goal exists.
 */
export function getJourneyState(tree: GoalTree | null, today = new Date()): JourneyState {
  const done: Record<JourneyStepId, boolean> = {
    goal: false,
    tasks: false,
    plan: false,
    focus: false,
    track: false,
  };
  const detail: Partial<Record<JourneyStepId, string>> = {};

  if (tree) {
    const live = tree.tasks.filter((t) => t.status !== "Kill");
    const open = live.filter((t) => t.status !== "Done");
    const unplanned = unplannedTasks(tree).length;
    const sessions = live.reduce((n, t) => n + t.focus.sessions, 0);
    const minutes = live.reduce((n, t) => n + t.focus.minutes, 0);
    const progress = computeGoalProgress(tree, today);

    done.goal = true;
    detail.goal = tree.title;

    done.tasks = live.length > 0;
    detail.tasks = live.length === 1 ? "1 task" : `${live.length} tasks`;

    done.plan = live.length > 0 && unplanned === 0;
    if (open.length > 0) detail.plan = `${open.length - unplanned} of ${open.length} planned`;
    else if (live.length > 0) detail.plan = "All tasks done";

    done.focus = sessions > 0;
    if (sessions > 0) {
      detail.focus = `${sessions} ${sessions === 1 ? "session" : "sessions"} · ${minutes} min`;
    }

    done.track = live.length > 0 && (progress.percent >= 100 || tree.status === "completed");
    if (live.length > 0) detail.track = `${progress.percent}% done`;
  }

  const current = JOURNEY_STEPS.find((s) => !done[s.id])?.id ?? null;
  const steps = JOURNEY_STEPS.map((s) => ({
    ...s,
    state: done[s.id] ? "done" : s.id === current ? "current" : "upcoming",
    detail: detail[s.id],
  })) as JourneyStep[];

  return { steps, current };
}
