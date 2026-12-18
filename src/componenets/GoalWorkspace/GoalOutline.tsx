import { useState } from "react";
import { format } from "date-fns";
import { Bell, CheckSquare, ChevronRight, Repeat, Square, Timer } from "lucide-react";
import { REMINDER_LEAD_TIME_OPTIONS } from "@/constants/data";
import { computeGoalProgress, taskProgress, weekDates } from "@/lib/goalProgress";
import { cn } from "@/lib/utils";
import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import { goalColor } from "@/componenets/Goals/goalColors";
import { STATUS_META, WEEKDAY_SHORT } from "./taskStyles";

const leadTimeText = (minutes: number) =>
  REMINDER_LEAD_TIME_OPTIONS.find((o) => o.value === minutes)?.label.replace(/^At time of reminder$/, "at the deadline") ??
  `${minutes} minutes before`;

function Leaf({ icon: Icon, children, className }: { icon: typeof Bell; children: React.ReactNode; className?: string }) {
  return (
    <li className={cn("relative flex items-center gap-2 py-1 pl-5 text-xs text-white/60", className)}>
      <span className="absolute left-0 top-1/2 h-px w-3.5 bg-white/15" aria-hidden />
      <Icon className="h-3.5 w-3.5 shrink-0 text-white/40" />
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

function TaskBranch({
  task,
  expanded,
  onToggle,
  onOpen,
}: {
  task: GoalTask;
  expanded: boolean;
  onToggle: () => void;
  onOpen: (task: GoalTask) => void;
}) {
  const status = STATUS_META[task.status];
  const StatusIcon = status.icon;
  const score = taskProgress(task);
  const week = weekDates(new Date());
  const deadline = task.reminders.find((r) => r.kind === "deadline");
  const hasChildren =
    task.todos.length > 0 || task.dueAt !== null || task.habit !== null || task.focus.sessions > 0;

  return (
    <li className="relative pl-6">
      <span className="absolute left-0 top-[18px] h-px w-5 bg-white/15" aria-hidden />
      <div className="flex w-full items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] pr-2.5 transition-colors hover:bg-white/[0.07]">
        <button
          type="button"
          onClick={onToggle}
          disabled={!hasChildren}
          aria-expanded={hasChildren ? expanded : undefined}
          aria-label={expanded ? `Collapse ${task.title}` : `Expand ${task.title}`}
          className="flex h-9 w-7 shrink-0 items-center justify-center rounded-l-lg text-white/40 enabled:hover:text-white"
        >
          <ChevronRight
            className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-90", !hasChildren && "invisible")}
          />
        </button>
        <button
          type="button"
          onClick={() => onOpen(task)}
          className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
          aria-label={`Open ${task.title}`}
        >
          <StatusIcon className={cn("h-4 w-4 shrink-0", status.text)} />
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              task.status === "Kill" || task.status === "Done" ? "text-white/45 line-through" : "text-white",
            )}
          >
            {task.title}
          </span>
          {score !== null && (
            <span className="shrink-0 text-xs font-medium text-white/50">{Math.round(score * 100)}%</span>
          )}
        </button>
      </div>

      {expanded && hasChildren && (
        <ul className="relative ml-4 mt-1 border-l border-white/10 pb-1">
          {task.todos.map((todo) => (
            <Leaf
              key={todo.id}
              icon={todo.done ? CheckSquare : Square}
              className={todo.done ? "text-white/40 line-through" : undefined}
            >
              {todo.title}
            </Leaf>
          ))}
          {task.dueAt && (
            <Leaf icon={Bell}>
              Due {format(task.dueAt, "EEE, MMM d 'at' HH:mm")}
              {deadline?.remindBeforeMinutes != null &&
                ` · email ${leadTimeText(deadline.remindBeforeMinutes)}`}
            </Leaf>
          )}
          {task.habit && (
            <Leaf icon={Repeat}>
              Every {task.habit.daysOfWeek.map((d) => WEEKDAY_SHORT[d]).join(", ")} ·{" "}
              {task.habit.daysOfWeek.filter((d) => task.habit!.checkins.includes(week[d])).length}/
              {task.habit.daysOfWeek.length} this week
            </Leaf>
          )}
          {task.focus.sessions > 0 && (
            <Leaf icon={Timer}>
              {task.focus.sessions} focus {task.focus.sessions === 1 ? "session" : "sessions"} ·{" "}
              {task.focus.minutes} min
            </Leaf>
          )}
        </ul>
      )}
    </li>
  );
}

/**
 * The goal as an outline: the goal on top, its tasks below, and each task's
 * checklist, deadline, habit and focus time underneath.
 */
export function GoalOutline({ tree, onOpen }: { tree: GoalTree; onOpen: (task: GoalTask) => void }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const progress = computeGoalProgress(tree);
  const allOpen = tree.tasks.length > 0 && expanded.size === tree.tasks.length;

  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: goalColor(tree) }} />
          <span className="truncate text-sm font-semibold text-white">{tree.title}</span>
          <span className="shrink-0 text-xs text-white/50">{progress.percent}%</span>
        </div>
        {tree.tasks.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(allOpen ? new Set() : new Set(tree.tasks.map((t) => t.id)))}
            className="shrink-0 text-xs font-medium text-sky-300 hover:text-sky-200"
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>

      {tree.tasks.length === 0 ? (
        <p className="ml-4 border-l border-white/10 py-3 pl-6 text-sm text-white/45">
          No tasks yet. Add some on the Tasks tab.
        </p>
      ) : (
        <ul className="ml-4 space-y-2 border-l border-white/10 py-1">
          {tree.tasks.map((task) => (
            <TaskBranch
              key={task.id}
              task={task}
              expanded={expanded.has(task.id)}
              onToggle={() => toggle(task.id)}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
