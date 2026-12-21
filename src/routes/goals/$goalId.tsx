import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Inbox,
  Kanban,
  ListTodo,
  Network,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { isAuthenticated } from "@/lib/authVerification";
import { computeGoalProgress } from "@/lib/goalProgress";
import { getJourneyState } from "@/lib/journey";
import type { JourneyStepId } from "@/lib/journey";
import { dueLabel, dueToneClass } from "@/lib/dueLabel";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useGoalStore } from "@/zustand/goalStore";
import { useGoalTreeStore } from "@/zustand/goalTreeStore";
import type { GoalTask, GoalTree } from "@/zustand/goalTreeStore";
import { GoalRing } from "@/componenets/Goals/GoalRing";
import { goalColor } from "@/componenets/Goals/goalColors";
import { GoalFormDialog } from "@/componenets/Goals/GoalFormDialog";
import { DeleteGoalDialog } from "@/componenets/Goals/DeleteGoalDialog";
import { JourneyTimeline } from "@/componenets/Journey/JourneyTimeline";
import { TaskList } from "@/componenets/GoalWorkspace/TaskList";
import type { TaskListAction } from "@/componenets/GoalWorkspace/TaskList";
import { TaskBoard } from "@/componenets/GoalWorkspace/TaskBoard";
import { GoalOutline } from "@/componenets/GoalWorkspace/GoalOutline";
import { TaskDrawer } from "@/componenets/GoalWorkspace/TaskDrawer";
import { ThisWeek } from "@/componenets/GoalWorkspace/ThisWeek";
import { BreakdownAssist } from "@/componenets/Assistant/StepAssists";
import { AssistantPanel } from "@/componenets/Assistant/AssistantPanel";
import { AssistButton } from "@/componenets/Assistant/AssistParts";

// The canvas library is large and phones don't use it: load it with the tab.
const GoalTreeCanvas = lazy(() =>
  import("@/componenets/GoalTree/GoalTreeCanvas").then((m) => ({ default: m.GoalTreeCanvas })),
);

type Tab = "tree" | "tasks" | "board" | "week";
const TABS: Tab[] = ["tree", "tasks", "board", "week"];

type WorkspaceSearch = {
  tab?: Tab;
  /** The task whose panel is open. */
  task?: number;
};

export const Route = createFileRoute("/goals/$goalId")({
  component: GoalWorkspace,
  validateSearch: (search: Record<string, unknown>): WorkspaceSearch => {
    const task = Number(search.task);
    return {
      tab: TABS.includes(search.tab as Tab) ? (search.tab as Tab) : undefined,
      task: Number.isInteger(task) && task > 0 ? task : undefined,
    };
  },
  beforeLoad: async () => {
    if (!isAuthenticated()) {
      throw redirect({ to: "/login" });
    }
  },
});

function Missing({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto max-w-xl p-6 text-center">
      <p className="text-lg font-semibold text-white">{message}</p>
      <div className="mt-4 flex justify-center gap-2">
        {onRetry && (
          <Button onClick={onRetry} className="bg-sky-500 text-white hover:bg-sky-400">
            Try again
          </Button>
        )}
        <Button asChild variant="ghost" className="text-white/70 hover:bg-white/10 hover:text-white">
          <Link to="/goals">Back to goals</Link>
        </Button>
      </div>
    </div>
  );
}

function SaveErrorNotice() {
  const saveError = useGoalTreeStore((s) => s.saveError);
  const clear = useGoalTreeStore((s) => s.clearSaveError);
  useEffect(() => {
    if (!saveError) return;
    const timer = window.setTimeout(clear, 6000);
    return () => window.clearTimeout(timer);
  }, [saveError, clear]);
  if (!saveError) return null;
  return (
    <div
      role="alert"
      className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200"
    >
      {saveError}
      <button type="button" onClick={clear} aria-label="Dismiss" className="text-red-200/70 hover:text-red-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function GoalHeader({
  tree,
  onEdit,
  onDelete,
  onStep,
}: {
  tree: GoalTree;
  onEdit: () => void;
  onDelete: () => void;
  onStep: (id: JourneyStepId) => void;
}) {
  const progress = useMemo(() => computeGoalProgress(tree), [tree]);
  const journey = useMemo(() => getJourneyState(tree), [tree]);
  const due = tree.targetDate ? dueLabel(tree.targetDate, new Date(), tree.status === "completed") : null;

  return (
    <header className="relative mb-5 overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm md:p-5">
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: goalColor(tree) }} aria-hidden />

      <div className="flex items-start gap-4">
        {tree.isGeneral ? (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white/5">
            <Inbox className="h-7 w-7 text-white/40" />
          </div>
        ) : (
          <GoalRing percent={progress.percent} size={64} stroke={6} />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h1 className="min-w-0 break-words text-xl font-bold text-white hyphens-auto md:text-2xl">{tree.title}</h1>
            {!tree.isGeneral && (
              <div className="flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onEdit}
                  className="h-8 w-8 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Edit goal"
                  title="Edit goal"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onDelete}
                  className="h-8 w-8 text-white/60 hover:bg-white/10 hover:text-red-300"
                  aria-label="Delete goal"
                  title="Delete goal"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {tree.isGeneral ? (
            <p className="mt-1 text-sm text-white/55">
              Tasks that aren't filed under a goal yet. Use a task's menu to move it into one of
              your goals.
            </p>
          ) : (
            <>
              {tree.why && <p className="mt-1 break-words text-sm text-white/60">{tree.why}</p>}
              {tree.description && (
                <p className="mt-1 break-words text-xs text-white/45">
                  <span className="text-white/60">Done looks like:</span> {tree.description}
                </p>
              )}
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50">
            {due && (
              <span className={cn("flex items-center gap-1", dueToneClass[due.tone])}>
                <CalendarDays className="h-3 w-3" />
                {due.text}
              </span>
            )}
            <span>
              {progress.tasks.done}/{progress.tasks.total} tasks done
            </span>
            {tree.status !== "active" && (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 capitalize",
                  tree.status === "completed"
                    ? "border-emerald-400/30 text-emerald-300"
                    : "border-white/15 text-white/50",
                )}
              >
                {tree.status}
              </span>
            )}
          </div>
        </div>
      </div>

      {!tree.isGeneral && (
        <JourneyTimeline
          steps={journey.steps}
          variant="compact"
          onStepClick={onStep}
          className="mt-4 border-t border-white/10 pt-3"
        />
      )}
    </header>
  );
}

function GoalWorkspace() {
  const { goalId: rawId } = Route.useParams();
  const goalId = Number(rawId);
  const validId = Number.isInteger(goalId) && goalId > 0;
  const { tab: tabParam, task: openTaskId } = Route.useSearch();
  const navigate = useNavigate();

  const tree = useGoalTreeStore((s) => s.trees[goalId]);
  const loadError = useGoalTreeStore((s) => s.loadErrors[goalId]);
  const fetchTree = useGoalTreeStore((s) => s.fetchTree);
  const deleteTask = useGoalTreeStore((s) => s.deleteTask);
  const goalsReady = useGoalStore((s) => s.hasInitialized);
  const fetchGoals = useGoalStore((s) => s.fetchGoals);

  const [editOpen, setEditOpen] = useState(false);
  const [deletingGoal, setDeletingGoal] = useState(false);
  const [deletingTask, setDeletingTask] = useState<GoalTask | null>(null);
  const [listAction, setListAction] = useState<TaskListAction | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  // The canvas needs room; phones get the same tree as an outline.
  const wide = useMediaQuery("(min-width: 768px)");

  // Without a tab in the link: the tree, or the task list for a goal with no
  // tasks yet. Chosen once per goal, so adding the first task doesn't switch tabs.
  const [defaultTab, setDefaultTab] = useState<{ goalId: number; tab: Tab } | null>(null);
  if (tree && defaultTab?.goalId !== goalId) {
    setDefaultTab({ goalId, tab: tree.tasks.length > 0 ? "tree" : "tasks" });
  }
  const tab: Tab = tabParam ?? (defaultTab?.goalId === goalId ? defaultTab.tab : "tree");

  useDocumentTitle(tree?.title ?? "Goal");

  // Always refresh on open: the cached tree may be from an earlier visit.
  useEffect(() => {
    if (validId) fetchTree(goalId);
  }, [validId, goalId, fetchTree]);

  // The task menu's "Move to goal" needs the goal list.
  useEffect(() => {
    if (!goalsReady) fetchGoals();
  }, [goalsReady, fetchGoals]);

  const setTab = (next: Tab) =>
    navigate({
      to: "/goals/$goalId",
      params: { goalId: rawId },
      search: { tab: next },
      replace: true,
    });

  const openTask = (task: GoalTask) =>
    navigate({
      to: "/goals/$goalId",
      params: { goalId: rawId },
      search: (prev) => ({ ...prev, task: task.id }),
    });
  const closeTask = () =>
    navigate({
      to: "/goals/$goalId",
      params: { goalId: rawId },
      search: (prev) => ({ ...prev, task: undefined }),
      replace: true,
    });

  const drawerTask = openTaskId ? tree?.tasks.find((t) => t.id === openTaskId) ?? null : null;

  // A task deleted or moved away while its panel was open: close the panel.
  useEffect(() => {
    if (openTaskId && tree && !tree.tasks.some((t) => t.id === openTaskId)) closeTask();
    // closeTask is rebuilt every render; the ids are what matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTaskId, tree]);

  const onStep = (id: JourneyStepId) => {
    if (id === "goal") setEditOpen(true);
    else if (id === "tasks") {
      setTab("tasks");
      setListAction("focus-add");
    } else if (id === "plan") {
      setTab("tasks");
      setListAction("highlight-unplanned");
    } else if (id === "focus") {
      // Open the task to work on next: one in progress, else the first to do.
      const next =
        tree?.tasks.find((t) => t.status === "In Progress") ??
        tree?.tasks.find((t) => t.status === "TODO");
      if (next) openTask(next);
      else setTab("tasks");
    }
    else setTab("tree");
  };

  if (!validId || loadError === "not-found") {
    return <Missing message="This goal doesn't exist or isn't yours." />;
  }
  if (!tree && loadError) {
    return <Missing message={loadError} onRetry={() => fetchTree(goalId)} />;
  }
  if (!tree) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-5 w-24 bg-white/10" />
        <Skeleton className="h-40 rounded-2xl bg-white/10" />
        <Skeleton className="h-9 w-72 bg-white/10" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 rounded-lg bg-white/10" />
        ))}
      </div>
    );
  }

  // On phones the four tabs share the full width (icons go on the narrowest
  // screens); from sm up they size to their labels.
  const tabClass =
    "gap-1.5 px-1.5 text-white/60 data-[state=active]:bg-white/15 data-[state=active]:text-white max-[359px]:[&>svg]:hidden sm:flex-none sm:px-3";

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <Link to="/goals" className="mb-3 inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> All goals
      </Link>

      <GoalHeader
        tree={tree}
        onEdit={() => setEditOpen(true)}
        onDelete={() => setDeletingGoal(true)}
        onStep={onStep}
      />

      <SaveErrorNotice />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <TabsList className="h-10 w-full border border-white/10 bg-white/5 sm:w-auto">
            <TabsTrigger value="tree" className={tabClass}>
              <Network className="h-4 w-4" /> Tree
            </TabsTrigger>
            <TabsTrigger value="tasks" className={tabClass}>
              <ListTodo className="h-4 w-4" /> Tasks
            </TabsTrigger>
            <TabsTrigger value="board" className={tabClass}>
              <Kanban className="h-4 w-4" /> Board
            </TabsTrigger>
            <TabsTrigger value="week" className={tabClass}>
              <CalendarRange className="h-4 w-4" /> <span className="hidden sm:inline">This</span> week
            </TabsTrigger>
          </TabsList>
          <AssistButton onClick={() => setAssistantOpen(true)} className="h-10">
            Assistant
          </AssistButton>
        </div>

        <TabsContent value="tree">
          {wide ? (
            <Suspense fallback={<Skeleton className="h-[min(72vh,760px)] min-h-[440px] rounded-xl bg-white/5" />}>
              <GoalTreeCanvas
                key={tree.id}
                tree={tree}
                openTaskId={drawerTask?.id ?? null}
                onOpen={openTask}
                onEditGoal={() => setEditOpen(true)}
              />
            </Suspense>
          ) : (
            <GoalOutline tree={tree} onOpen={openTask} />
          )}
        </TabsContent>
        <TabsContent value="tasks">
          <TaskList
            goalId={goalId}
            tasks={tree.tasks}
            action={listAction}
            onActionDone={() => setListAction(null)}
            onDelete={setDeletingTask}
            onOpen={openTask}
            emptyState={tree.isGeneral ? undefined : <BreakdownAssist goalId={goalId} hasTasks={false} />}
          />
          {!tree.isGeneral && tree.tasks.length > 0 && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <BreakdownAssist goalId={goalId} hasTasks />
            </div>
          )}
        </TabsContent>
        <TabsContent value="board">
          <TaskBoard tasks={tree.tasks} onDelete={setDeletingTask} onOpen={openTask} />
        </TabsContent>
        <TabsContent value="week">
          <ThisWeek tree={tree} onOpen={openTask} />
        </TabsContent>
      </Tabs>

      <TaskDrawer goal={tree} task={drawerTask} onClose={closeTask} onDelete={setDeletingTask} />

      <AssistantPanel
        tree={tree}
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        onOpenTask={(task) => {
          setAssistantOpen(false);
          openTask(task);
        }}
      />

      <GoalFormDialog open={editOpen} onOpenChange={setEditOpen} goal={tree} />

      <DeleteGoalDialog
        goal={deletingGoal ? { id: tree.id, title: tree.title, taskCount: tree.tasks.length } : null}
        onOpenChange={(open) => !open && setDeletingGoal(false)}
        onDeleted={() => navigate({ to: "/goals" })}
      />

      <AlertDialog open={Boolean(deletingTask)} onOpenChange={(open) => !open && setDeletingTask(null)}>
        <AlertDialogContent className="border-white/10 bg-[#0b1324] text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deletingTask?.title}"?</AlertDialogTitle>
            <AlertDialogDescription className="text-white/60">
              Its checklist, habit and reminders are deleted with it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500/90 text-white hover:bg-red-500"
              onClick={() => {
                if (deletingTask) deleteTask(goalId, deletingTask.id);
                setDeletingTask(null);
              }}
            >
              Delete task
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
