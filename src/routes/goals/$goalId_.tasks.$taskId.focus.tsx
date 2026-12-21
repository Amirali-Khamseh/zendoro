import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ListChecks, Timer as TimerIcon } from "lucide-react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { isAuthenticated } from "@/lib/authVerification";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Timer } from "@/componenets/Timer/Timer";
import { ModeSelection } from "@/componenets/ModeSelection";
import { StatusHeader } from "@/componenets/StatusHeader";
import { TaskChecklist } from "@/componenets/GoalWorkspace/TaskChecklist";
import { goalColor } from "@/componenets/Goals/goalColors";
import { useModeStore } from "@/zustand/modeStore";
import type { ZendoroModeType } from "@/zustand/modeStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";

export const Route = createFileRoute("/goals/$goalId_/tasks/$taskId/focus")({
  component: FocusMode,
  beforeLoad: async () => {
    if (!isAuthenticated()) {
      throw redirect({ to: "/login" });
    }
  },
});

const DEFAULT_FOCUS_MS = 25 * 60 * 1000;

/** A distraction-free Pomodoro for one task, with its checklist beside the timer. */
function FocusMode() {
  const { goalId: rawGoalId, taskId: rawTaskId } = Route.useParams();
  const goalId = Number(rawGoalId);
  const taskId = Number(rawTaskId);

  const tree = useGoalTreeStore((s) => s.trees[goalId]);
  const loadError = useGoalTreeStore((s) => s.loadErrors[goalId]);
  const fetchTree = useGoalTreeStore((s) => s.fetchTree);
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const task = tree?.tasks.find((t) => t.id === taskId);

  const { currentMode, fetchAvailableModes } = useModeStore() as {
    currentMode: ZendoroModeType | null;
    fetchAvailableModes: () => void;
  };
  const [timerKey, setTimerKey] = useState(0);

  useDocumentTitle(task ? `Focus: ${task.title}` : "Focus");

  useEffect(() => {
    if (Number.isInteger(goalId) && goalId > 0 && !tree) fetchTree(goalId);
  }, [goalId, tree, fetchTree]);

  useEffect(() => {
    if (!currentMode) fetchAvailableModes();
  }, [currentMode, fetchAvailableModes]);

  // A new mode starts the timer over with its own lengths.
  useEffect(() => {
    setTimerKey((k) => k + 1);
  }, [currentMode]);

  const backLink = (
    <Link
      to="/goals/$goalId"
      params={{ goalId: rawGoalId }}
      search={task ? { task: task.id } : {}}
      className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white"
    >
      <ArrowLeft className="h-4 w-4" /> {tree ? `Back to ${tree.title}` : "Back to goal"}
    </Link>
  );

  let body: React.ReactNode;
  if (tree && !task) {
    body = <p className="text-center text-white/70">This task isn't in this goal anymore.</p>;
  } else if (!tree && loadError) {
    body = (
      <p className="text-center text-white/70">
        {loadError === "not-found" ? "This goal doesn't exist or isn't yours." : loadError}
      </p>
    );
  } else if (!tree || !task) {
    body = (
      <div className="mx-auto max-w-md space-y-4">
        <Skeleton className="h-8 w-2/3 bg-white/10" />
        <Skeleton className="h-48 bg-white/10" />
      </div>
    );
  } else {
    const done = task.status === "Done";
    body = (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col items-center gap-4">
          <div className="min-w-0 max-w-full text-center">
            <p className="mb-1 flex items-center justify-center gap-1.5 text-xs uppercase tracking-wider text-white/45">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: goalColor(tree) }} />
              {tree.title}
            </p>
            <h1 className="text-2xl font-bold text-white md:text-3xl">{task.title}</h1>
          </div>
          <ModeSelection />
          <Timer
            key={timerKey}
            initialTime={currentMode?.focusTime || DEFAULT_FOCUS_MS}
            goalId={goalId}
            taskId={task.id}
          />
          <StatusHeader />
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
              <ListChecks className="h-4 w-4 text-white/40" /> Checklist
            </h2>
            <TaskChecklist task={task} compact />
          </section>

          <section className="rounded-xl border border-white/10 bg-white/5 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
              <TimerIcon className="h-4 w-4 text-white/40" /> On this task
            </h2>
            <p className="text-sm text-white">
              {task.focus.sessions} {task.focus.sessions === 1 ? "session" : "sessions"} · {task.focus.minutes} min
              {task.estimatedPomodoros ? (
                <span className="text-white/45"> of {task.estimatedPomodoros} planned</span>
              ) : null}
            </p>
            <p className="mt-1 text-xs text-white/40">
              A session counts when the timer runs out. Skipping saves the time without counting it.
            </p>
          </section>

          <Button
            type="button"
            variant="outline"
            disabled={done}
            onClick={() => updateTask(goalId, task.id, { status: "Done" })}
            className="w-full border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20 hover:text-emerald-100"
          >
            <CheckCircle2 className="mr-1.5 h-4 w-4" />
            {done ? "Task done" : "Mark task done"}
          </Button>
        </aside>
      </div>
    );
  }

  return (
    // Covers the sidebar too: focus mode is the only thing on screen.
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#00091d]">
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        <div className="mb-6">{backLink}</div>
        {body}
      </div>
    </div>
  );
}
