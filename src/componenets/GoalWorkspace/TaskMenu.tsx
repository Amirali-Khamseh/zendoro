import { useState } from "react";
import { FolderInput, MoreHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useGoalStore } from "@/zustand/goalStore";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  useGoalTreeStore,
  type GoalTask,
} from "@/zustand/goalTreeStore";
import { PRIORITY_META, STATUS_META } from "./taskStyles";

interface TaskMenuProps {
  task: GoalTask;
  onDelete: (task: GoalTask) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-1 py-1.5">
      <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/40">
        {title}
      </p>
      {children}
    </div>
  );
}

const itemClass =
  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-white/80 hover:bg-white/10 hover:text-white";

/** Status, priority, moving to another goal, and delete, for one task. */
export function TaskMenu({ task, onDelete }: TaskMenuProps) {
  const [open, setOpen] = useState(false);
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const moveTask = useGoalTreeStore((s) => s.moveTask);
  const goals = useGoalStore((s) => s.goals);
  const targets = goals.filter((g) => g.id !== task.goalId && g.status !== "archived");

  const act = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-white/50 hover:bg-white/10 hover:text-white"
          aria-label={`More actions for ${task.title}`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-56 divide-y divide-white/10 border-white/10 bg-[#0b1324] p-1 text-white"
      >
        <Section title="Status">
          <div className="grid grid-cols-2 gap-1">
            {TASK_STATUSES.map((status) => {
              const meta = STATUS_META[status];
              const Icon = meta.icon;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={act(() => updateTask(task.goalId, task.id, { status }))}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs hover:bg-white/10",
                    task.status === status ? cn(meta.pill, "border", meta.text) : "text-white/70",
                  )}
                  aria-pressed={task.status === status}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Priority">
          <div className="flex gap-1">
            {TASK_PRIORITIES.map((priority) => (
              <button
                key={priority}
                type="button"
                onClick={act(() => updateTask(task.goalId, task.id, { priority }))}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs hover:bg-white/10",
                  task.priority === priority ? "bg-white/10 text-white" : "text-white/60",
                )}
                aria-pressed={task.priority === priority}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", PRIORITY_META[priority].dot)} />
                {PRIORITY_META[priority].label}
              </button>
            ))}
          </div>
        </Section>

        {targets.length > 0 && (
          <Section title="Move to goal">
            <div className="max-h-40 overflow-y-auto">
              {targets.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={itemClass}
                  onClick={act(() => moveTask(task.goalId, task.id, g.id))}
                >
                  <FolderInput className="h-3.5 w-3.5 shrink-0 text-white/40" />
                  <span className="truncate">{g.title}</span>
                </button>
              ))}
            </div>
          </Section>
        )}

        <div className="p-1">
          <button
            type="button"
            className={cn(itemClass, "text-red-300 hover:text-red-200")}
            onClick={act(() => onDelete(task))}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete task
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
