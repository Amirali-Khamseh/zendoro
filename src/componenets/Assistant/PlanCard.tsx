import { useState } from "react";
import { CalendarClock, ListChecks, Repeat, Timer } from "lucide-react";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import type { ProposalStatus, TaskPlan } from "@/lib/aiApi";
import type { GoalTask } from "@/zustand/goalTreeStore";
import { DraftActions, DraftDone, Tip } from "./AssistParts";
import { dayText, daysText, type PlanSelection } from "./drafts";

const boxClass = "border-white/30 data-[state=checked]:border-sky-400 data-[state=checked]:bg-sky-500";

function Line({
  checked,
  onChange,
  icon: Icon,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon: typeof Timer;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-white/85", !checked && "opacity-50")}>
      <Checkbox checked={checked} onCheckedChange={(c) => onChange(c === true)} className={cn("mt-0.5", boxClass)} />
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/40" />
      <span>{children}</span>
    </label>
  );
}

/**
 * A suggested plan for one task: checklist steps it's missing, an estimate, a
 * deadline and habit days, each of which can be left out before applying.
 */
export function PlanCard({
  task,
  plan,
  status = "open",
  showTitle,
  onAccept,
  onDismiss,
}: {
  task: GoalTask | undefined;
  plan: TaskPlan;
  status?: ProposalStatus;
  /** Name the task (in the chat, where it isn't obvious which one). */
  showTitle?: string;
  onAccept: (pick: PlanSelection) => Promise<void>;
  onDismiss?: () => void;
}) {
  const [steps, setSteps] = useState(() => plan.todos.map((title, key) => ({ key, title, selected: true })));
  const [estimate, setEstimate] = useState(plan.estimatedPomodoros != null);
  const [dueDate, setDueDate] = useState(Boolean(plan.dueDate));
  const [habit, setHabit] = useState(plan.habitDays.length > 0);
  const [saving, setSaving] = useState(false);

  if (status === "applied") return <DraftDone>Plan applied{showTitle ? ` to "${showTitle}"` : ""}.</DraftDone>;
  if (status === "dismissed") return <DraftDone>Dismissed.</DraftDone>;
  if (!task) return <DraftDone>This task is no longer in the goal.</DraftDone>;

  const chosenSteps = steps.filter((s) => s.selected && s.title.trim()).map((s) => s.title.trim());
  const unsafe = chosenSteps.some(containsDangerousInput);
  const anything =
    chosenSteps.length > 0 ||
    (estimate && plan.estimatedPomodoros != null) ||
    (dueDate && Boolean(plan.dueDate)) ||
    (habit && plan.habitDays.length > 0);

  const accept = async () => {
    setSaving(true);
    try {
      await onAccept({ todos: chosenSteps, estimate, dueDate, habit });
    } catch {
      // Shown by the caller; keep the plan to try again.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {showTitle && <p className="text-sm font-medium text-white">{showTitle}</p>}
      {steps.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs text-white/50">
            <ListChecks className="h-3.5 w-3.5" /> Checklist steps to add
          </p>
          <ul className="space-y-1">
            {steps.map((step) => (
              <li key={step.key} className={cn("flex items-center gap-2.5", !step.selected && "opacity-50")}>
                <Checkbox
                  checked={step.selected}
                  onCheckedChange={(c) =>
                    setSteps((list) => list.map((s) => (s.key === step.key ? { ...s, selected: c === true } : s)))
                  }
                  aria-label={step.selected ? `Leave out ${step.title}` : `Include ${step.title}`}
                  className={boxClass}
                />
                <input
                  value={step.title}
                  maxLength={200}
                  onChange={(e) =>
                    setSteps((list) => list.map((s) => (s.key === step.key ? { ...s, title: e.target.value } : s)))
                  }
                  aria-label="Checklist step"
                  className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-base text-white md:text-sm outline-none hover:bg-white/5 focus:bg-white/5 focus:ring-1 focus:ring-sky-400/40"
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {(plan.estimatedPomodoros != null || plan.dueDate || plan.habitDays.length > 0) && (
        <div className="space-y-1.5">
          {plan.estimatedPomodoros != null && (
            <Line checked={estimate} onChange={setEstimate} icon={Timer}>
              Estimate {plan.estimatedPomodoros} × 25 min
              {task.estimatedPomodoros ? <span className="text-white/45"> (now {task.estimatedPomodoros})</span> : null}
            </Line>
          )}
          {plan.dueDate && (
            <Line checked={dueDate} onChange={setDueDate} icon={CalendarClock}>
              Deadline {dayText(plan.dueDate)}
              {task.dueAt ? <span className="text-white/45"> (now {format(task.dueAt, "EEE, MMM d")})</span> : null}
            </Line>
          )}
          {plan.habitDays.length > 0 && (
            <Line checked={habit} onChange={setHabit} icon={Repeat}>
              Repeat weekly: {daysText(plan.habitDays)}
            </Line>
          )}
        </div>
      )}
      <Tip>{plan.tip}</Tip>
      {unsafe && <p className="text-xs text-red-300">Remove HTML or script-like text.</p>}
      <DraftActions
        acceptLabel="Apply plan"
        onAccept={accept}
        onDismiss={onDismiss}
        saving={saving}
        disabled={!anything || unsafe}
      />
    </div>
  );
}
