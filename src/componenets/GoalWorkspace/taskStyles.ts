import { CheckCircle2, Circle, CircleSlash, Zap } from "lucide-react";
import { REMINDER_LEAD_TIME_OPTIONS } from "@/constants/data";
import type { TaskPriority, TaskStatus } from "@/zustand/goalTreeStore";

export const STATUS_META: Record<
  TaskStatus,
  {
    label: string;
    icon: typeof Circle;
    text: string; // label color
    pill: string; // badge background and border
    column: { header: string; border: string; ring: string };
  }
> = {
  TODO: {
    label: "To do",
    icon: Circle,
    text: "text-slate-300",
    pill: "border-slate-400/25 bg-slate-400/10",
    column: { header: "bg-slate-500/10", border: "border-slate-500/20", ring: "ring-slate-400/40" },
  },
  "In Progress": {
    label: "In progress",
    icon: Zap,
    text: "text-amber-300",
    pill: "border-amber-400/25 bg-amber-400/10",
    column: { header: "bg-amber-500/10", border: "border-amber-500/20", ring: "ring-amber-400/40" },
  },
  Done: {
    label: "Done",
    icon: CheckCircle2,
    text: "text-emerald-300",
    pill: "border-emerald-400/25 bg-emerald-400/10",
    column: { header: "bg-emerald-500/10", border: "border-emerald-500/20", ring: "ring-emerald-400/40" },
  },
  Kill: {
    label: "Dropped",
    icon: CircleSlash,
    text: "text-red-300",
    pill: "border-red-400/25 bg-red-400/10",
    column: { header: "bg-red-500/10", border: "border-red-500/20", ring: "ring-red-400/40" },
  },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; dot: string }> = {
  high: { label: "High", dot: "bg-red-400" },
  medium: { label: "Medium", dot: "bg-amber-300" },
  low: { label: "Low", dot: "bg-slate-400" },
};

/** Weekday initials, Monday first, matching habit `daysOfWeek` indexes. */
export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Dark styling for Select menus inside the workspace (the default popover is light). */
export const selectContentClass = "border-white/10 bg-[#0b1324] text-white";
export const selectItemClass = "text-white/85 focus:bg-white/10 focus:text-white";

/** "1 hour before", "at the deadline": when the reminder email goes out. */
export const leadTimeText = (minutes: number) =>
  REMINDER_LEAD_TIME_OPTIONS.find((o) => o.value === minutes)?.label.replace(/^At time of reminder$/, "at the deadline") ??
  `${minutes} minutes before`;
