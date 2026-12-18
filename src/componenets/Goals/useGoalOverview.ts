import { useMemo } from "react";
import { computeGoalProgress } from "@/lib/goalProgress";
import { getJourneyState } from "@/lib/journey";
import type { Goal } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";

/** Progress and the next journey step for a goal, from its tree once loaded. */
export function useGoalOverview(goal: Goal) {
  const tree = useGoalTreeStore((s) => s.trees[goal.id]);
  return useMemo(() => {
    if (!tree) {
      return {
        loaded: false,
        percent: goal.taskCount ? Math.round((goal.doneCount / goal.taskCount) * 100) : 0,
        tasks: { done: goal.doneCount, total: goal.taskCount },
        next: null,
      };
    }
    const progress = computeGoalProgress(tree);
    const journey = getJourneyState(tree);
    return {
      loaded: true,
      percent: progress.percent,
      tasks: { done: progress.tasks.done, total: progress.tasks.total },
      next: journey.steps.find((s) => s.id === journey.current) ?? null,
    };
  }, [tree, goal.taskCount, goal.doneCount]);
}
