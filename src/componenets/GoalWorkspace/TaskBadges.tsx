import { CalendarClock, ListChecks, Repeat, Timer } from "lucide-react";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { weekDates } from "@/lib/goalProgress";
import { isTaskPlanned } from "@/lib/journey";
import { cn } from "@/lib/utils";
import type { GoalTask } from "@/zustand/goalTreeStore";
import { PRIORITY_META } from "./taskStyles";

/** One line of small facts about a task: priority, deadline, checklist, habit, focus. */
export function TaskBadges({ task, className }: { task: GoalTask; className?: string }) {
  const closed = task.status === "Done" || task.status === "Kill";
  const due = task.dueAt ? dueLabel(task.dueAt, new Date(), closed) : null;
  const checklistDone = task.todos.filter((t) => t.done).length;
  const habit = task.habit;
  const habitThisWeek = habit
    ? (() => {
        const week = weekDates(new Date());
        const scheduled = habit.daysOfWeek.length;
        const checked = habit.daysOfWeek.filter((d) => habit.checkins.includes(week[d])).length;
        return { scheduled, checked };
      })()
    : null;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/50", className)}>
      {task.priority !== "medium" && (
        <span className="flex items-center gap-1">
          <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[task.priority].dot)} />
          {PRIORITY_META[task.priority].label}
        </span>
      )}
      {due && (
        <span className={cn("flex items-center gap-1", dueToneClass[due.tone])}>
          <CalendarClock className="h-3 w-3" />
          {due.text}
        </span>
      )}
      {task.todos.length > 0 && (
        <span className="flex items-center gap-1">
          <ListChecks className="h-3 w-3" />
          {checklistDone}/{task.todos.length}
        </span>
      )}
      {habitThisWeek && (
        <span className="flex items-center gap-1 text-fuchsia-300/80" title="This week's check-ins">
          <Repeat className="h-3 w-3" />
          {habitThisWeek.checked}/{habitThisWeek.scheduled} this week
        </span>
      )}
      {task.focus.sessions > 0 && (
        <span className="flex items-center gap-1 text-sky-300/80">
          <Timer className="h-3 w-3" />
          {task.focus.sessions} {task.focus.sessions === 1 ? "session" : "sessions"}
        </span>
      )}
      {!closed && !isTaskPlanned(task) && <span className="text-white/35">No plan yet</span>}
    </div>
  );
}
