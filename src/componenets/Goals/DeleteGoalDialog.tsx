import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { useGoalStore, type Goal } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";

interface DeleteGoalDialogProps {
  goal: Pick<Goal, "id" | "title" | "taskCount"> | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}

/**
 * Confirms deleting a goal. A goal with tasks offers to keep them (they move
 * to General) or delete them with it.
 */
export function DeleteGoalDialog({ goal, onOpenChange, onDeleted }: DeleteGoalDialogProps) {
  const deleteGoal = useGoalStore((s) => s.deleteGoal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (withTasks: boolean) => {
    if (!goal) return;
    setBusy(true);
    setError(null);
    try {
      await deleteGoal(goal.id, { withTasks });
      const trees = useGoalTreeStore.getState();
      trees.removeTree(goal.id);
      // Kept tasks moved to General: drop its cached tree so it reloads.
      const general = useGoalStore.getState().goals.find((g) => g.isGeneral);
      if (!withTasks && general) trees.removeTree(general.id);
      onOpenChange(false);
      onDeleted?.();
    } catch (e) {
      setError(errorMessage(e, "Couldn't delete the goal. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const tasks = goal?.taskCount ?? 0;

  return (
    <AlertDialog
      open={Boolean(goal)}
      onOpenChange={(open) => {
        if (!open) setError(null);
        onOpenChange(open);
      }}
    >
      <AlertDialogContent className="border-white/10 bg-[#0b1324] text-white">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{goal?.title}"?</AlertDialogTitle>
          <AlertDialogDescription className="text-white/60">
            {tasks > 0
              ? `It has ${tasks} ${tasks === 1 ? "task" : "tasks"}. Keep them in your General goal, or delete them with it, including their checklists, habits and reminders.`
              : "The goal has no tasks, so nothing else is deleted."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel
            disabled={busy}
            className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
          >
            Cancel
          </AlertDialogCancel>
          {tasks > 0 && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => run(false)}
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              Keep tasks
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => run(true)}
            className="bg-red-500/90 text-white hover:bg-red-500"
          >
            {tasks > 0 ? "Delete tasks too" : "Delete goal"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
