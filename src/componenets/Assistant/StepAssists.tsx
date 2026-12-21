import { useState } from "react";
import { Input } from "@/components/ui/input";
import { aiApi, aiErrorMessage, type Organization, type TaskDraft, type TaskPlan } from "@/lib/aiApi";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { AssistButton, AssistError, DraftCard, Thinking, Tip } from "./AssistParts";
import { TaskDraftList } from "./TaskDraftList";
import { PlanCard } from "./PlanCard";
import { ChangeList } from "./ChangeList";
import { changeToPatch, draftToTaskInput, planToInput } from "./drafts";

// The assistant at each step of the journey: break the goal into tasks (the
// Tasks tab), plan one task (the task panel), organize the week (This week).

function useAsk<T>(request: () => Promise<T>) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<{ value: T; round: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      const value = await request();
      setResult((r) => ({ value, round: (r?.round ?? 0) + 1 }));
    } catch (e) {
      setError(aiErrorMessage(e));
    } finally {
      setAsking(false);
    }
  };
  return { asking, result, error, ask, close: () => setResult(null) };
}

function NoteField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Input
      value={value}
      maxLength={300}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label="A note for the assistant (optional)"
      className={cn(fieldClass, "h-9 min-w-0 flex-1 text-base md:text-sm")}
    />
  );
}

/**
 * Step 2: suggested tasks for the goal. With no tasks yet it's the Tasks
 * tab's starting point; after that, a "Suggest more tasks" button.
 */
export function BreakdownAssist({ goalId, hasTasks }: { goalId: number; hasTasks: boolean }) {
  const addTasks = useGoalTreeStore((s) => s.addTasks);
  const [note, setNote] = useState("");
  const [added, setAdded] = useState<number | null>(null);
  const { asking, result, error, ask, close } = useAsk(() => aiApi.breakdown(goalId, note.trim()));
  const unsafe = containsDangerousInput(note);

  const accept = async (drafts: TaskDraft[]) => {
    await addTasks(goalId, drafts.map(draftToTaskInput));
    setAdded(drafts.length);
    close();
  };

  if (result) {
    return (
      <DraftCard title={hasTasks ? "More tasks to consider" : "Suggested tasks"}>
        <TaskDraftList
          key={result.round}
          drafts={result.value.tasks}
          onAccept={accept}
          onDismiss={close}
        />
        <Tip>{result.value.tip}</Tip>
      </DraftCard>
    );
  }

  const controls = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <NoteField
        value={note}
        onChange={setNote}
        placeholder={hasTasks ? "What's missing? (optional)" : "Anything it should know? e.g. I have 5 hours a week"}
      />
      <AssistButton onClick={ask} loading={asking} disabled={unsafe} className="shrink-0">
        {hasTasks ? "Suggest more tasks" : "Suggest tasks"}
      </AssistButton>
    </div>
  );

  return (
    <div
      className={cn(
        "space-y-3",
        !hasTasks && "rounded-xl border border-dashed border-violet-400/25 bg-violet-500/[0.04] px-4 py-6",
      )}
    >
      {!hasTasks && (
        <div className="text-center">
          <p className="text-sm font-medium text-white">Break your goal into tasks</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-white/50">
            Add them yourself above, or let the assistant draft them from your goal. You review every
            task before it's added.
          </p>
        </div>
      )}
      {added != null && (
        <p role="status" className="text-xs text-emerald-300">
          Added {added} {added === 1 ? "task" : "tasks"}. Open one to plan it.
        </p>
      )}
      {controls}
      {unsafe && <p className="text-xs text-red-300">Remove HTML or script-like text.</p>}
      {asking && <Thinking label="Breaking your goal into tasks…" />}
      {error && <AssistError message={error} onRetry={ask} />}
    </div>
  );
}

/** Step 3: a plan for one task, in its panel. */
export function PlanAssist({ task }: { task: GoalTask }) {
  const applyPlan = useGoalTreeStore((s) => s.applyPlan);
  const [applied, setApplied] = useState(false);
  const { asking, result, error, ask, close } = useAsk(() => aiApi.planTask(task.id));

  if (task.status === "Done" || task.status === "Kill") return null;

  const accept = async (plan: TaskPlan, pick: Parameters<typeof planToInput>[2]) => {
    await applyPlan(task.goalId, task.id, planToInput(task, plan, pick));
    setApplied(true);
    close();
  };

  if (result) {
    const { plan } = result.value;
    const empty =
      !plan.todos.length && plan.estimatedPomodoros == null && !plan.dueDate && !plan.habitDays.length;
    return (
      <DraftCard title="Suggested plan">
        {empty ? (
          <>
            <p className="text-sm text-white/70">This task already looks well planned.</p>
            <Tip>{plan.tip}</Tip>
          </>
        ) : (
          <PlanCard
            key={result.round}
            task={task}
            plan={plan}
            onAccept={(pick) => accept(plan, pick)}
            onDismiss={close}
          />
        )}
        {empty && (
          <button type="button" onClick={close} className="text-xs text-white/50 hover:text-white">
            Close
          </button>
        )}
      </DraftCard>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <AssistButton onClick={ask} loading={asking}>
          Plan this task
        </AssistButton>
        {!asking && (
          <span className="text-xs text-white/45">
            {applied ? "Plan applied. Ask again any time." : "Checklist steps, an estimate and a deadline, for you to review."}
          </span>
        )}
        {asking && <Thinking label="Planning…" />}
      </div>
      {error && <AssistError message={error} onRetry={ask} />}
    </div>
  );
}

/** Steps 4 and 5: what to do today, and changes that would help this week. */
export function OrganizeAssist({
  goalId,
  tasks,
  onOpen,
}: {
  goalId: number;
  tasks: GoalTask[];
  onOpen: (task: GoalTask) => void;
}) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const { asking, result, error, ask, close } = useAsk<Organization>(() => aiApi.organize(goalId));
  const [applied, setApplied] = useState(false);
  const openTasks = tasks.filter((t) => t.status === "TODO" || t.status === "In Progress");

  const accept = async (changes: Organization["changes"]) => {
    for (const change of changes) {
      const task = tasks.find((t) => t.id === change.taskId);
      await updateTask(goalId, change.taskId, changeToPatch(change, task));
    }
    setApplied(true);
  };

  return (
    <div className="space-y-3">
      {!result && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <AssistButton onClick={ask} loading={asking} disabled={!openTasks.length}>
            Organize my week
          </AssistButton>
          {asking ? (
            <Thinking label="Looking at your deadlines and habits…" />
          ) : (
            <span className="text-xs text-white/45">
              {openTasks.length
                ? "What to do today, and which deadlines or priorities to adjust."
                : "Add or reopen a task to get suggestions."}
            </span>
          )}
        </div>
      )}
      {error && <AssistError message={error} onRetry={ask} />}

      {result && (
        <DraftCard title="Your week">
          {result.value.summary && <p className="text-sm text-white/85">{result.value.summary}</p>}
          {result.value.focusToday.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] uppercase tracking-wider text-white/40">Today</p>
              <ol className="space-y-1.5">
                {result.value.focusToday.map((pick, i) => {
                  const task = tasks.find((t) => t.id === pick.taskId);
                  return (
                    <li key={pick.taskId} className="flex items-start gap-2 text-sm">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-[11px] font-semibold text-sky-200">
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        {task ? (
                          <button
                            type="button"
                            onClick={() => onOpen(task)}
                            className="text-left font-medium text-white hover:underline"
                          >
                            {pick.taskTitle}
                          </button>
                        ) : (
                          <span className="font-medium text-white/60">{pick.taskTitle}</span>
                        )}
                        {pick.reason && <span className="block text-xs text-white/50">{pick.reason}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          {result.value.changes.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] uppercase tracking-wider text-white/40">Suggested changes</p>
              {applied ? (
                <p className="text-xs text-white/45">Changes applied.</p>
              ) : (
                <ChangeList
                  key={result.round}
                  changes={result.value.changes}
                  tasks={tasks}
                  onAccept={accept}
                  onOpenTask={onOpen}
                />
              )}
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setApplied(false);
                ask();
              }}
              disabled={asking}
              className="text-xs text-white/50 hover:text-white"
            >
              {asking ? "Thinking…" : "Ask again"}
            </button>
            <button
              type="button"
              onClick={() => {
                setApplied(false);
                close();
              }}
              className="text-xs text-white/50 hover:text-white"
            >
              Close
            </button>
          </div>
        </DraftCard>
      )}
    </div>
  );
}
