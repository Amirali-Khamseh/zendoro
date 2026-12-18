import { createContext, useContext } from "react";
import type { GoalTask } from "@/zustand/goalTreeStore";

/** What the tree's cards can do. Given by the canvas so the layout stays pure data. */
export type TreeActions = {
  openTask: (task: GoalTask) => void;
  toggleTask: (taskId: number) => void;
  editGoal: () => void;
  /** Called after a task is added from the tree, so the view can follow it. */
  onTaskAdded: (task: GoalTask) => void;
  /** The task whose panel is open, highlighted in the tree. */
  openTaskId: number | null;
};

export const TreeActionsContext = createContext<TreeActions | null>(null);

export function useTreeActions(): TreeActions {
  const actions = useContext(TreeActionsContext);
  if (!actions) throw new Error("Tree cards must render inside the goal tree canvas.");
  return actions;
}
