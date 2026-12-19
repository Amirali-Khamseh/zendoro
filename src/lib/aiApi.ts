import { ApiError, apiFetch } from "@/lib/api";
import type { TaskPriority, TaskStatus } from "@/zustand/goalTreeStore";

// The AI assistant's endpoints. Every answer is a draft: the app shows it,
// and only what the user accepts is saved, through the normal goal and task
// endpoints. Dates are YYYY-MM-DD on the user's clock; weekdays run
// 0 = Monday … 6 = Sunday.

export type GoalRefinement = {
  title: string;
  why: string;
  /** What done looks like. */
  description: string;
  targetDate: string | null;
  questions: string[];
  tip: string;
};

export type TaskDraft = {
  title: string;
  description: string;
  priority: TaskPriority;
  estimatedPomodoros: number | null;
  dueDate: string | null;
  /** Empty for a one-off task. */
  habitDays: number[];
};

/** What would change about a task: null / empty for "keep as is". */
export type TaskPlan = {
  todos: string[];
  estimatedPomodoros: number | null;
  dueDate: string | null;
  habitDays: number[];
  tip: string;
};

export type SuggestedStatus = Exclude<TaskStatus, "Done">;

export type TaskChange = {
  taskId: number;
  taskTitle: string;
  priority?: TaskPriority;
  status?: SuggestedStatus;
  dueDate?: string;
  reason: string;
  current: { priority: TaskPriority; status: TaskStatus; dueAt: string | null };
};

export type FocusPick = { taskId: number; taskTitle: string; reason: string };

export type Organization = { summary: string; focusToday: FocusPick[]; changes: TaskChange[] };

export type ProposalStatus = "open" | "applied" | "dismissed";

export type Proposal =
  | { kind: "tasks"; status: ProposalStatus; tasks: TaskDraft[] }
  | { kind: "plan"; status: ProposalStatus; taskId: number; taskTitle: string; plan: TaskPlan }
  | { kind: "changes"; status: ProposalStatus; changes: TaskChange[] };

export type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: { text: string; proposals?: Proposal[] };
  createdAt: string;
};

const post = <T,>(path: string, body: unknown) => apiFetch<T>(path, { method: "POST", body });

export const aiApi = {
  refineGoal: (
    draft: { title: string; why?: string | null; description?: string | null; targetDate?: string | null },
    instructions?: string,
  ) => post<GoalRefinement>("/ai/goal/refine", { ...draft, instructions: instructions || undefined }),

  breakdown: (goalId: number, instructions?: string) =>
    post<{ tasks: TaskDraft[]; tip: string }>(`/ai/goal/${goalId}/breakdown`, {
      instructions: instructions || undefined,
    }),

  planTask: (taskId: number, instructions?: string) =>
    post<{ taskId: number; taskTitle: string; plan: TaskPlan }>(`/ai/task/${taskId}/plan`, {
      instructions: instructions || undefined,
    }),

  organize: (goalId: number, instructions?: string) =>
    post<Organization>(`/ai/goal/${goalId}/organize`, { instructions: instructions || undefined }),

  chatHistory: (goalId: number) => apiFetch<{ messages: ChatMessage[] }>(`/ai/goal/${goalId}/chat`),

  sendChat: (goalId: number, message: string) =>
    post<{ userMessage: ChatMessage; reply: ChatMessage }>(`/ai/goal/${goalId}/chat`, { message }),

  clearChat: (goalId: number) => apiFetch(`/ai/goal/${goalId}/chat`, { method: "DELETE" }),

  setProposalStatus: (goalId: number, messageId: number, index: number, status: ProposalStatus) =>
    apiFetch<ChatMessage>(`/ai/goal/${goalId}/chat/messages/${messageId}/proposals/${index}`, {
      method: "PUT",
      body: { status },
    }),
};

/**
 * A message for a failed assistant call. The server's AI errors (not set up,
 * busy, too slow) are written for people, so they're shown as they are.
 */
export function aiErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return "You've asked the assistant a lot this hour. Try again later.";
    if (e.status === 401) return "Your session has ended. Log in again.";
    if (e.status !== 500) return e.message;
  }
  return "The assistant couldn't answer. Try again.";
}

/** A YYYY-MM-DD date at a time on the user's clock, as a Date. */
export function dateAt(date: string, time = "17:00"): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
}
