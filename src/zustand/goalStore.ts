import { create } from "zustand";
import { apiFetch } from "@/lib/api";
import { ensureTimezoneSynced } from "@/lib/timezoneSync";

export type GoalStatus = "active" | "completed" | "archived";

/** A goal's own fields, as the list and the goal tree both return them. */
export type GoalFields = {
  id: number;
  title: string;
  description: string | null;
  why: string | null;
  color: string | null;
  targetDate: Date | null;
  status: GoalStatus;
  position: number;
  /** The per-user goal that holds tasks not filed under any other goal. */
  isGeneral: boolean;
};

/** A goal in the goal list, with counts of its tasks. */
export type Goal = GoalFields & {
  taskCount: number; // tasks that aren't killed
  doneCount: number;
};

export type ApiGoalFields = {
  id: number;
  title: string;
  description?: string | null;
  why?: string | null;
  color?: string | null;
  targetDate: string | null;
  status: GoalStatus;
  position?: number;
  isGeneral?: boolean;
};

type ApiGoal = ApiGoalFields & { taskCount?: number; doneCount?: number };

export type GoalInput = {
  title?: string;
  description?: string | null;
  why?: string | null;
  color?: string | null;
  targetDate?: Date | null;
  status?: GoalStatus;
};

export const serializeDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// Parse a YYYY-MM-DD (or ISO) date as a *local* date. `new Date("2026-07-31")`
// is parsed as UTC midnight, which renders as the previous day for users
// behind UTC, so build the date from its parts instead.
export const parseDate = (value: string): Date => {
  if (value.includes("T")) return new Date(value);
  const [y, m, d] = value.split("-").map(Number);
  if ([y, m, d].every(Number.isFinite)) return new Date(y, m - 1, d);
  return new Date(value);
};

export const goalFieldsFromApi = (g: ApiGoalFields): GoalFields => ({
  id: Number(g.id),
  title: g.title,
  description: g.description ?? null,
  why: g.why ?? null,
  color: g.color ?? null,
  targetDate: g.targetDate ? parseDate(g.targetDate) : null,
  status: g.status,
  position: g.position ?? 0,
  isGeneral: Boolean(g.isGeneral),
});

const fromApi = (g: ApiGoal): Goal => ({
  ...goalFieldsFromApi(g),
  taskCount: g.taskCount ?? 0,
  doneCount: g.doneCount ?? 0,
});

// Only the fields that were given are sent, so an update never clears a
// field it didn't mean to touch.
const toBody = (input: GoalInput) => {
  const body: Record<string, unknown> = { ...input };
  if (input.targetDate !== undefined) {
    body.targetDate = input.targetDate ? serializeDate(input.targetDate) : null;
  }
  return body;
};

type GoalStore = {
  goals: Goal[];
  isLoading: boolean;
  hasInitialized: boolean;
  error: string | null;
  fetchGoals: () => Promise<void>;
  addGoal: (goal: GoalInput & { title: string }) => Promise<Goal>;
  updateGoal: (id: number, updates: GoalInput) => Promise<Goal>;
  /** Deletes a goal. Its tasks move to General unless `withTasks` is set. */
  deleteGoal: (id: number, options?: { withTasks?: boolean }) => Promise<void>;
  /** Keeps a goal's counts in step after its tasks changed elsewhere. */
  setCounts: (id: number, counts: { taskCount: number; doneCount: number }) => void;
  clearGoals: () => void;
  getGoalById: (id: number) => Goal | undefined;
};

export const useGoalStore = create<GoalStore>()((set, get) => ({
  goals: [],
  isLoading: false,
  hasInitialized: false,
  error: null,

  fetchGoals: async () => {
    set({ isLoading: true });
    try {
      await ensureTimezoneSynced();
      const data = await apiFetch<ApiGoal[]>("/goal");
      set({
        goals: data.map(fromApi),
        isLoading: false,
        hasInitialized: true,
        error: null,
      });
    } catch (e) {
      console.error("Error fetching goals:", e);
      set({ isLoading: false, hasInitialized: true, error: "Couldn't load your goals." });
    }
  },

  addGoal: async (goal) => {
    const created = fromApi(
      await apiFetch<ApiGoal>("/goal", { method: "POST", body: toBody(goal) }),
    );
    set((state) => ({ goals: [...state.goals, created] }));
    return created;
  },

  updateGoal: async (id, updates) => {
    const updated = fromApi(
      await apiFetch<ApiGoal>(`/goal/${id}`, { method: "PUT", body: toBody(updates) }),
    );
    set((state) => ({
      goals: state.goals.map((g) => (g.id === id ? updated : g)),
    }));
    return updated;
  },

  deleteGoal: async (id, options = {}) => {
    const query = options.withTasks ? "?withTasks=true" : "";
    await apiFetch(`/goal/${id}${query}`, { method: "DELETE" });
    // Kept tasks moved to General, whose counts are now stale.
    if (!options.withTasks) await get().fetchGoals();
    else set((state) => ({ goals: state.goals.filter((g) => g.id !== id) }));
  },

  setCounts: (id, counts) =>
    set((state) => ({
      goals: state.goals.map((g) => (g.id === id ? { ...g, ...counts } : g)),
    })),

  clearGoals: () => set({ goals: [], hasInitialized: false, error: null }),
  getGoalById: (id) => get().goals.find((g) => g.id === id),
}));
