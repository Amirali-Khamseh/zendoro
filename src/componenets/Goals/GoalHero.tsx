import { useEffect, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { ArrowRight, CalendarDays, Target, Trophy } from "lucide-react";
import { GoalRing } from "./GoalRing";
import { computeGoalProgress } from "@/lib/goalProgress";
import { getJourneyState } from "@/lib/journey";
import type { Goal } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";

interface GoalHeroProps {
  goals: Goal[];
}

// The goal to spotlight: an active goal of the user's own (not General),
// nearest target date first.
function pickSpotlight(goals: Goal[]): Goal | null {
  const pool = goals.filter((g) => g.status === "active" && !g.isGeneral);
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => {
    const at = a.targetDate ? a.targetDate.getTime() : Infinity;
    const bt = b.targetDate ? b.targetDate.getTime() : Infinity;
    return at - bt || a.position - b.position;
  })[0];
}

export function GoalHero({ goals }: GoalHeroProps) {
  const goal = useMemo(() => pickSpotlight(goals), [goals]);
  const tree = useGoalTreeStore((s) => (goal ? s.trees[goal.id] : undefined));
  const fetchTree = useGoalTreeStore((s) => s.fetchTree);

  useEffect(() => {
    if (goal && !tree) fetchTree(goal.id);
  }, [goal, tree, fetchTree]);

  const summary = useMemo(() => {
    if (!tree) return null;
    const journey = getJourneyState(tree);
    return {
      progress: computeGoalProgress(tree),
      next: journey.steps.find((s) => s.id === journey.current) ?? null,
    };
  }, [tree]);

  if (!goal) {
    return (
      <Link
        to="/goals/new"
        className="relative flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 px-5 py-4 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5">
          <Target className="h-5 w-5 text-white/40" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Start with a goal</p>
          <p className="text-xs text-white/50">Choose a goal, then break it into tasks</p>
        </div>
        <span className="absolute right-5 top-1/2 hidden -translate-y-1/2 items-center gap-1 text-xs font-medium text-sky-300 sm:flex">
          Choose your goal <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </Link>
    );
  }

  const progress = summary?.progress;
  const percent = progress
    ? progress.percent
    : goal.taskCount
      ? Math.round((goal.doneCount / goal.taskCount) * 100)
      : 0;

  return (
    <div className="relative flex items-center justify-center gap-5 rounded-xl border border-white/10 bg-white/5 px-5 py-4">
      <GoalRing percent={percent} size={76} />

      <div className="min-w-0 text-center">
        <div className="mb-1 flex items-center justify-center gap-2">
          <Trophy className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-white/40">
            Goal in focus
          </span>
        </div>
        <Link
          to="/goals/$goalId"
          params={{ goalId: String(goal.id) }}
          className="block truncate text-lg font-bold text-white hover:text-sky-200"
        >
          {goal.title}
        </Link>

        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-white/55">
          {goal.targetDate && (
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3 w-3" />
              due {format(goal.targetDate, "MMM d")}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {progress
              ? `${progress.tasks.done}/${progress.tasks.total}`
              : `${goal.doneCount}/${goal.taskCount}`}{" "}
            tasks
          </span>
          {progress && progress.todos.total > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              {progress.todos.done}/{progress.todos.total} checklist
            </span>
          )}
          {progress && progress.habits.count > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-fuchsia-400" />
              {Math.round(progress.habits.ratio * 100)}% habits this week
            </span>
          )}
          {summary?.next && (
            <span className="flex items-center gap-1 text-sky-300">
              <ArrowRight className="h-3 w-3" /> Next: {summary.next.label}
            </span>
          )}
        </div>
      </div>

      <Link
        to="/goals"
        className="absolute right-5 top-4 flex items-center gap-1 text-xs font-medium text-sky-300 transition-colors hover:text-sky-200"
      >
        View all <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
