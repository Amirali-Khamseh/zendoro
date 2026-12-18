import { Link } from "@tanstack/react-router";
import { Archive, ArchiveRestore, ArrowRight, CalendarDays, CheckCircle2, ListChecks, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { cn } from "@/lib/utils";
import type { Goal } from "@/zustand/goalStore";
import { GoalRing } from "./GoalRing";
import { goalColor } from "./goalColors";
import { useGoalOverview } from "./useGoalOverview";

interface GoalCardProps {
  goal: Goal;
  onArchiveToggle?: (goal: Goal) => void;
  onDelete?: (goal: Goal) => void;
}

export function GoalCard({ goal, onArchiveToggle, onDelete }: GoalCardProps) {
  const overview = useGoalOverview(goal);
  const color = goalColor(goal);
  const archived = goal.status === "archived";
  const completed = goal.status === "completed";
  const due = goal.targetDate ? dueLabel(goal.targetDate, new Date(), completed) : null;

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };

  return (
    <Link
      to="/goals/$goalId"
      params={{ goalId: String(goal.id) }}
      className={cn(
        "group relative flex gap-4 overflow-hidden rounded-xl border border-white/10 bg-white/5 p-4 pl-5 backdrop-blur-sm transition-colors hover:border-white/20 hover:bg-white/[0.08]",
        archived && "opacity-60",
      )}
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} aria-hidden />

      <GoalRing percent={overview.percent} size={56} stroke={6} />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-base font-semibold text-white">{goal.title}</h3>
          <div className="-mr-1 -mt-1 flex shrink-0 items-center opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            {onArchiveToggle && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white/50 hover:bg-white/10 hover:text-white"
                title={archived ? "Unarchive" : "Archive"}
                aria-label={archived ? `Unarchive ${goal.title}` : `Archive ${goal.title}`}
                onClick={stop(() => onArchiveToggle(goal))}
              >
                {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white/50 hover:bg-white/10 hover:text-red-300"
                title="Delete"
                aria-label={`Delete ${goal.title}`}
                onClick={stop(() => onDelete(goal))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {goal.why && <p className="mt-0.5 line-clamp-2 text-sm text-white/55">{goal.why}</p>}

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50">
          {due && (
            <span className={cn("flex items-center gap-1", dueToneClass[due.tone])}>
              <CalendarDays className="h-3 w-3" />
              {due.text}
            </span>
          )}
          <span className="flex items-center gap-1">
            <ListChecks className="h-3 w-3" />
            {overview.tasks.total === 0
              ? "No tasks yet"
              : `${overview.tasks.done}/${overview.tasks.total} tasks done`}
          </span>
          {completed ? (
            <span className="flex items-center gap-1 text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Completed
            </span>
          ) : overview.next ? (
            <span className="flex items-center gap-1 text-sky-300">
              <ArrowRight className="h-3 w-3" /> Next: {overview.next.label}
            </span>
          ) : overview.loaded ? (
            <span className="flex items-center gap-1 text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Every step done
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
