import { Link } from "@tanstack/react-router";
import { Minus, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";

const MAX_ESTIMATE = 40;

/** How many Pomodoros a task should take, how many it's had, and the way into focus mode. */
export function TaskFocus({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const estimate = task.estimatedPomodoros;
  const { sessions, minutes } = task.focus;
  const closed = task.status === "Done" || task.status === "Kill";

  const setEstimate = (value: number | null) =>
    updateTask(task.goalId, task.id, { estimatedPomodoros: value });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-white">
            {sessions === 0
              ? "No focus sessions yet"
              : `${sessions} ${sessions === 1 ? "session" : "sessions"} · ${minutes} min`}
          </p>
          <p className="text-xs text-white/45">
            {estimate ? `Estimated ${estimate} ${estimate === 1 ? "Pomodoro" : "Pomodoros"}` : "No estimate yet"}
          </p>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Estimated Pomodoros">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!estimate}
            onClick={() => setEstimate(estimate && estimate > 1 ? estimate - 1 : null)}
            className="h-7 w-7 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="One Pomodoro less"
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <span className="w-6 text-center text-sm font-semibold text-white">{estimate ?? "–"}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={(estimate ?? 0) >= MAX_ESTIMATE}
            onClick={() => setEstimate((estimate ?? 0) + 1)}
            className="h-7 w-7 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="One Pomodoro more"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {estimate ? (
        <div className="flex gap-1" aria-hidden>
          {Array.from({ length: Math.max(estimate, sessions) }, (_, i) => (
            <span
              key={i}
              className={
                i < sessions
                  ? i < estimate
                    ? "h-1.5 flex-1 rounded-full bg-sky-400"
                    : "h-1.5 flex-1 rounded-full bg-amber-400"
                  : "h-1.5 flex-1 rounded-full bg-white/10"
              }
            />
          ))}
        </div>
      ) : null}

      {closed ? (
        <p className="text-xs text-white/40">Reopen the task to focus on it.</p>
      ) : (
        <Button asChild className="w-full bg-sky-500 text-white hover:bg-sky-400">
          <Link
            to="/goals/$goalId/tasks/$taskId/focus"
            params={{ goalId: String(task.goalId), taskId: String(task.id) }}
          >
            <Play className="mr-1.5 h-4 w-4" />
            Start focus
          </Link>
        </Button>
      )}
    </div>
  );
}
