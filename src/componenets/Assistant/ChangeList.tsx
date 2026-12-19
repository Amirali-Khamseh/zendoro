import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { ProposalStatus, TaskChange } from "@/lib/aiApi";
import type { GoalTask } from "@/zustand/goalTreeStore";
import { PRIORITY_META, STATUS_META } from "@/componenets/GoalWorkspace/taskStyles";
import { DraftActions, DraftDone } from "./AssistParts";
import { dayText } from "./drafts";

function Diff({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs">
      <span className="text-white/45">{label}</span>
      <span className="text-white/55 line-through decoration-white/30">{from}</span>
      <ArrowRight className="h-3 w-3 text-white/35" />
      <span className="font-medium text-white">{to}</span>
    </span>
  );
}

/**
 * Suggested changes to existing tasks, each shown before → after, with a
 * tick to leave any of them out.
 */
export function ChangeList({
  changes,
  tasks,
  status = "open",
  onAccept,
  onDismiss,
  onOpenTask,
}: {
  changes: TaskChange[];
  /** The goal's tasks now, to skip changes to tasks that were closed or removed since. */
  tasks: GoalTask[];
  status?: ProposalStatus;
  onAccept: (changes: TaskChange[]) => Promise<void>;
  onDismiss?: () => void;
  onOpenTask?: (task: GoalTask) => void;
}) {
  const [selected, setSelected] = useState(() => new Set(changes.map((c) => c.taskId)));
  const [saving, setSaving] = useState(false);

  if (status === "applied") return <DraftDone>Changes applied.</DraftDone>;
  if (status === "dismissed") return <DraftDone>Dismissed.</DraftDone>;
  if (!changes.length) return null;

  const live = (c: TaskChange) => tasks.find((t) => t.id === c.taskId && t.status !== "Done" && t.status !== "Kill");
  const chosen = changes.filter((c) => selected.has(c.taskId) && live(c));

  const accept = async () => {
    setSaving(true);
    try {
      await onAccept(chosen);
    } catch {
      // Shown by the caller.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {changes.map((change) => {
          const task = live(change);
          const on = selected.has(change.taskId) && Boolean(task);
          return (
            <li
              key={change.taskId}
              className={cn(
                "flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#0b1324]/60 p-2.5",
                !on && "opacity-50",
              )}
            >
              <Checkbox
                checked={on}
                disabled={!task}
                onCheckedChange={(c) =>
                  setSelected((set) => {
                    const next = new Set(set);
                    if (c === true) next.add(change.taskId);
                    else next.delete(change.taskId);
                    return next;
                  })
                }
                aria-label={`Apply the change to ${change.taskTitle}`}
                className="mt-0.5 border-white/30 data-[state=checked]:border-sky-400 data-[state=checked]:bg-sky-500"
              />
              <div className="min-w-0 flex-1 space-y-1">
                {task && onOpenTask ? (
                  <button
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="text-left text-sm font-medium text-white hover:underline"
                  >
                    {change.taskTitle}
                  </button>
                ) : (
                  <p className="text-sm font-medium text-white">{change.taskTitle}</p>
                )}
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {change.priority && (
                    <Diff
                      label="Priority"
                      from={PRIORITY_META[change.current.priority].label}
                      to={PRIORITY_META[change.priority].label}
                    />
                  )}
                  {change.dueDate && (
                    <Diff
                      label="Due"
                      from={change.current.dueAt ? format(parseISO(change.current.dueAt), "EEE, MMM d") : "none"}
                      to={dayText(change.dueDate)}
                    />
                  )}
                  {change.status && (
                    <Diff
                      label="Status"
                      from={STATUS_META[change.current.status].label}
                      to={STATUS_META[change.status].label}
                    />
                  )}
                </div>
                {change.reason && <p className="text-xs text-white/50">{change.reason}</p>}
                {!task && <p className="text-xs text-white/40">This task is closed or gone now.</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <DraftActions
        acceptLabel={chosen.length === 1 ? "Apply 1 change" : `Apply ${chosen.length} changes`}
        onAccept={accept}
        onDismiss={onDismiss}
        saving={saving}
        disabled={!chosen.length}
      />
    </div>
  );
}
