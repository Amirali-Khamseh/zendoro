import { useState } from "react";
import { format, min, parseISO, startOfWeek } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { localDateString } from "@/lib/goalProgress";
import { defaultHabitPeriod, habitTotals, withStartDate, type HabitPeriod } from "@/lib/habitPeriod";
import { spreadDays } from "@/lib/taskSteps";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask, type TaskHabit as Habit } from "@/zustand/goalTreeStore";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { WEEKDAY_SHORT } from "./taskStyles";

function DateField({
  label,
  value,
  earliest,
  onChange,
}: {
  label: string;
  value: string | null;
  earliest?: Date;
  onChange: (date: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs text-white/50">{label}</p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={`${label}: ${selected ? format(selected, "MMM d, yyyy") : "not set"}`}
            className={cn(
              fieldClass,
              "h-10 w-full justify-start gap-2 px-2.5 font-normal hover:bg-white/10 hover:text-white",
            )}
          >
            <CalendarIcon className="h-4 w-4 text-white/50" />
            <span className="truncate">{selected ? format(selected, "MMM d, yyyy") : "Pick a date"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected ?? earliest}
            disabled={earliest && { before: earliest }}
            onSelect={(day) => {
              setOpen(false);
              if (day) onChange(localDateString(day));
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

const joinDays = (days: number[]) => {
  if (days.length === 7) return "every day";
  const names = days.map((d) => WEEKDAY_SHORT[d]);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** What the plan adds up to, and how much of it is done. */
function HabitSummary({ habit }: { habit: Habit }) {
  const totals = habitTotals(habit);
  const days = joinDays(habit.daysOfWeek);
  if (!totals) {
    return <p className="text-sm text-amber-200/90">Pick a start and an end date to see how many days this adds up to.</p>;
  }
  if (totals.total === 0) {
    return (
      <p role="status" className="text-sm text-amber-200/90">
        None of these days fall between the two dates. Pick other days or a longer period.
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-fuchsia-400/20 bg-fuchsia-500/[0.07] px-3 py-2.5">
      <p role="status" className="text-sm text-white">
        {totals.total} {totals.total === 1 ? "day" : "days"} in total, {days === "every day" ? days : `on ${days}`}
      </p>
      <p className="mt-0.5 text-xs text-white/50">
        {totals.checked} done so far. Check days off in the goal's This week tab.
      </p>
    </div>
  );
}

/** Plans a task as a habit: from when to when, how many times a week and on which days. */
export function TaskHabit({ task }: { task: GoalTask }) {
  const setHabit = useGoalTreeStore((s) => s.setHabit);
  const removeHabit = useGoalTreeStore((s) => s.removeHabit);
  const targetDate = useGoalTreeStore((s) => s.trees[task.goalId]?.targetDate);
  const habit = task.habit;
  // The dates picked before there's a habit to keep them on.
  const [draft, setDraft] = useState<HabitPeriod>(() => defaultHabitPeriod(task.dueAt, targetDate, new Date()));
  const period: HabitPeriod = habit ? { startDate: habit.startDate, endDate: habit.endDate } : draft;
  const times = habit?.daysOfWeek.length ?? 0;

  const setPeriod = (next: HabitPeriod) => {
    setDraft(next);
    if (habit) setHabit(task.goalId, task.id, { daysOfWeek: habit.daysOfWeek, ...next });
  };
  const setDays = (daysOfWeek: number[]) => setHabit(task.goalId, task.id, { daysOfWeek, ...period });

  // This week can still be checked off, so a habit may start back on its Monday.
  const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
  const earliestStart = period.startDate ? min([monday, parseISO(period.startDate)]) : monday;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2">
        <DateField
          label="Starts"
          value={period.startDate}
          earliest={earliestStart}
          onChange={(date) => setPeriod(withStartDate(period, date))}
        />
        <DateField
          label="Ends"
          value={period.endDate}
          earliest={period.startDate ? parseISO(period.startDate) : undefined}
          onChange={(date) => setPeriod({ ...period, endDate: date })}
        />
      </div>

      <div>
        <p className="mb-1.5 text-xs text-white/50">Times a week</p>
        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Times a week">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === times}
              onClick={() => n !== times && setDays(spreadDays(n))}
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

      {habit && (
        <>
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
                Remove habit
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
                    onClick={() =>
                      setDays(on ? habit.daysOfWeek.filter((d) => d !== day) : [...habit.daysOfWeek, day])
                    }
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
          <HabitSummary habit={habit} />
        </>
      )}
    </div>
  );
}
