import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAuthenticated } from "@/lib/authVerification";
import { getJourneyState } from "@/lib/journey";
import { useGoalStore } from "@/zustand/goalStore";
import { GoalForm } from "@/componenets/Goals/GoalForm";
import { JourneyTimeline } from "@/componenets/Journey/JourneyTimeline";

export const Route = createFileRoute("/goals/new")({
  component: NewGoalPage,
  beforeLoad: async () => {
    if (!isAuthenticated()) {
      throw redirect({ to: "/login" });
    }
  },
});

const EXAMPLES = ["Run a half marathon", "Pass the German B1 exam", "Launch my portfolio site"];

function NewGoalPage() {
  useDocumentTitle("New goal");
  const navigate = useNavigate();
  const addGoal = useGoalStore((s) => s.addGoal);
  const journey = useMemo(() => getJourneyState(null), []);

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <Link
        to="/goals"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> All goals
      </Link>

      <JourneyTimeline steps={journey.steps} className="mb-8 hidden md:block" />

      <section className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm md:p-7">
        <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
          Step 1 of 5
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Choose your goal</h1>
        <p className="mb-6 mt-1 text-sm text-white/60">
          Name what you want and why it matters. Next you'll break it into tasks.
        </p>
        <GoalForm
          submitLabel="Create goal"
          examples={EXAMPLES}
          assist
          onCancel={() => navigate({ to: "/goals" })}
          onSubmit={async (input) => {
            const goal = await addGoal(input);
            navigate({
              to: "/goals/$goalId",
              params: { goalId: String(goal.id) },
              search: { tab: "tasks" },
            });
          }}
        />
      </section>
    </div>
  );
}
