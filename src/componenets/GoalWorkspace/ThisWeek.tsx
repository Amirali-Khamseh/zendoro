import { endOfDay, format, parseISO, startOfDay } from "date-fns";
import { CalendarClock, Repeat } from "lucide-react";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { habitWeekCount, localDateString, weekDates } from "@/lib/goalProgress";
import { cn } from "@/lib/utils";
import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import { HabitWeek } from "./HabitWeek";
import { OrganizeAssist } from "@/componenets/Assistant/StepAssists";
import { STATUS_META, WEEKDAY_SHORT } from "./taskStyles";

const isOpen = (t: GoalTask) => t.status === "TODO" || t.status === "In Progress";

function Heading({ icon: Icon, title, aside }: { icon: typeof Repeat; title: string; aside?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
        <Icon className="h-4 w-4 text-white/40" />
        {title}
      </h3>
      {aside && <span className="text-xs text-white/40">{aside}</span>}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/45">
      {children}
    </p>
  );
}

function DeadlineRow({
  task,
  now,
  weekStart,
  onOpen,
}: {
  task: GoalTask;
  now: Date;
  weekStart: Date;
  onOpen: (task: GoalTask) => void;
}) {
  const closed = !isOpen(task);
  const due = dueLabel(task.dueAt!, now, closed);
  const status = STATUS_META[task.status];
  const StatusIcon = status.icon;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="flex w-full items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.07]"
      >
        <span className="w-20 shrink-0 text-xs text-white/50">{format(task.dueAt!, task.dueAt! >= weekStart ? "EEE HH:mm" : "MMM d")}</span>
        <StatusIcon className={cn("h-4 w-4 shrink-0", status.text)} />
        <span className={cn("min-w-0 flex-1 truncate text-sm", closed ? "text-white/40 line-through" : "text-white")}>
          {task.title}
        </span>
        <span className={cn("hidden shrink-0 text-xs sm:inline", dueToneClass[due.tone])}>{due.text}</span>
      </button>
    </li>
  );
}

/** One goal's week: its habit days to check off, and what's due. */
export function ThisWeek({ tree, onOpen }: { tree: GoalTree; onOpen: (task: GoalTask) => void }) {
  const now = new Date();
  const week = weekDates(now);
  const weekStart = startOfDay(parseISO(week[0]));
  const weekEnd = endOfDay(parseISO(week[6]));
  const today = localDateString(now);

  const habits = tree.tasks.filter(
    (t) => t.habit && t.status !== "Kill" && habitWeekCount(t.habit, now).scheduled > 0,
  );
  const overdue = tree.tasks
    .filter((t) => t.dueAt && isOpen(t) && t.dueAt < now)
    .sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime());
  const dueThisWeek = tree.tasks
    .filter(
      (t) =>
        t.dueAt &&
        t.status !== "Kill" &&
        t.dueAt >= weekStart &&
        t.dueAt <= weekEnd &&
        !overdue.includes(t),
    )
    .sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime());

  return (
    <div className="space-y-6">
      <p className="text-sm text-white/55">
        Week of {format(weekStart, "MMM d")} to {format(weekEnd, "MMM d")}
      </p>

      <OrganizeAssist goalId={tree.id} tasks={tree.tasks} onOpen={onOpen} />

      <section>
        <Heading icon={Repeat} title="Habits" aside={habits.length ? "Click a day to check it off" : undefined} />
        {habits.length === 0 ? (
          <Empty>No habit days this week. Open a task to plan one as a habit.</Empty>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="mb-2 hidden items-center gap-3 sm:flex">
              <span className="min-w-0 flex-1" />
              <div className="grid grid-cols-7 gap-1.5">
                {WEEKDAY_SHORT.map((label, i) => (
                  <span
                    key={label}
                    className={cn(
                      "w-8 text-center text-[11px] uppercase tracking-wide",
                      week[i] === today ? "font-semibold text-sky-300" : "text-white/40",
                    )}
                  >
                    {label.slice(0, 2)}
                  </span>
                ))}
              </div>
              <span className="w-10" />
            </div>
            <ul className="space-y-3 sm:space-y-2">
              {habits.map((task) => {
                const count = habitWeekCount(task.habit!, now);
                return (
                  <li key={task.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onOpen(task)}
                      className="min-w-0 flex-1 truncate text-left text-sm text-white hover:text-sky-200"
                    >
                      {task.title}
                    </button>
                    <div className="flex items-center gap-3">
                      <div className="sm:hidden">
                        <HabitWeek task={task} />
                      </div>
                      <div className="hidden sm:block">
                        <HabitWeek task={task} showLabels={false} />
                      </div>
                      <span className="w-10 shrink-0 text-right text-xs text-fuchsia-200/80">
                        {count.checked}/{count.scheduled}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <section>
        <Heading icon={CalendarClock} title="Deadlines" />
        {overdue.length === 0 && dueThisWeek.length === 0 ? (
          <Empty>Nothing is due this week. Give a task a deadline from its panel.</Empty>
        ) : (
          <div className="space-y-4">
            {overdue.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-red-300">Overdue</p>
                <ul className="space-y-2">
                  {overdue.map((task) => (
                    <DeadlineRow key={task.id} task={task} now={now} weekStart={weekStart} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            )}
            {dueThisWeek.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-white/50">Due this week</p>
                <ul className="space-y-2">
                  {dueThisWeek.map((task) => (
                    <DeadlineRow key={task.id} task={task} now={now} weekStart={weekStart} onOpen={onOpen} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
