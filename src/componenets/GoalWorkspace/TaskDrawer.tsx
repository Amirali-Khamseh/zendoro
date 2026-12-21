import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CalendarClock, ListChecks, Repeat, Timer, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  useGoalTreeStore,
  type GoalTask,
  type GoalTree,
} from "@/zustand/goalTreeStore";
import { goalColor } from "@/componenets/Goals/goalColors";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { TaskChecklist } from "./TaskChecklist";
import { TaskDeadline } from "./TaskDeadline";
import { TaskHabit } from "./TaskHabit";
import { TaskFocus } from "./TaskFocus";
import { TaskMenu } from "./TaskMenu";
import { PRIORITY_META, STATUS_META } from "./taskStyles";
import { PlanAssist } from "@/componenets/Assistant/StepAssists";

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Timer;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-white/10 px-4 py-4 sm:px-5">
      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
        <Icon className="h-4 w-4 text-white/40" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function TitleField({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const [value, setValue] = useState(task.title);

  const save = () => {
    const title = value.trim();
    if (!title || title === task.title || containsDangerousInput(title)) {
      setValue(task.title);
      return;
    }
    updateTask(task.goalId, task.id, { title });
  };

  return (
    <Input
      value={value}
      maxLength={200}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      aria-label="Task title"
      className="h-auto border-transparent bg-transparent px-1 py-1 text-lg font-semibold text-white shadow-none hover:border-white/10 focus-visible:border-sky-400/60 focus-visible:ring-sky-400/20 md:text-lg"
    />
  );
}

function NotesField({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const [value, setValue] = useState(task.description ?? "");
  const unsafe = containsDangerousInput(value);

  const save = () => {
    const description = value.trim() || null;
    if (unsafe || description === (task.description ?? null)) return;
    updateTask(task.goalId, task.id, { description });
  };

  return (
    <div>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        placeholder="Notes (optional)"
        maxLength={2000}
        rows={2}
        aria-label="Task notes"
        className={cn(fieldClass, "min-h-[60px] resize-y text-base md:text-sm")}
      />
      {unsafe && <p className="mt-1 text-xs text-red-300">Remove HTML or script-like text.</p>}
    </div>
  );
}

function StatusAndPriority({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Status">
        {TASK_STATUSES.map((status) => {
          const meta = STATUS_META[status];
          const Icon = meta.icon;
          const on = task.status === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={on}
              onClick={() => !on && updateTask(task.goalId, task.id, { status })}
              className={cn(
                "flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                on ? cn(meta.pill, meta.text) : "border-white/10 text-white/45 hover:border-white/25 hover:text-white/75",
              )}
            >
              <Icon className="h-3 w-3" />
              {meta.label}
            </button>
          );
        })}
      </div>
      <div className="flex gap-1" role="group" aria-label="Priority">
        {TASK_PRIORITIES.map((priority) => {
          const on = task.priority === priority;
          return (
            <button
              key={priority}
              type="button"
              aria-pressed={on}
              onClick={() => !on && updateTask(task.goalId, task.id, { priority })}
              className={cn(
                "flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
                on ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-white/45 hover:text-white/75",
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[priority].dot)} />
              {PRIORITY_META[priority].label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TaskDrawerProps {
  goal: GoalTree;
  /** The open task, or null when the drawer is closed. */
  task: GoalTask | null;
  onClose: () => void;
  onDelete: (task: GoalTask) => void;
}

/** A side panel for planning one task: its checklist, deadline, weekly habit and focus. */
export function TaskDrawer({ goal, task, onClose, onDelete }: TaskDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <DialogPrimitive.Root open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onEscapeKeyDown={() => {
            // Escape closes the drawer without a blur, so save the field being typed in first.
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
          }}
          onOpenAutoFocus={(e) => {
            // Don't drop the cursor into the title; start on the close button.
            e.preventDefault();
            closeRef.current?.focus();
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-white/10 bg-[#0b1324] text-white shadow-2xl duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-right"
        >
          {task && (
            <>
              <DialogPrimitive.Title className="sr-only">{task.title}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                Plan this task: its checklist, deadline, weekly habit and focus sessions.
              </DialogPrimitive.Description>

              <div className="flex items-start gap-1 px-3 pt-3 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 px-1 text-xs text-white/45">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: goalColor(goal) }} />
                    <span className="truncate">{goal.title}</span>
                  </p>
                  {/* Keyed so a different task starts with its own text. */}
                  <TitleField key={`title-${task.id}`} task={task} />
                </div>
                <TaskMenu task={task} onDelete={onDelete} />
                <DialogPrimitive.Close
                  ref={closeRef}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>

              <div className="flex-1 overflow-y-auto pb-6">
                <div className="space-y-3 px-4 pb-4 pt-2 sm:px-5">
                  <StatusAndPriority task={task} />
                  <NotesField key={`notes-${task.id}`} task={task} />
                  <PlanAssist key={`plan-${task.id}`} task={task} />
                </div>
                <Section icon={ListChecks} title="Checklist">
                  <TaskChecklist task={task} />
                </Section>
                <Section icon={CalendarClock} title="Deadline">
                  <TaskDeadline task={task} />
                </Section>
                <Section icon={Repeat} title="Weekly habit">
                  <TaskHabit task={task} />
                </Section>
                <Section icon={Timer} title="Focus">
                  <TaskFocus task={task} />
                </Section>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
