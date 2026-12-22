import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { format, parseISO } from "date-fns";
import {
  Bell,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Play,
  Plus,
  Repeat,
  Square,
  Timer,
} from "lucide-react";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { habitWeekCount, taskProgress, weekDates } from "@/lib/goalProgress";
import { habitTotals, inPeriod } from "@/lib/habitPeriod";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask, type TaskStatus } from "@/zustand/goalTreeStore";
import { GoalRing } from "@/componenets/Goals/GoalRing";
import { goalColor } from "@/componenets/Goals/goalColors";
import { HabitWeek } from "@/componenets/GoalWorkspace/HabitWeek";
import {
  PRIORITY_META,
  STATUS_META,
  WEEKDAY_SHORT,
  leadTimeText,
} from "@/componenets/GoalWorkspace/taskStyles";
import { SIZES, type AddNodeData, type FacetNodeData, type GoalNodeData, type TaskNodeData } from "./layout";
import { useTreeActions } from "./treeActions";

// React Flow turns pointer events off on nodes with no handlers of their own,
// so each card's root turns them back on for its buttons.

// Edges need a handle to attach to; these are invisible and can't be dragged.
const handleStyle: CSSProperties = {
  opacity: 0,
  pointerEvents: "none",
  width: 1,
  height: 1,
  minWidth: 0,
  minHeight: 0,
  border: 0,
};
const In = () => <Handle type="target" position={Position.Top} isConnectable={false} style={handleStyle} />;
const Out = () => <Handle type="source" position={Position.Bottom} isConnectable={false} style={handleStyle} />;

const STATUS_BAR: Record<TaskStatus, string> = {
  TODO: "bg-slate-400/70",
  "In Progress": "bg-amber-400",
  Done: "bg-emerald-400",
  Kill: "bg-red-400/70",
};

const isClosed = (task: GoalTask) => task.status === "Done" || task.status === "Kill";

export function GoalNode({ data }: NodeProps<Node<GoalNodeData, "goal">>) {
  const { goal, percent, done, total } = data;
  const { editGoal } = useTreeActions();
  const color = goalColor(goal);

  return (
    <div
      className="pointer-events-auto rounded-2xl border bg-[#0b1324] shadow-xl shadow-black/30"
      style={{ width: SIZES.goal.width, minHeight: SIZES.goal.height, borderColor: `${color}80` }}
    >
      <button
        type="button"
        onClick={editGoal}
        title="Edit goal"
        className="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-white/[0.04]"
        style={{ minHeight: SIZES.goal.height }}
      >
        <GoalRing percent={percent} size={60} stroke={6} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color }}>
            Goal
          </span>
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">{goal.title}</span>
          <span className="mt-0.5 block truncate text-[11px] text-white/50">
            {total === 0 ? "No tasks yet" : `${done} of ${total} tasks done`}
            {goal.targetDate && ` · by ${format(goal.targetDate, "MMM d, yyyy")}`}
          </span>
        </span>
      </button>
      <Out />
    </div>
  );
}

/** This week's habit days as dots: filled when checked off. */
function WeekDots({ task }: { task: GoalTask }) {
  const habit = task.habit!;
  const now = new Date();
  const week = weekDates(now);
  const checked = new Set(habit.checkins);
  const { checked: count, scheduled } = habitWeekCount(habit, now);

  return (
    <span className="flex items-center gap-[3px]" title={`Habit: ${count} of ${scheduled} this week`}>
      <Repeat className="mr-0.5 h-3 w-3 text-fuchsia-300/80" />
      {week.map((date, day) => {
        const isScheduled = habit.daysOfWeek.includes(day) && inPeriod(habit, date);
        return (
          <span
            key={date}
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              isScheduled && checked.has(date) ? "bg-fuchsia-400" : isScheduled ? "bg-white/25" : "bg-white/[0.07]",
            )}
          />
        );
      })}
    </span>
  );
}

export function TaskNode({ data }: NodeProps<Node<TaskNodeData, "task">>) {
  const { task, expanded, facets } = data;
  const { openTask, toggleTask, openTaskId } = useTreeActions();
  const status = STATUS_META[task.status];
  const StatusIcon = status.icon;
  const closed = isClosed(task);
  const score = taskProgress(task);
  const percent = score === null ? null : Math.round(score * 100);
  const due = task.dueAt ? dueLabel(task.dueAt, new Date(), closed) : null;
  const checklistDone = task.todos.filter((t) => t.done).length;

  return (
    <div
      className={cn(
        "pointer-events-auto relative rounded-xl border bg-[#0b1324] shadow-lg shadow-black/30 transition-colors",
        openTaskId === task.id ? "border-sky-400/70 ring-2 ring-sky-400/25" : "border-white/10",
      )}
      style={{ width: SIZES.task.width }}
    >
      <In />
      <span className={cn("absolute inset-x-3 top-0 h-0.5 rounded-b", STATUS_BAR[task.status])} aria-hidden />
      <button
        type="button"
        onClick={() => openTask(task)}
        aria-label={`Open ${task.title}`}
        className={cn(
          "flex w-full flex-col gap-1.5 rounded-xl px-3 pb-5 pt-2.5 text-left transition-colors hover:bg-white/[0.04]",
          closed && "opacity-70",
        )}
        style={{ minHeight: SIZES.task.height }}
      >
        <span className="flex items-center justify-between gap-2 text-[11px]">
          <span className={cn("flex items-center gap-1", status.text)}>
            <StatusIcon className="h-3.5 w-3.5" />
            {status.label}
          </span>
          {task.priority !== "medium" && (
            <span className="flex items-center gap-1 text-white/45">
              <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[task.priority].dot)} />
              {PRIORITY_META[task.priority].label}
            </span>
          )}
        </span>

        <span
          className={cn(
            "line-clamp-2 text-sm font-medium leading-snug",
            task.status === "Kill" ? "text-white/45 line-through" : "text-white",
          )}
        >
          {task.title}
        </span>

        {percent !== null && (
          <span className="flex items-center gap-2" title={`${percent}% done`}>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
              <span
                className={cn("block h-full rounded-full", percent >= 100 ? "bg-emerald-400" : "bg-sky-400")}
                style={{ width: `${percent}%` }}
              />
            </span>
            <span className="w-8 text-right text-[11px] font-medium text-white/50">{percent}%</span>
          </span>
        )}

        <span className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-white/50">
          {due && (
            <span className={cn("flex items-center gap-1", dueToneClass[due.tone])}>
              <CalendarClock className="h-3 w-3" />
              {due.text}
            </span>
          )}
          {task.todos.length > 0 && (
            <span className="flex items-center gap-1" title="Checklist">
              <ListChecks className="h-3 w-3" />
              {checklistDone}/{task.todos.length}
            </span>
          )}
          {task.habit && <WeekDots task={task} />}
          {task.focus.sessions > 0 && (
            <span className="flex items-center gap-1 text-sky-300/80" title="Focus sessions">
              <Timer className="h-3 w-3" />
              {task.focus.sessions}
            </span>
          )}
          {!closed && facets.length === 0 && <span className="text-white/35">No plan yet</span>}
        </span>
      </button>

      {facets.length > 0 && (
        <button
          type="button"
          onClick={() => toggleTask(task.id)}
          aria-expanded={expanded}
          aria-label={expanded ? `Hide the parts of ${task.title}` : `Show the parts of ${task.title}`}
          className="absolute -bottom-3 left-1/2 z-10 flex h-6 -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#111b30] px-2.5 text-[11px] font-medium text-white/70 transition-colors hover:border-sky-400/50 hover:text-white"
        >
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {expanded ? "Hide" : `${facets.length} ${facets.length === 1 ? "part" : "parts"}`}
        </button>
      )}
      <Out />
    </div>
  );
}

function FacetHeader({
  task,
  icon: Icon,
  label,
  aside,
  tone,
}: {
  task: GoalTask;
  icon: typeof Bell;
  label: string;
  aside?: ReactNode;
  tone: string;
}) {
  const { openTask } = useTreeActions();
  return (
    <button
      type="button"
      onClick={() => openTask(task)}
      aria-label={`${label} of ${task.title}: open the task`}
      className="flex w-full items-center gap-1.5 rounded-t-xl px-3 pb-1.5 pt-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-white/55 transition-colors hover:text-white"
    >
      <Icon className={cn("h-3.5 w-3.5", tone)} />
      <span className="flex-1">{label}</span>
      {aside != null && <span className="font-medium normal-case tracking-normal text-white/45">{aside}</span>}
    </button>
  );
}

const MAX_CHECKLIST_ROWS = 6;

function ChecklistCard({ task }: { task: GoalTask }) {
  const updateTodo = useGoalTreeStore((s) => s.updateTodo);
  const { openTask } = useTreeActions();
  const done = task.todos.filter((t) => t.done).length;
  const shown = task.todos.slice(0, MAX_CHECKLIST_ROWS);
  const more = task.todos.length - shown.length;

  return (
    <>
      <FacetHeader task={task} icon={ListChecks} label="Checklist" aside={`${done}/${task.todos.length}`} tone="text-sky-300" />
      <ul className="space-y-0.5 px-1.5 pb-2">
        {shown.map((todo) => (
          <li key={todo.id}>
            <button
              type="button"
              disabled={todo.id < 0}
              onClick={() => updateTodo(task.goalId, task.id, todo.id, { done: !todo.done })}
              aria-pressed={todo.done}
              title={todo.done ? "Mark as not done" : "Check off"}
              className="nodrag nopan flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-white/[0.06]"
            >
              {todo.done ? (
                <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              ) : (
                <Square className="h-3.5 w-3.5 shrink-0 text-white/40" />
              )}
              <span className={cn("min-w-0 truncate", todo.done ? "text-white/40 line-through" : "text-white/80")}>
                {todo.title}
              </span>
            </button>
          </li>
        ))}
        {more > 0 && (
          <li>
            <button
              type="button"
              onClick={() => openTask(task)}
              className="px-1.5 py-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
            >
              {more} more in the task
            </button>
          </li>
        )}
      </ul>
    </>
  );
}

function DeadlineCard({ task }: { task: GoalTask }) {
  const dueAt = task.dueAt!;
  const closed = isClosed(task);
  const due = dueLabel(dueAt, new Date(), closed);
  const lead = task.remindBeforeMinutes;

  return (
    <>
      <FacetHeader task={task} icon={Bell} label="Deadline" tone="text-amber-300" />
      <div className="space-y-0.5 px-3 pb-3">
        <p className="text-sm text-white">
          {format(dueAt, "EEE, MMM d")} <span className="text-white/50">at {format(dueAt, "HH:mm")}</span>
        </p>
        {/* Soon or overdue says so; a date further out is already above. */}
        {!closed && due.tone !== "normal" && <p className={cn("text-[11px]", dueToneClass[due.tone])}>{due.text}</p>}
        <p className="text-[11px] text-white/45">{lead == null ? "No email reminder" : `Email ${leadTimeText(lead)}`}</p>
      </div>
    </>
  );
}

function HabitCard({ task }: { task: GoalTask }) {
  const habit = task.habit!;
  const { checked, scheduled } = habitWeekCount(habit, new Date());
  const totals = habitTotals(habit);
  const days =
    habit.daysOfWeek.length === 7 ? "Every day" : `Every ${habit.daysOfWeek.map((d) => WEEKDAY_SHORT[d]).join(", ")}`;

  return (
    <>
      <FacetHeader task={task} icon={Repeat} label="Weekly habit" aside={`${checked}/${scheduled}`} tone="text-fuchsia-300" />
      <div className="nodrag nopan space-y-2 px-3 pb-3">
        <HabitWeek task={task} size="sm" />
        <p className="truncate text-[11px] text-white/45">{days}</p>
        {totals && (
          <p className="truncate text-[11px] text-white/45">
            {format(parseISO(habit.startDate!), "MMM d")} to {format(parseISO(habit.endDate!), "MMM d")}, {totals.checked} of{" "}
            {totals.total} done
          </p>
        )}
      </div>
    </>
  );
}

function FocusCard({ task }: { task: GoalTask }) {
  const { sessions, minutes } = task.focus;
  const estimate = task.estimatedPomodoros;

  return (
    <>
      <FacetHeader
        task={task}
        icon={Timer}
        label="Focus"
        aside={estimate ? `${sessions}/${estimate}` : undefined}
        tone="text-sky-300"
      />
      <div className="space-y-2 px-3 pb-3">
        <p className="text-sm text-white">
          {sessions} {sessions === 1 ? "session" : "sessions"} <span className="text-white/50">· {minutes} min</span>
        </p>
        {estimate ? (
          <div className="flex gap-1" aria-hidden>
            {Array.from({ length: Math.min(Math.max(estimate, sessions), 16) }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  i < sessions ? (i < estimate ? "bg-sky-400" : "bg-amber-400") : "bg-white/10",
                )}
              />
            ))}
          </div>
        ) : null}
        {!isClosed(task) && (
          <Link
            to="/goals/$goalId/tasks/$taskId/focus"
            params={{ goalId: String(task.goalId), taskId: String(task.id) }}
            className="nodrag nopan inline-flex items-center gap-1 rounded-md border border-sky-400/30 bg-sky-400/10 px-2 py-1 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-400/20"
          >
            <Play className="h-3 w-3" />
            Start focus
          </Link>
        )}
      </div>
    </>
  );
}

export function FacetNode({ data }: NodeProps<Node<FacetNodeData, "facet">>) {
  const { task, facet } = data;
  return (
    <div
      className={cn(
        "pointer-events-auto rounded-xl border border-white/10 bg-[#0d1528] shadow-lg shadow-black/25",
        isClosed(task) && "opacity-75",
      )}
      style={{ width: SIZES.facet.width }}
    >
      <In />
      {facet === "checklist" && <ChecklistCard task={task} />}
      {facet === "deadline" && <DeadlineCard task={task} />}
      {facet === "habit" && <HabitCard task={task} />}
      {facet === "focus" && <FocusCard task={task} />}
    </div>
  );
}

/** The last card in the task row: type a title to add a task without leaving the tree. */
export function AddTaskNode({ data }: NodeProps<Node<AddNodeData, "add">>) {
  const addTask = useGoalTreeStore((s) => s.addTask);
  const { onTaskAdded } = useTreeActions();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const unsafe = title.length > 0 && containsDangerousInput(title);

  const close = () => {
    setEditing(false);
    setTitle("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value || unsafe || saving) return;
    setSaving(true);
    try {
      const task = await addTask(data.goalId, { title: value });
      setTitle("");
      onTaskAdded(task);
    } catch {
      // The store shows the error; keep the text so it can be retried.
    } finally {
      setSaving(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div
      className="pointer-events-auto rounded-xl border border-dashed border-white/20 bg-[#0b1324]/80"
      style={{ width: SIZES.add.width, minHeight: SIZES.add.height }}
    >
      <In />
      {editing ? (
        <form onSubmit={submit} className="p-2.5">
          <input
            ref={inputRef}
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && close()}
            onBlur={() => !title.trim() && close()}
            // Read-only, not disabled, while saving: a disabled field drops focus.
            readOnly={saving}
            aria-busy={saving}
            maxLength={200}
            placeholder="Task title, then Enter"
            aria-label="New task title"
            aria-invalid={unsafe}
            className="nodrag nopan w-full rounded-md border border-white/15 bg-white/5 px-2.5 py-2 text-sm text-white placeholder:text-white/35 focus:border-sky-400/60 focus:outline-none"
          />
          {unsafe && <p className="mt-1 text-[11px] text-red-300">Remove HTML or script-like text.</p>}
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl text-sm text-white/55 transition-colors hover:bg-white/[0.04] hover:text-white"
          style={{ minHeight: SIZES.add.height }}
        >
          <Plus className="h-4 w-4" />
          {data.first ? "Add your first task" : "Add a task"}
        </button>
      )}
    </div>
  );
}
