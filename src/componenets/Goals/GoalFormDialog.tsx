import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useGoalStore, type GoalFields } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";
import { GoalForm } from "./GoalForm";

interface GoalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: GoalFields | null;
}

/** Edits a goal's own fields. New goals are made on /goals/new. */
export function GoalFormDialog({ open, onOpenChange, goal }: GoalFormDialogProps) {
  const updateGoal = useGoalStore((s) => s.updateGoal);
  const patchGoal = useGoalTreeStore((s) => s.patchGoal);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#0b1324] text-white sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit goal</DialogTitle>
        </DialogHeader>
        {/* Keyed so the form starts from the goal each time it opens. */}
        {open && goal && (
          <GoalForm
            key={goal.id}
            goal={goal}
            submitLabel="Save changes"
            assist={!goal.isGeneral}
            onCancel={() => onOpenChange(false)}
            onSubmit={async (input) => {
              const updated = await updateGoal(goal.id, input);
              patchGoal(goal.id, updated);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
