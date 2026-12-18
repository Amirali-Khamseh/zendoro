import { create } from "zustand";
import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { ensureTimezoneSynced } from "@/lib/timezoneSync";
import {
  goalFieldsFromApi,
  useGoalStore,
  type ApiGoalFields,
  type GoalFields,
} from "@/zustand/goalStore";

export type TaskStatus = "TODO" | "In Progress" | "Done" | "Kill";
export type TaskPriority = "low" | "medium" | "high";

export const TASK_STATUSES: TaskStatus[] = ["TODO", "In Progress", "Done", "Kill"];
export const TASK_PRIORITIES: TaskPriority[] = ["low", "medium", "high"];

export type TaskTodo = {
  id: number;
  taskId: number;
  title: string;
  done: boolean;
  position: number;
};

export type TaskReminder = {
  id: number;
  taskId: number;
  kind: "deadline" | "custom";
  title: string;
  date: string;
  time: string;
  completed: boolean;
  remindBeforeMinutes: number | null;
};

export type TaskHabit = {
  id: number;
  taskId: number;
  name: string;
  /** 0 = Monday ... 6 = Sunday */
  daysOfWeek: number[];
  /** Local dates (YYYY-MM-DD) checked off, from about 8 weeks back. */
  checkins: string[];
};

export type GoalTask = {
  id: number;
  goalId: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: Date | null;
  estimatedPomodoros: number | null;
  position: number;
  completedAt: Date | null;
  remindBeforeMinutes: number | null;
  todos: TaskTodo[];
  reminders: TaskReminder[];
  habit: TaskHabit | null;
  focus: { sessions: number; minutes: number };
};

export type GoalTree = GoalFields & { tasks: GoalTask[] };

/** The fields of a task row, as create and update return them. */
type ApiTaskRow = {
  id: number;
  goalId: number;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority?: TaskPriority;
  dueAt?: string | null;
  estimatedPomodoros?: number | null;
  position?: number;
  completedAt?: string | null;
};

type ApiTask = ApiTaskRow & {
  remindBeforeMinutes?: number | null;
  todos?: TaskTodo[];
  reminders?: TaskReminder[];
  habit?: TaskHabit | null;
  focus?: { sessions: number; minutes: number };
};

type ApiTree = ApiGoalFields & { tasks: ApiTask[] };

const toDate = (value: string | null | undefined) => (value ? new Date(value) : null);

const rowFields = (t: ApiTaskRow) => ({
  id: Number(t.id),
  goalId: Number(t.goalId),
  title: t.title,
  description: t.description ?? null,
  status: t.status,
  priority: t.priority ?? "medium",
  dueAt: toDate(t.dueAt),
  estimatedPomodoros: t.estimatedPomodoros ?? null,
  position: t.position ?? 0,
  completedAt: toDate(t.completedAt),
});

export const taskFromApi = (t: ApiTask): GoalTask => ({
  ...rowFields(t),
  remindBeforeMinutes: t.remindBeforeMinutes ?? null,
  todos: t.todos ?? [],
  reminders: t.reminders ?? [],
  habit: t.habit ?? null,
  focus: t.focus ?? { sessions: 0, minutes: 0 },
});

export const treeFromApi = (tree: ApiTree): GoalTree => ({
  ...goalFieldsFromApi(tree),
  tasks: tree.tasks.map(taskFromApi),
});

export type NewTaskInput = {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueAt?: Date | null;
  remindBeforeMinutes?: number | null;
  estimatedPomodoros?: number | null;
  todos?: string[];
  habit?: { daysOfWeek?: number[] };
};

export type TaskPatch = {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueAt?: Date | null;
  remindBeforeMinutes?: number | null;
  estimatedPomodoros?: number | null;
};

const taskBody = (input: NewTaskInput | TaskPatch) => {
  const body: Record<string, unknown> = { ...input };
  if (input.dueAt !== undefined) body.dueAt = input.dueAt ? input.dueAt.toISOString() : null;
  return body;
};

const sortTasks = (tasks: GoalTask[]) =>
  [...tasks].sort((a, b) => a.position - b.position || a.id - b.id);

type TreeStore = {
  trees: Record<number, GoalTree>;
  loading: Record<number, boolean>;
  /** Why the last load of a goal failed: "not-found" or a message. */
  loadErrors: Record<number, string | undefined>;
  /** The last change that failed and was rolled back, for a notice. */
  saveError: string | null;

  fetchTree: (goalId: number) => Promise<GoalTree | null>;
  fetchTrees: (goalIds: number[]) => Promise<void>;
  /** Applies goal field changes made elsewhere (the edit dialog). */
  patchGoal: (goalId: number, fields: Partial<GoalFields>) => void;
  removeTree: (goalId: number) => void;

  addTask: (goalId: number, input: NewTaskInput) => Promise<GoalTask>;
  updateTask: (goalId: number, taskId: number, patch: TaskPatch) => Promise<void>;
  deleteTask: (goalId: number, taskId: number) => Promise<void>;
  reorderTasks: (goalId: number, taskIds: number[]) => Promise<void>;
  /** Files a task under another goal. */
  moveTask: (fromGoalId: number, taskId: number, toGoalId: number) => Promise<void>;
  clearSaveError: () => void;
  clear: () => void;
};

export const useGoalTreeStore = create<TreeStore>()((set, get) => {
  const setTree = (goalId: number, tree: GoalTree) => {
    set((s) => ({ trees: { ...s.trees, [goalId]: tree } }));
    const live = tree.tasks.filter((t) => t.status !== "Kill");
    useGoalStore.getState().setCounts(goalId, {
      taskCount: live.length,
      doneCount: live.filter((t) => t.status === "Done").length,
    });
  };

  const setTasks = (goalId: number, update: (tasks: GoalTask[]) => GoalTask[]) => {
    const tree = get().trees[goalId];
    if (tree) setTree(goalId, { ...tree, tasks: update(tree.tasks) });
  };

  return {
    trees: {},
    loading: {},
    loadErrors: {},
    saveError: null,

    fetchTree: async (goalId) => {
      set((s) => ({ loading: { ...s.loading, [goalId]: true } }));
      try {
        await ensureTimezoneSynced();
        const tree = treeFromApi(await apiFetch<ApiTree>(`/goal/${goalId}/tree`));
        setTree(goalId, tree);
        set((s) => ({
          loading: { ...s.loading, [goalId]: false },
          loadErrors: { ...s.loadErrors, [goalId]: undefined },
        }));
        return tree;
      } catch (e) {
        const notFound = e instanceof ApiError && e.status === 404;
        set((s) => ({
          loading: { ...s.loading, [goalId]: false },
          loadErrors: {
            ...s.loadErrors,
            [goalId]: notFound ? "not-found" : "Couldn't load this goal.",
          },
        }));
        return null;
      }
    },

    fetchTrees: async (goalIds) => {
      await Promise.all(goalIds.map((id) => get().fetchTree(id)));
    },

    patchGoal: (goalId, fields) => {
      const tree = get().trees[goalId];
      if (tree) set((s) => ({ trees: { ...s.trees, [goalId]: { ...tree, ...fields } } }));
    },

    removeTree: (goalId) =>
      set((s) => {
        const trees = { ...s.trees };
        delete trees[goalId];
        return { trees };
      }),

    addTask: async (goalId, input) => {
      try {
        const row = await apiFetch<ApiTaskRow>(`/goal/${goalId}/tasks`, {
          method: "POST",
          body: taskBody(input),
        });
        const task = taskFromApi({ ...row, remindBeforeMinutes: input.remindBeforeMinutes });
        // A task created with a checklist, habit or deadline has parts the
        // create response doesn't include, so reload the goal for those.
        if (input.todos?.length || input.habit || input.remindBeforeMinutes != null) {
          await get().fetchTree(goalId);
        } else {
          setTasks(goalId, (tasks) => sortTasks([...tasks, task]));
        }
        return task;
      } catch (e) {
        set({ saveError: errorMessage(e, "Couldn't add the task. Try again.") });
        throw e;
      }
    },

    updateTask: async (goalId, taskId, patch) => {
      const before = get().trees[goalId]?.tasks.find((t) => t.id === taskId);
      if (!before) return;

      const optimistic: GoalTask = { ...before, ...patch };
      if (patch.status && patch.status !== before.status) {
        optimistic.completedAt = patch.status === "Done" ? new Date() : null;
      }
      setTasks(goalId, (tasks) => tasks.map((t) => (t.id === taskId ? optimistic : t)));

      try {
        const row = await apiFetch<ApiTaskRow>(`/task/${taskId}`, {
          method: "PUT",
          body: taskBody(patch),
        });
        setTasks(goalId, (tasks) =>
          tasks.map((t) => (t.id === taskId ? { ...t, ...rowFields(row) } : t)),
        );
        // Deadline changes add, move or remove the task's reminder.
        if (patch.dueAt !== undefined || patch.remindBeforeMinutes !== undefined) {
          await get().fetchTree(goalId);
        }
      } catch (e) {
        setTasks(goalId, (tasks) => tasks.map((t) => (t.id === taskId ? before : t)));
        set({ saveError: errorMessage(e, "Couldn't save your change, so it was undone.") });
      }
    },

    deleteTask: async (goalId, taskId) => {
      const tree = get().trees[goalId];
      if (!tree) return;
      const before = tree.tasks;
      setTasks(goalId, (tasks) => tasks.filter((t) => t.id !== taskId));
      try {
        await apiFetch(`/task/${taskId}`, { method: "DELETE" });
      } catch (e) {
        setTasks(goalId, () => before);
        set({ saveError: errorMessage(e, "Couldn't delete the task. Try again.") });
      }
    },

    reorderTasks: async (goalId, taskIds) => {
      const tree = get().trees[goalId];
      if (!tree) return;
      const before = tree.tasks;
      const index = new Map(taskIds.map((id, i) => [id, i]));
      setTasks(goalId, (tasks) =>
        sortTasks(tasks.map((t) => ({ ...t, position: index.get(t.id) ?? t.position }))),
      );
      try {
        await apiFetch(`/goal/${goalId}/tasks/order`, { method: "PUT", body: { taskIds } });
      } catch (e) {
        setTasks(goalId, () => before);
        set({ saveError: errorMessage(e, "Couldn't save the new order, so it was undone.") });
      }
    },

    moveTask: async (fromGoalId, taskId, toGoalId) => {
      const tree = get().trees[fromGoalId];
      const moving = tree?.tasks.find((t) => t.id === taskId);
      if (!tree || !moving || fromGoalId === toGoalId) return;
      const before = tree.tasks;
      setTasks(fromGoalId, (tasks) => tasks.filter((t) => t.id !== taskId));
      try {
        await apiFetch(`/task/${taskId}`, { method: "PUT", body: { goalId: toGoalId } });
      } catch (e) {
        setTasks(fromGoalId, () => before);
        set({ saveError: errorMessage(e, "Couldn't move the task. Try again.") });
        return;
      }
      if (get().trees[toGoalId]) {
        await get().fetchTree(toGoalId);
      } else {
        const target = useGoalStore.getState().getGoalById(toGoalId);
        if (target && moving.status !== "Kill") {
          useGoalStore.getState().setCounts(toGoalId, {
            taskCount: target.taskCount + 1,
            doneCount: target.doneCount + (moving.status === "Done" ? 1 : 0),
          });
        }
      }
    },

    clearSaveError: () => set({ saveError: null }),
    clear: () => set({ trees: {}, loading: {}, loadErrors: {}, saveError: null }),
  };
});
