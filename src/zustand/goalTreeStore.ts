import { create } from "zustand";
import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { localDateString } from "@/lib/goalProgress";
import { defaultHabitPeriod } from "@/lib/habitPeriod";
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
  /** First and last day, local YYYY-MM-DD. Null on habits from before they had dates. */
  startDate: string | null;
  endDate: string | null;
  /** Local dates (YYYY-MM-DD) checked off, from its start or about 8 weeks back, whichever is earlier. */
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

type ApiTodo = { id: number; taskId: number; title: string; done: boolean; position?: number };
/** Checklist changes answer with the task too: finishing the list can complete it. */
type ApiTodoResponse = { todo: ApiTodo; task: ApiTaskRow };
type ApiHabitRow = {
  id: number;
  taskId: number;
  name: string;
  daysOfWeek: number[];
  startDate?: string | null;
  endDate?: string | null;
};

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
  habit: t.habit ? { ...t.habit, startDate: t.habit.startDate ?? null, endDate: t.habit.endDate ?? null } : null,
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
  /** Runs for the default period (see defaultHabitPeriod) unless it has dates. */
  habit?: { daysOfWeek?: number[]; startDate?: string; endDate?: string };
};

/** A habit's schedule: which weekdays (0 = Monday), from when to when. */
export type HabitPlan = Pick<TaskHabit, "daysOfWeek" | "startDate" | "endDate">;

export type TaskPlanInput = {
  todos: string[];
  patch?: TaskPatch;
  /** Weekdays for a weekly habit; leave out to keep the habit as it is. Its dates stay, too. */
  habitDays?: number[];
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

const todoFromApi = (t: ApiTodo): TaskTodo => ({
  id: Number(t.id),
  taskId: Number(t.taskId),
  title: t.title,
  done: Boolean(t.done),
  position: t.position ?? 0,
});

const sortTodos = (todos: TaskTodo[]) =>
  [...todos].sort((a, b) => a.position - b.position || a.id - b.id);

export type FocusSessionInput = {
  taskId?: number | null;
  modeName?: string | null;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: Date;
  endedAt: Date;
  completed: boolean;
};

let tempIds = 0;
/** Ids for items shown before the server has answered; never sent to it. */
const tempId = () => --tempIds;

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
  /** Adds several tasks in one request (accepting the assistant's drafts). */
  addTasks: (goalId: number, inputs: NewTaskInput[]) => Promise<void>;
  /** Saves an accepted plan for one task: checklist steps, then fields, then habit. */
  applyPlan: (goalId: number, taskId: number, plan: TaskPlanInput) => Promise<void>;
  updateTask: (goalId: number, taskId: number, patch: TaskPatch) => Promise<void>;
  deleteTask: (goalId: number, taskId: number) => Promise<void>;
  reorderTasks: (goalId: number, taskIds: number[]) => Promise<void>;
  /** Files a task under another goal. */
  moveTask: (fromGoalId: number, taskId: number, toGoalId: number) => Promise<void>;

  addTodo: (goalId: number, taskId: number, title: string) => Promise<void>;
  updateTodo: (
    goalId: number,
    taskId: number,
    todoId: number,
    patch: { title?: string; done?: boolean },
  ) => Promise<void>;
  deleteTodo: (goalId: number, taskId: number, todoId: number) => Promise<void>;
  reorderTodos: (goalId: number, taskId: number, todoIds: number[]) => Promise<void>;

  /** Makes the task a weekly habit, or changes its days and dates. */
  setHabit: (goalId: number, taskId: number, plan: HabitPlan) => Promise<void>;
  removeHabit: (goalId: number, taskId: number) => Promise<void>;
  /** Checks a habit day off (or undoes it). `date` is a local YYYY-MM-DD. */
  setCheckin: (goalId: number, taskId: number, date: string, done: boolean) => Promise<void>;

  /** Saves a finished or stopped Pomodoro; completed ones count toward the task. */
  logFocusSession: (goalId: number | null, input: FocusSessionInput) => Promise<void>;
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

  const patchTask = (goalId: number, taskId: number, update: (task: GoalTask) => GoalTask) =>
    setTasks(goalId, (tasks) => tasks.map((t) => (t.id === taskId ? update(t) : t)));

  const findTask = (goalId: number, taskId: number) =>
    get().trees[goalId]?.tasks.find((t) => t.id === taskId);

  /**
   * Applies a change at once and sends it; if the server says no, puts the
   * task back as it was and shows `failure`.
   */
  const optimistic = async <T,>(
    goalId: number,
    taskId: number,
    update: (task: GoalTask) => GoalTask,
    send: () => Promise<T>,
    settle: (task: GoalTask, result: T) => GoalTask,
    failure: string,
  ) => {
    const before = findTask(goalId, taskId);
    if (!before) return;
    patchTask(goalId, taskId, update);
    try {
      const result = await send();
      patchTask(goalId, taskId, (t) => settle(t, result));
    } catch (e) {
      patchTask(goalId, taskId, () => before);
      set({ saveError: errorMessage(e, failure) });
    }
  };

  /** A new habit's schedule, with the default dates filled in. */
  const newHabit = (goalId: number, dueAt: Date | null | undefined, habit: NonNullable<NewTaskInput["habit"]>) => ({
    ...defaultHabitPeriod(dueAt, get().trees[goalId]?.targetDate, new Date()),
    ...habit,
  });
  const newTaskBody = (goalId: number, input: NewTaskInput) =>
    taskBody(input.habit ? { ...input, habit: newHabit(goalId, input.dueAt, input.habit) } : input);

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
          body: newTaskBody(goalId, input),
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

    addTodo: async (goalId, taskId, title) => {
      const task = findTask(goalId, taskId);
      if (!task) return;
      const id = tempId();
      const position = Math.max(-1, ...task.todos.map((t) => t.position)) + 1;
      await optimistic(
        goalId,
        taskId,
        (t) => ({ ...t, todos: [...t.todos, { id, taskId, title, done: false, position }] }),
        () => apiFetch<ApiTodoResponse>(`/task/${taskId}/todos`, { method: "POST", body: { title } }),
        (t, res) => ({
          ...t,
          ...rowFields(res.task),
          todos: t.todos.map((todo) => (todo.id === id ? todoFromApi(res.todo) : todo)),
        }),
        "Couldn't add that item. Try again.",
      );
    },

    updateTodo: async (goalId, taskId, todoId, patch) => {
      if (todoId < 0) return; // not saved yet
      await optimistic(
        goalId,
        taskId,
        (t) => ({ ...t, todos: t.todos.map((todo) => (todo.id === todoId ? { ...todo, ...patch } : todo)) }),
        () => apiFetch<ApiTodoResponse>(`/task-todo/${todoId}`, { method: "PUT", body: patch }),
        (t, res) => ({
          ...t,
          ...rowFields(res.task),
          todos: t.todos.map((todo) => (todo.id === todoId ? todoFromApi(res.todo) : todo)),
        }),
        "Couldn't save that item, so it was undone.",
      );
    },

    deleteTodo: async (goalId, taskId, todoId) => {
      if (todoId < 0) return;
      await optimistic(
        goalId,
        taskId,
        (t) => ({ ...t, todos: t.todos.filter((todo) => todo.id !== todoId) }),
        () => apiFetch<{ task: ApiTaskRow }>(`/task-todo/${todoId}`, { method: "DELETE" }),
        (t, res) => ({ ...t, ...rowFields(res.task) }),
        "Couldn't delete that item. Try again.",
      );
    },

    reorderTodos: async (goalId, taskId, todoIds) => {
      const task = findTask(goalId, taskId);
      if (!task || todoIds.some((id) => id < 0)) return;
      const moved = todoIds.filter(
        (id, position) => task.todos.find((t) => t.id === id)?.position !== position,
      );
      if (moved.length === 0) return;
      const index = new Map(todoIds.map((id, i) => [id, i]));
      await optimistic(
        goalId,
        taskId,
        (t) => ({
          ...t,
          todos: sortTodos(t.todos.map((todo) => ({ ...todo, position: index.get(todo.id) ?? todo.position }))),
        }),
        () =>
          Promise.all(
            moved.map((id) =>
              apiFetch(`/task-todo/${id}`, { method: "PUT", body: { position: index.get(id) } }),
            ),
          ),
        (t) => t,
        "Couldn't save the new order, so it was undone.",
      );
    },

    setHabit: async (goalId, taskId, { daysOfWeek, startDate, endDate }) => {
      const plan = { daysOfWeek: [...new Set(daysOfWeek)].sort((a, b) => a - b), startDate, endDate };
      await optimistic(
        goalId,
        taskId,
        (t) => ({
          ...t,
          habit: t.habit
            ? { ...t.habit, ...plan }
            : { id: tempId(), taskId, name: t.title, ...plan, checkins: [] },
        }),
        () => apiFetch<ApiHabitRow>(`/task/${taskId}/habit`, { method: "PUT", body: plan }),
        (t, row) => ({
          ...t,
          habit: {
            id: Number(row.id),
            taskId,
            name: row.name,
            daysOfWeek: row.daysOfWeek ?? plan.daysOfWeek,
            startDate: row.startDate ?? null,
            endDate: row.endDate ?? null,
            checkins: t.habit?.checkins ?? [],
          },
        }),
        "Couldn't save the habit, so it was undone.",
      );
    },

    removeHabit: async (goalId, taskId) => {
      const habit = findTask(goalId, taskId)?.habit;
      if (!habit || habit.id < 0) return;
      await optimistic(
        goalId,
        taskId,
        (t) => ({ ...t, habit: null }),
        () => apiFetch(`/task/${taskId}/habit`, { method: "DELETE" }),
        (t) => t,
        "Couldn't stop the habit. Try again.",
      );
    },

    setCheckin: async (goalId, taskId, date, done) => {
      const habit = findTask(goalId, taskId)?.habit;
      if (!habit || habit.id < 0) return;
      await optimistic(
        goalId,
        taskId,
        (t) =>
          t.habit
            ? {
                ...t,
                habit: {
                  ...t.habit,
                  checkins: done
                    ? [...new Set([...t.habit.checkins, date])]
                    : t.habit.checkins.filter((d) => d !== date),
                },
              }
            : t,
        () => apiFetch(`/habit/${habit.id}/checkins/${date}`, { method: done ? "PUT" : "DELETE" }),
        (t) => t,
        "Couldn't save that check-in, so it was undone.",
      );
    },

    logFocusSession: async (goalId, input) => {
      try {
        await apiFetch("/focus-session", {
          method: "POST",
          body: {
            ...input,
            startedAt: input.startedAt.toISOString(),
            endedAt: input.endedAt.toISOString(),
            // The day's focus count goes on the user's own calendar day.
            date: localDateString(input.endedAt),
          },
        });
      } catch (e) {
        set({ saveError: errorMessage(e, "Couldn't save that focus session.") });
        return;
      }
      if (input.completed && goalId != null && input.taskId != null) {
        patchTask(goalId, input.taskId, (t) => ({
          ...t,
          focus: { sessions: t.focus.sessions + 1, minutes: t.focus.minutes + input.actualMinutes },
        }));
      }
    },

    addTasks: async (goalId, inputs) => {
      if (!inputs.length) return;
      try {
        await apiFetch(`/goal/${goalId}/tasks/bulk`, {
          method: "POST",
          body: { tasks: inputs.map((input) => newTaskBody(goalId, input)) },
        });
      } catch (e) {
        set({ saveError: errorMessage(e, "Couldn't add the tasks. Try again.") });
        throw e;
      }
      // New tasks come with checklists, habits and deadlines: reload for those.
      await get().fetchTree(goalId);
    },

    applyPlan: async (goalId, taskId, plan) => {
      try {
        for (const title of plan.todos) {
          await apiFetch(`/task/${taskId}/todos`, { method: "POST", body: { title } });
        }
        if (plan.patch && Object.keys(plan.patch).length) {
          await apiFetch(`/task/${taskId}`, { method: "PUT", body: taskBody(plan.patch) });
        }
        if (plan.habitDays?.length) {
          const task = findTask(goalId, taskId);
          const days = { daysOfWeek: plan.habitDays };
          await apiFetch(`/task/${taskId}/habit`, {
            method: "PUT",
            body: task?.habit ? days : newHabit(goalId, plan.patch?.dueAt ?? task?.dueAt, days),
          });
        }
      } catch (e) {
        set({ saveError: errorMessage(e, "Couldn't save all of the plan. Check the task and try again.") });
        await get().fetchTree(goalId);
        throw e;
      }
      await get().fetchTree(goalId);
    },

    clearSaveError: () => set({ saveError: null }),
    clear: () => set({ trees: {}, loading: {}, loadErrors: {}, saveError: null }),
  };
});
