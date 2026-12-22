import { Check } from "lucide-react";
import { localDateString, weekDates } from "@/lib/goalProgress";
import { inPeriod } from "@/lib/habitPeriod";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";
import { WEEKDAY_SHORT } from "./taskStyles";

/**
 * This week's days for a habit task, Monday first. Scheduled days up to today
 * can be checked off; later ones show what's coming; other days are dimmed.
 */
export function HabitWeek({
  task,
  showLabels = true,
  size = "md",
}: {
  task: GoalTask;
  showLabels?: boolean;
  /** "sm" fits the grid in a tree card. */
  size?: "md" | "sm";
}) {
  const setCheckin = useGoalTreeStore((s) => s.setCheckin);
  const habit = task.habit;
  if (!habit) return null;

  const now = new Date();
  const today = localDateString(now);
  const week = weekDates(now);
  const checked = new Set(habit.checkins);
  const saved = habit.id > 0;

  return (
    <div className={cn("grid grid-cols-7", size === "sm" ? "gap-1" : "gap-1.5")}>
      {week.map((date, day) => {
        const scheduled = habit.daysOfWeek.includes(day) && inPeriod(habit, date);
        const done = checked.has(date);
        const future = date > today;
        const isToday = date === today;
        const label = `${WEEKDAY_SHORT[day]} ${Number(date.slice(8))}`;
        const canToggle = scheduled && !future && saved;

        return (
          <div key={date} className="flex flex-col items-center gap-1">
            {showLabels && (
              <span className={cn("text-[11px] uppercase tracking-wide", isToday ? "font-semibold text-sky-300" : "text-white/40")}>
                {WEEKDAY_SHORT[day].slice(0, 2)}
              </span>
            )}
            <button
              type="button"
              disabled={!canToggle}
              onClick={() => setCheckin(task.goalId, task.id, date, !done)}
              aria-pressed={scheduled ? done : undefined}
              aria-label={
                !scheduled
                  ? `${label}: not a habit day`
                  : future
                    ? `${label}: coming up`
                    : `${label}: ${done ? "done, click to undo" : "not done, click to check off"}`
              }
              title={label}
              className={cn(
                "flex items-center justify-center border transition-colors",
                size === "sm" ? "h-6 w-6 rounded-md text-[11px]" : "h-8 w-8 rounded-lg text-xs",
                !scheduled && "border-transparent bg-white/[0.02] text-white/15",
                scheduled && done && "border-fuchsia-400/60 bg-fuchsia-500/80 text-white",
                scheduled && !done && !future && "border-white/20 bg-white/5 text-white/50 hover:border-fuchsia-300/60 hover:bg-fuchsia-500/10",
                scheduled && !done && future && "border-dashed border-white/15 text-white/30",
                isToday && "ring-1 ring-sky-400/60 ring-offset-1 ring-offset-[#0b1324]",
              )}
            >
              {done ? <Check className={size === "sm" ? "h-3 w-3" : "h-4 w-4"} /> : Number(date.slice(8))}
            </button>
          </div>
        );
      })}
    </div>
  );
}

