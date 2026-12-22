import { addDays, format, parseISO, startOfDay } from "date-fns";
import type { TaskHabit } from "@/zustand/goalTreeStore";

// A habit runs from its start date to its end date, both included, on the
// weekdays picked for it. Dates are local YYYY-MM-DD, which also sort as text.

export type HabitPeriod = { startDate: string | null; endDate: string | null };
type Schedule = Pick<TaskHabit, "daysOfWeek"> & HabitPeriod;

const FALLBACK_DAYS = 28;

const dateText = (d: Date) => format(d, "yyyy-MM-dd");
const later = (date: string, days: number) => dateText(addDays(parseISO(date), days));

/** From today until the task's deadline, else the goal's target date, else four weeks. */
export function defaultHabitPeriod(
  dueAt: Date | null | undefined,
  targetDate: Date | null | undefined,
  today: Date,
): { startDate: string; endDate: string } {
  const startDate = dateText(today);
  const end = [dueAt, targetDate].map((d) => d && dateText(d)).find((d) => d && d > startDate);
  return { startDate, endDate: end || later(startDate, FALLBACK_DAYS - 1) };
}

/** Moves the start. An end that would come before it moves along, keeping the period's length. */
export function withStartDate(period: HabitPeriod, startDate: string): HabitPeriod {
  const { startDate: oldStart, endDate } = period;
  if (!endDate || endDate >= startDate) return { startDate, endDate };
  const length = oldStart
    ? Math.round((parseISO(endDate).getTime() - parseISO(oldStart).getTime()) / 86_400_000)
    : 0;
  return { startDate, endDate: later(startDate, Math.max(0, length)) };
}

export const inPeriod = ({ startDate, endDate }: HabitPeriod, date: string) =>
  (!startDate || date >= startDate) && (!endDate || date <= endDate);

/** Every day the habit is planned on, or null when it has no start or no end. */
export function habitDates(habit: Schedule): string[] | null {
  if (!habit.startDate || !habit.endDate) return null;
  const dates: string[] = [];
  const end = parseISO(habit.endDate);
  for (let d = startOfDay(parseISO(habit.startDate)); d <= end; d = addDays(d, 1)) {
    if (habit.daysOfWeek.includes((d.getDay() + 6) % 7)) dates.push(dateText(d));
  }
  return dates;
}

/** How many of the habit's planned days are checked off, or null when it has no start or no end. */
export function habitTotals(habit: TaskHabit): { checked: number; total: number } | null {
  const dates = habitDates(habit);
  if (!dates) return null;
  const checked = new Set(habit.checkins);
  return { checked: dates.filter((d) => checked.has(d)).length, total: dates.length };
}
