import { useState } from "react";
import { CalendarClock, Repeat, Timer } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import type { ProposalStatus, TaskDraft } from "@/lib/aiApi";
import { TASK_PRIORITIES } from "@/zustand/goalTreeStore";
import { PRIORITY_META } from "@/componenets/GoalWorkspace/taskStyles";
import { Chip, DraftActions, DraftDone } from "./AssistParts";
import { dayText, daysText } from "./drafts";

type Row = TaskDraft & { key: number; selected: boolean };

const nextPriority = (p: TaskDraft["priority"]) =>
  TASK_PRIORITIES[(TASK_PRIORITIES.indexOf(p) + 1) % TASK_PRIORITIES.length];

/**
 * The assistant's suggested tasks, ready to edit: untick one to leave it out,
 * rename it, click its priority to change it, or remove its deadline, habit
 * or estimate. Nothing is saved until "Add".
 */
export function TaskDraftList({
  drafts,
  status = "open",
  onAccept,
  onDismiss,
}: {
  drafts: TaskDraft[];
  status?: ProposalStatus;
  onAccept: (drafts: TaskDraft[]) => Promise<void>;
  onDismiss?: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => drafts.map((d, key) => ({ ...d, key, selected: true })));
  const [saving, setSaving] = useState(false);

  if (status === "applied") return <DraftDone>Added to the goal.</DraftDone>;
  if (status === "dismissed") return <DraftDone>Dismissed.</DraftDone>;
  if (!drafts.length) return <DraftDone>The assistant had nothing new to add.</DraftDone>;

  const edit = (key: number, patch: Partial<Row>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const chosen = rows.filter((r) => r.selected && r.title.trim());
  const unsafe = chosen.some((r) => containsDangerousInput(r.title));

  const accept = async () => {
    setSaving(true);
    try {
      await onAccept(
        chosen.map((r) => ({
          title: r.title.trim(),
          description: r.description,
          priority: r.priority,
          estimatedPomodoros: r.estimatedPomodoros,
          dueDate: r.dueDate,
          habitDays: r.habitDays,
        })),
      );
    } catch {
      // The caller shows what went wrong; keep the drafts to try again.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.key}
            className={cn(
              "flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#0b1324]/60 p-2.5 transition-opacity",
              !row.selected && "opacity-50",
            )}
          >
            <Checkbox
              checked={row.selected}
              onCheckedChange={(checked) => edit(row.key, { selected: checked === true })}
              aria-label={row.selected ? `Leave out ${row.title}` : `Include ${row.title}`}
              className="mt-1 border-white/30 data-[state=checked]:border-sky-400 data-[state=checked]:bg-sky-500"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <input
                value={row.title}
                maxLength={200}
                onChange={(e) => edit(row.key, { title: e.target.value })}
                aria-label="Task title"
                className="w-full rounded bg-transparent px-1 py-0.5 text-base font-medium text-white md:text-sm outline-none hover:bg-white/5 focus:bg-white/5 focus:ring-1 focus:ring-sky-400/40"
              />
              {row.description && <p className="px-1 text-xs text-white/50">{row.description}</p>}
              <div className="flex flex-wrap gap-1.5 px-1 pt-0.5">
                <Chip
                  onClick={() => edit(row.key, { priority: nextPriority(row.priority) })}
                  title="Change priority"
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[row.priority].dot)} />
                  {PRIORITY_META[row.priority].label}
                </Chip>
                {row.dueDate && (
                  <Chip
                    icon={CalendarClock}
                    onRemove={() => edit(row.key, { dueDate: null })}
                    removeLabel="No deadline"
                  >
                    Due {dayText(row.dueDate)}
                  </Chip>
                )}
                {row.habitDays.length > 0 && (
                  <Chip icon={Repeat} onRemove={() => edit(row.key, { habitDays: [] })} removeLabel="Not a habit">
                    Weekly: {daysText(row.habitDays)}
                  </Chip>
                )}
                {row.estimatedPomodoros != null && (
                  <Chip
                    icon={Timer}
                    onRemove={() => edit(row.key, { estimatedPomodoros: null })}
                    removeLabel="No estimate"
                  >
                    {row.estimatedPomodoros} × 25 min
                  </Chip>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {unsafe && <p className="text-xs text-red-300">Remove HTML or script-like text.</p>}
      <DraftActions
        acceptLabel={chosen.length === 1 ? "Add 1 task" : `Add ${chosen.length} tasks`}
        onAccept={accept}
        onDismiss={onDismiss}
        saving={saving}
        disabled={!chosen.length || unsafe}
      />
    </div>
  );
}
