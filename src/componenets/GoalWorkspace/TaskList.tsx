import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ListPlus, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { isTaskPlanned } from "@/lib/journey";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask } from "@/zustand/goalTreeStore";
import { fieldClass } from "@/componenets/Goals/GoalForm";
import { TaskBadges } from "./TaskBadges";
import { TaskMenu } from "./TaskMenu";
import { STATUS_META } from "./taskStyles";

export type TaskListAction = "focus-add" | "highlight-unplanned";

interface TaskListProps {
  goalId: number;
  tasks: GoalTask[];
  /**
   * A one-off request from the journey timeline: focus the add field
   * ("Break it into tasks") or point out tasks without a plan ("Plan each
   * task"). `onActionDone` is called once it's handled.
   */
  action?: TaskListAction | null;
  onActionDone?: () => void;
  onDelete: (task: GoalTask) => void;
}

function TaskTitle({ task }: { task: GoalTask }) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(task.title);

  const save = () => {
    const title = value.trim();
    setEditing(false);
    if (!title || title === task.title || containsDangerousInput(title)) {
      setValue(task.title);
      return;
    }
    updateTask(task.goalId, task.id, { title });
  };

  if (editing) {
    return (
      <Input
        autoFocus
        value={value}
        maxLength={200}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") {
            setValue(task.title);
            setEditing(false);
          }
        }}
        className={cn(fieldClass, "h-8 text-sm")}
        aria-label="Task title"
      />
    );
  }

  const closed = task.status === "Done" || task.status === "Kill";
  return (
    <button
      type="button"
      onClick={() => {
        setValue(task.title);
        setEditing(true);
      }}
      title="Click to rename"
      className={cn(
        "block max-w-full truncate text-left text-sm font-medium",
        closed ? "text-white/40 line-through" : "text-white",
      )}
    >
      {task.title}
    </button>
  );
}

function TaskRow({
  task,
  highlight,
  onDelete,
}: {
  task: GoalTask;
  highlight: boolean;
  onDelete: (task: GoalTask) => void;
}) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  const status = STATUS_META[task.status];
  const StatusIcon = status.icon;

  return (
    <li
      ref={setNodeRef}
      id={`task-${task.id}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 transition-colors",
        isDragging && "relative z-10 border-white/25 bg-[#0b1324] shadow-lg",
        highlight && "border-amber-300/50 bg-amber-300/[0.06]",
      )}
    >
      <button
        type="button"
        className="flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-white/25 hover:text-white/60 active:cursor-grabbing"
        aria-label={`Reorder ${task.title}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Checkbox
        checked={task.status === "Done"}
        onCheckedChange={(checked) =>
          updateTask(task.goalId, task.id, { status: checked ? "Done" : "TODO" })
        }
        aria-label={task.status === "Done" ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
        className="border-white/30 data-[state=checked]:border-emerald-400 data-[state=checked]:bg-emerald-500"
      />
      <div className="min-w-0 flex-1">
        <TaskTitle task={task} />
        <TaskBadges task={task} className="mt-0.5" />
      </div>
      <span
        className={cn(
          "hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium sm:flex",
          status.pill,
          status.text,
        )}
      >
        <StatusIcon className="h-3 w-3" />
        {status.label}
      </span>
      <TaskMenu task={task} onDelete={onDelete} />
    </li>
  );
}

/** The goal's tasks in order: add, check off, rename, reorder by dragging. */
export function TaskList({ goalId, tasks, action, onActionDone, onDelete }: TaskListProps) {
  const addTask = useGoalTreeStore((s) => s.addTask);
  const reorderTasks = useGoalTreeStore((s) => s.reorderTasks);
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [highlighting, setHighlighting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!action) return;
    if (action === "focus-add") {
      inputRef.current?.focus();
    } else {
      setHighlighting(true);
      const first = tasks.find(
        (t) => (t.status === "TODO" || t.status === "In Progress") && !isTaskPlanned(t),
      );
      document
        .getElementById(first ? `task-${first.id}` : "")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    onActionDone?.();
    // Runs once per request; the task list changing doesn't repeat it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  useEffect(() => {
    if (!highlighting) return;
    const timer = window.setTimeout(() => setHighlighting(false), 4000);
    return () => window.clearTimeout(timer);
  }, [highlighting]);

  const unsafe = title.length > 0 && containsDangerousInput(title);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value || unsafe || adding) return;
    setAdding(true);
    try {
      await addTask(goalId, { title: value });
      setTitle("");
    } catch {
      // The store shows the error; keep the text so it can be retried.
    } finally {
      setAdding(false);
      inputRef.current?.focus();
    }
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = tasks.map((t) => t.id);
    const from = ids.indexOf(Number(active.id));
    const to = ids.indexOf(Number(over.id));
    if (from < 0 || to < 0) return;
    reorderTasks(goalId, arrayMove(ids, from, to));
  };

  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="flex gap-2">
        <Input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task, then press Enter"
          maxLength={200}
          // A goal with no tasks is on "Break it into tasks": start typing.
          autoFocus={tasks.length === 0}
          aria-label="New task title"
          className={cn(fieldClass, "h-10")}
        />
        <Button
          type="submit"
          disabled={!title.trim() || unsafe || adding}
          className="h-10 shrink-0 bg-sky-500 text-white hover:bg-sky-400"
        >
          <Plus className="h-4 w-4 sm:mr-1" />
          <span className="hidden sm:inline">Add</span>
        </Button>
      </form>
      {unsafe && <p className="text-xs text-red-300">Remove HTML or script-like text.</p>}

      {tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 px-4 py-10 text-center">
          <ListPlus className="mx-auto mb-2 h-8 w-8 text-white/25" />
          <p className="text-sm font-medium text-white">Break your goal into tasks</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-white/50">
            List the pieces of work that get you there. Small, concrete tasks are easier to plan
            and finish.
          </p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onDelete={onDelete}
                  highlight={
                    highlighting &&
                    (task.status === "TODO" || task.status === "In Progress") &&
                    !isTaskPlanned(task)
                  }
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
