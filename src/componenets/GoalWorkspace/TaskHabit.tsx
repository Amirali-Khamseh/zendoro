import { Button } from "@/components/ui/button";
import { habitWeekCount } from "@/lib/goalProgress";
import { spreadDays } from "@/lib/taskSteps";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";
import { HabitWeek } from "./HabitWeek";
import { WEEKDAY_SHORT } from "./taskStyles";

/** How many times a week to do the task. Picking a number makes it a habit on that many days. */
function TimesAWeek({ task }: { task: GoalTask }) {
  const setHabit = useGoalTreeStore((s) => s.setHabit);
  const times = task.habit?.daysOfWeek.length ?? 0;
  return (
    <div>
      <p className="mb-1.5 text-xs text-white/50">Times a week</p>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Times a week">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === times}
            onClick={() => n !== times && setHabit(task.goalId, task.id, spreadDays(n))}
            className={cn(
              "h-10 rounded-lg border text-sm font-semibold transition-colors",
              n === times
                ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100"
                : "border-white/15 bg-white/[0.03] text-white/60 hover:border-white/30 hover:text-white",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Makes a task a weekly habit, picks its days and checks off this week. */
export function TaskHabit({ task }: { task: GoalTask }) {
  const setHabit = useGoalTreeStore((s) => s.setHabit);
  const removeHabit = useGoalTreeStore((s) => s.removeHabit);
  const habit = task.habit;

  if (!habit) return <TimesAWeek task={task} />;

  const count = habitWeekCount(habit, new Date());
  const toggleDay = (day: number) => {
    const days = habit.daysOfWeek.includes(day)
      ? habit.daysOfWeek.filter((d) => d !== day)
      : [...habit.daysOfWeek, day];
    if (days.length > 0) setHabit(task.goalId, task.id, days);
  };

  return (
    <div className="space-y-5">
      <TimesAWeek task={task} />

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-xs text-white/50">On these days</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => removeHabit(task.goalId, task.id)}
            className="h-7 px-2 text-xs text-white/50 hover:bg-white/10 hover:text-red-300"
          >
            Stop repeating
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Habit days">
          {WEEKDAY_SHORT.map((label, day) => {
            const on = habit.daysOfWeek.includes(day);
            const last = on && habit.daysOfWeek.length === 1;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                disabled={last}
                title={last ? "A habit needs at least one day" : undefined}
                onClick={() => toggleDay(day)}
                className={cn(
                  "h-7 rounded-full border px-2.5 text-xs font-medium transition-colors",
                  on
                    ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100"
                    : "border-white/15 text-white/45 hover:border-white/30 hover:text-white/70",
                  last && "cursor-not-allowed",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-white/50">This week</span>
          <span className="text-fuchsia-200/80">
            {count.checked} of {count.scheduled} done
          </span>
        </div>
        <HabitWeek task={task} />
      </div>
    </div>
  );
}
