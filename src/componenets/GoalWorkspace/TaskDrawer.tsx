import { useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { firstTaskStep, getTaskSteps, type TaskStepId } from "@/lib/taskSteps";
import { cn } from "@/lib/utils";
import {
  TASK_STATUSES,
  useGoalTreeStore,
  type GoalTask,
  type GoalTree,
  type TaskPriority,
} from "@/zustand/goalTreeStore";
import { goalColor } from "@/componenets/Goals/goalColors";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { TaskChecklist } from "./TaskChecklist";
import { TaskDeadline } from "./TaskDeadline";
import { TaskHabit } from "./TaskHabit";
import { TaskFocus } from "./TaskFocus";
import { TaskMenu } from "./TaskMenu";
import { TaskTimeline } from "./TaskTimeline";
import { PRIORITY_META, STATUS_META } from "./taskStyles";
import { PlanAssist } from "@/componenets/Assistant/StepAssists";

const PRIORITY_CHOICES: { priority: TaskPriority; hint: string }[] = [
  { priority: "high", hint: "The goal depends on it. Do it first." },
  { priority: "medium", hint: "It matters, but it can wait its turn." },
  { priority: "low", hint: "Nice to have, when there's time." },
];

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

function StatusField({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  return (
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
  );
}

function PriorityField({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  return (
    <div className="space-y-2" role="group" aria-label="Priority">
      {PRIORITY_CHOICES.map(({ priority, hint }) => {
        const on = task.priority === priority;
        return (
          <button
            key={priority}
            type="button"
            aria-pressed={on}
            onClick={() => !on && updateTask(task.goalId, task.id, { priority })}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
              on ? "border-sky-400/60 bg-sky-400/10" : "border-white/10 bg-white/[0.03] hover:border-white/25",
            )}
          >
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PRIORITY_META[priority].dot)} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-white">{PRIORITY_META[priority].label}</span>
              <span className="block text-xs text-white/50">{hint}</span>
            </span>
            {on && <Check className="h-4 w-4 shrink-0 text-sky-300" />}
          </button>
        );
      })}
    </div>
  );
}

/** Saves the field being typed in, for ways out of it that don't blur it first. */
const saveOpenField = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

/** The task's plan as a series of questions. Every answer saves as it's given. */
function TaskPlanner({ task, onClose }: { task: GoalTask; onClose: () => void }) {
  const [current, setCurrent] = useState<TaskStepId>(() => firstTaskStep(task));
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const steps = getTaskSteps(task);
  const index = steps.findIndex((s) => s.id === current);
  const step = steps[index];
  const previous = steps[index - 1];
  const next = steps[index + 1];

  const goTo = (id: TaskStepId) => {
    saveOpenField();
    // Rendered now, so the new question can take focus and be read out.
    flushSync(() => setCurrent(id));
    bodyRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-4 pt-2 sm:px-5">
          <StatusField task={task} />
        </div>
        {/* Stays in view, except on a phone held sideways, where it would hide the question. */}
        <div className="sticky top-0 z-20 border-b border-white/10 bg-[#0b1324] px-3 pb-2 pt-3 [@media(max-height:480px)]:static">
          <TaskTimeline steps={steps} current={current} onStepClick={goTo} />
        </div>

        <div className="px-4 py-5 sm:px-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
            Step {index + 1} of {steps.length}
          </p>
          <h3 ref={headingRef} tabIndex={-1} className="mt-1 text-lg font-semibold text-white outline-none">
            {step.question}
          </h3>
          <p className="mb-4 mt-1 text-sm text-white/55">{step.hint}</p>

          {current === "priority" && (
            <div className="space-y-5">
              <PriorityField task={task} />
              <NotesField task={task} />
            </div>
          )}
          {current === "checklist" && <TaskChecklist task={task} addOnBlur />}
          {current === "habit" && <TaskHabit task={task} />}
          {current === "deadline" && <TaskDeadline task={task} />}
          {current === "focus" && <TaskFocus task={task} />}

          {/* Stays mounted on the other steps, so a plan being drafted isn't lost. */}
          <div className={cn("mt-5 border-t border-white/10 pt-4", current !== "priority" && "hidden")}>
            <PlanAssist task={task} />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3 sm:px-5">
        <Button
          type="button"
          variant="ghost"
          disabled={!previous}
          onClick={() => previous && goTo(previous.id)}
          className="text-white/70 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> Back
        </Button>
        <Button
          type="button"
          onClick={() => {
            if (next) goTo(next.id);
            else onClose();
          }}
          className={
            step.answer !== null || !next
              ? "bg-sky-500 text-white hover:bg-sky-400"
              : "bg-white/10 text-white hover:bg-white/15"
          }
        >
          {!next ? "Finish" : step.answer !== null ? "Next" : "Skip"}
          {next && <ArrowRight className="ml-1 h-4 w-4" />}
        </Button>
      </div>
    </>
  );
}

interface TaskDrawerProps {
  goal: GoalTree;
  /** The open task, or null when the drawer is closed. */
  task: GoalTask | null;
  onClose: () => void;
  onDelete: (task: GoalTask) => void;
}

/** A side panel for planning one task, a question at a time. */
export function TaskDrawer({ goal, task, onClose, onDelete }: TaskDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <DialogPrimitive.Root open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          // Escape closes the drawer without a blur.
          onEscapeKeyDown={saveOpenField}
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
                Plan this task step by step: its priority, checklist, weekly habit, deadline and focus sessions.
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

              {/* Keyed so a different task starts at its own step. */}
              <TaskPlanner key={`plan-${task.id}`} task={task} onClose={onClose} />
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
