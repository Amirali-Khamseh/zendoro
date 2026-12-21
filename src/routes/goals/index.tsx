import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Inbox, Plus, Target } from "lucide-react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAuthenticated } from "@/lib/authVerification";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getJourneyState } from "@/lib/journey";
import { useGoalStore } from "@/zustand/goalStore";
import type { Goal } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";
import { GoalCard } from "@/componenets/Goals/GoalCard";
import { DeleteGoalDialog } from "@/componenets/Goals/DeleteGoalDialog";
import { JourneyTimeline } from "@/componenets/Journey/JourneyTimeline";

export const Route = createFileRoute("/goals/")({
  component: GoalsPage,
  beforeLoad: async () => {
    if (!isAuthenticated()) {
      throw redirect({ to: "/login" });
    }
  },
});

const byPosition = (a: Goal, b: Goal) => a.position - b.position || a.id - b.id;

function NewGoalButton({ label = "New goal" }: { label?: string }) {
  return (
    <Button asChild className="bg-sky-500 text-white hover:bg-sky-400">
      <Link to="/goals/new">
        <Plus className="mr-1.5 h-4 w-4" />
        {label}
      </Link>
    </Button>
  );
}

function StartHere() {
  const journey = useMemo(() => getJourneyState(null), []);
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm md:p-8">
      <div className="mx-auto max-w-2xl text-center">
        <Target className="mx-auto mb-3 h-9 w-9 text-sky-300" />
        <h2 className="text-2xl font-bold text-white md:text-3xl">Start with a goal</h2>
        <p className="mt-2 text-sm text-white/60 md:text-base">
          Everything in Zendoro hangs off a goal. Break it into tasks, plan each one, then focus
          and watch the goal fill up.
        </p>
      </div>
      <JourneyTimeline steps={journey.steps} className="my-8" />
      <div className="flex justify-center">
        <NewGoalButton label="Choose your goal" />
      </div>
    </section>
  );
}

function GoalsPage() {
  useDocumentTitle("Goals");

  const { goals, fetchGoals, updateGoal, isLoading, hasInitialized, error } = useGoalStore();
  const trees = useGoalTreeStore((s) => s.trees);
  const treeLoading = useGoalTreeStore((s) => s.loading);
  const loadErrors = useGoalTreeStore((s) => s.loadErrors);
  const fetchTree = useGoalTreeStore((s) => s.fetchTree);

  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  // Load each visible goal's tree once, for its progress and next step. A
  // goal whose tree failed to load keeps its count-based progress.
  useEffect(() => {
    for (const g of goals) {
      if (g.status === "archived" || trees[g.id] || treeLoading[g.id] || loadErrors[g.id]) continue;
      fetchTree(g.id);
    }
  }, [goals, trees, treeLoading, loadErrors, fetchTree]);

  const { active, archived, general } = useMemo(() => {
    const own = goals.filter((g) => !g.isGeneral).sort(byPosition);
    return {
      active: own.filter((g) => g.status !== "archived"),
      archived: own.filter((g) => g.status === "archived"),
      general: goals.find((g) => g.isGeneral && g.taskCount > 0) ?? null,
    };
  }, [goals]);

  const toggleArchive = (goal: Goal) =>
    updateGoal(goal.id, { status: goal.status === "archived" ? "active" : "archived" }).catch(
      () => undefined,
    );

  if (!hasInitialized && isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-10 w-48 bg-white/10" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  const hasOwnGoals = active.length + archived.length > 0;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      {hasOwnGoals && (
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white md:text-3xl">Your goals</h1>
            <p className="mt-1 text-sm text-white/60">
              Pick a goal to work on, or start a new one.
            </p>
          </div>
          <NewGoalButton />
        </header>
      )}

      {error && (
        <p className="mb-4 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {!hasOwnGoals && <StartHere />}

      {active.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {active.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onArchiveToggle={toggleArchive}
              onDelete={setDeleting}
            />
          ))}
        </div>
      )}

      {general && (
        <Link
          to="/goals/$goalId"
          params={{ goalId: String(general.id) }}
          className="mt-6 flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-3 text-sm transition-colors hover:border-white/25 hover:bg-white/[0.06]"
        >
          <Inbox className="h-4 w-4 shrink-0 text-white/50" />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-white">General</span>
            <span className="ml-2 text-white/50">
              {general.taskCount} {general.taskCount === 1 ? "task" : "tasks"} not filed under a goal yet
            </span>
          </span>
        </Link>
      )}

      {archived.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="flex items-center gap-1.5 text-sm font-medium text-white/60 hover:text-white"
            aria-expanded={showArchived}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showArchived ? "" : "-rotate-90"}`}
            />
            Archived ({archived.length})
          </button>
          {showArchived && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {archived.map((goal) => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  onArchiveToggle={toggleArchive}
                  onDelete={setDeleting}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <DeleteGoalDialog goal={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
    </div>
  );
}
