import { differenceInCalendarDays, format } from "date-fns";

export type DueLabel = { text: string; tone: "overdue" | "soon" | "normal" };

/**
 * A short label for a due or target date: "Due today", "Due in 3 days",
 * "2 days overdue", or the date itself when it's more than a week out.
 * `done` items are never overdue.
 */
export function dueLabel(date: Date, now = new Date(), done = false): DueLabel {
  const days = differenceInCalendarDays(date, now);
  if (done) return { text: format(date, "MMM d, yyyy"), tone: "normal" };
  if (days < 0) {
    return { text: days === -1 ? "1 day overdue" : `${-days} days overdue`, tone: "overdue" };
  }
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days === 1) return { text: "Due tomorrow", tone: "soon" };
  if (days <= 7) return { text: `Due in ${days} days`, tone: "soon" };
  const sameYear = date.getFullYear() === now.getFullYear();
  return { text: `Due ${format(date, sameYear ? "MMM d" : "MMM d, yyyy")}`, tone: "normal" };
}

export const dueToneClass: Record<DueLabel["tone"], string> = {
  overdue: "text-red-300",
  soon: "text-amber-300",
  normal: "text-white/50",
};
