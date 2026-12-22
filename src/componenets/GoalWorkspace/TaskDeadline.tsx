import { useState } from "react";
import { addDays, format, setHours, setMinutes, startOfDay } from "date-fns";
import { CalendarIcon, Mail, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { REMINDER_LEAD_TIME_OPTIONS } from "@/constants/data";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { selectContentClass, selectItemClass } from "./taskStyles";

// Select can't hold null, so "none" stands in for "no email".
const NO_EMAIL = "none";
const DEFAULT_LEAD_MINUTES = 60;

const QUICK_DATES = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "In a week", days: 7 },
  { label: "In a month", days: 30 },
];
const choiceClass = "h-10 border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white";

const timeText = (d: Date) => format(d, "HH:mm");

/** Every half hour, plus the current time if it's in between. */
function timeOptions(current: string) {
  const options: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) options.push(`${String(h).padStart(2, "0")}:${m === 0 ? "00" : "30"}`);
  }
  if (!options.includes(current)) options.push(current);
  return options.sort();
}

const withTime = (day: Date, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return setMinutes(setHours(startOfDay(day), h), m);
};

/** A task's deadline: date, time and how long before it to send the reminder email. */
export function TaskDeadline({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const [dateOpen, setDateOpen] = useState(false);
  const closed = task.status === "Done" || task.status === "Kill";

  const addDeadline = (day: Date) =>
    updateTask(task.goalId, task.id, {
      dueAt: withTime(day, "09:00"),
      remindBeforeMinutes: DEFAULT_LEAD_MINUTES,
    });

  if (!task.dueAt) {
    return (
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Deadline">
        {QUICK_DATES.map(({ label, days }) => (
          <Button key={label} type="button" variant="outline" className={choiceClass} onClick={() => addDeadline(addDays(new Date(), days))}>
            {label}
          </Button>
        ))}
        <Popover open={dateOpen} onOpenChange={setDateOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" className={cn(choiceClass, "col-span-2")}>
              <CalendarIcon className="mr-1.5 h-4 w-4" />
              Pick a date
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              onSelect={(day) => {
                setDateOpen(false);
                if (day) addDeadline(day);
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  const dueAt = task.dueAt;
  const due = dueLabel(dueAt, new Date(), closed);
  const time = timeText(dueAt);
  const lead = task.remindBeforeMinutes;
  const leadLabel = REMINDER_LEAD_TIME_OPTIONS.find((o) => o.value === lead)?.label;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-sm font-medium", dueToneClass[due.tone])}>{due.text}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => updateTask(task.goalId, task.id, { dueAt: null })}
          className="h-7 px-2 text-xs text-white/50 hover:bg-white/10 hover:text-red-300"
        >
          <X className="mr-1 h-3.5 w-3.5" /> Remove
        </Button>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Popover open={dateOpen} onOpenChange={setDateOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className={cn(fieldClass, "justify-start font-normal hover:bg-white/10 hover:text-white")}
              aria-label="Deadline date"
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {format(dueAt, "EEE, MMM d, yyyy")}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={dueAt}
              defaultMonth={dueAt}
              onSelect={(day) => {
                setDateOpen(false);
                if (day) updateTask(task.goalId, task.id, { dueAt: withTime(day, time) });
              }}
            />
          </PopoverContent>
        </Popover>

        <Select
          value={time}
          onValueChange={(value) => updateTask(task.goalId, task.id, { dueAt: withTime(dueAt, value) })}
        >
          <SelectTrigger className={cn(fieldClass, "w-[96px]")} aria-label="Deadline time">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className={cn(selectContentClass, "max-h-[min(16rem,var(--radix-select-content-available-height))]")}>
            {timeOptions(time).map((t) => (
              <SelectItem key={t} value={t} className={selectItemClass}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Mail className="h-4 w-4 shrink-0 text-white/40" />
        <span className="text-sm text-white/60">Email me</span>
        <Select
          value={lead == null ? NO_EMAIL : String(lead)}
          onValueChange={(value) =>
            updateTask(task.goalId, task.id, {
              remindBeforeMinutes: value === NO_EMAIL ? null : Number(value),
            })
          }
        >
          <SelectTrigger className={cn(fieldClass, "h-8 w-auto min-w-[170px]")} aria-label="Reminder email">
            <SelectValue>{lead == null ? "No email reminder" : (leadLabel ?? `${lead} minutes before`)}</SelectValue>
          </SelectTrigger>
          <SelectContent className={selectContentClass}>
            {REMINDER_LEAD_TIME_OPTIONS.map((o) => (
              <SelectItem
                key={o.value ?? NO_EMAIL}
                value={o.value == null ? NO_EMAIL : String(o.value)}
                className={selectItemClass}
              >
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
