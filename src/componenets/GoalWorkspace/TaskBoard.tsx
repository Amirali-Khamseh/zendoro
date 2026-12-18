import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import {
  TASK_STATUSES,
  useGoalTreeStore,
  type GoalTask,
  type TaskStatus,
} from "@/zustand/goalTreeStore";
import { TaskBadges } from "./TaskBadges";
import { TaskMenu } from "./TaskMenu";
import { STATUS_META } from "./taskStyles";

interface TaskBoardProps {
  tasks: GoalTask[];
  onDelete: (task: GoalTask) => void;
  onOpen: (task: GoalTask) => void;
}

function Card({
  task,
  onDelete,
  onOpen,
  overlay,
}: {
  task: GoalTask;
  onDelete: (task: GoalTask) => void;
  onOpen?: (task: GoalTask) => void;
  overlay?: boolean;
}) {
  return (
    <div
      onClick={() => onOpen?.(task)}
      className={cn(
        "rounded-lg border border-white/10 bg-[#0b1324]/90 p-2.5 transition-colors hover:border-white/20",
        overlay && "rotate-1 border-white/25 shadow-xl",
      )}
    >
      <div className="flex items-start gap-1">
        <p
          className={cn(
            "min-w-0 flex-1 text-sm font-medium",
            task.status === "Kill" ? "text-white/40 line-through" : "text-white",
          )}
        >
          {task.title}
        </p>
        {!overlay && (
          // The menu's own clicks shouldn't also open the task.
          <span onClick={(e) => e.stopPropagation()}>
            <TaskMenu task={task} onDelete={onDelete} />
          </span>
        )}
      </div>
      <TaskBadges task={task} className="mt-1" />
    </div>
  );
}

function DraggableCard({
  task,
  onDelete,
  onOpen,
}: {
  task: GoalTask;
  onDelete: (task: GoalTask) => void;
  onOpen: (task: GoalTask) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0 : 1,
        touchAction: "none",
      }}
      className="cursor-grab active:cursor-grabbing"
      {...attributes}
      {...listeners}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !isDragging) onOpen(task);
        listeners?.onKeyDown?.(e);
      }}
      aria-label={`${task.title}, ${STATUS_META[task.status].label}. Press Enter to open, Space to drag to another status.`}
    >
      <Card task={task} onDelete={onDelete} onOpen={onOpen} />
    </div>
  );
}

function Column({ status, count, children }: { status: TaskStatus; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = STATUS_META[status];
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-white/[0.03] transition-shadow",
        meta.column.border,
        isOver && `ring-2 ring-inset ${meta.column.ring}`,
      )}
    >
      <div className={cn("flex items-center justify-between px-3 py-2.5", meta.column.header)}>
        <span className={cn("text-xs font-semibold uppercase tracking-wider", meta.text)}>
          {meta.label}
        </span>
        <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full bg-white/10 px-1 text-[11px] font-bold", meta.text)}>
          {count}
        </span>
      </div>
      <div className="flex min-h-[90px] flex-col gap-2 p-2">{children}</div>
    </div>
  );
}

/** The goal's tasks by status. Dragging a card to a column sets its status. */
export function TaskBoard({ tasks, onDelete, onOpen }: TaskBoardProps) {
  const updateTask = useGoalTreeStore((s) => s.updateTask);
  const [activeId, setActiveId] = useState<number | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    // Space picks a card up; Enter is left for opening it.
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const active = activeId ? tasks.find((t) => t.id === activeId) : null;

  const handleDragStart = ({ active }: DragStartEvent) => setActiveId(Number(active.id));
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const task = tasks.find((t) => t.id === Number(active.id));
    const status = over.id as TaskStatus;
    if (task && task.status !== status) updateTask(task.goalId, task.id, { status });
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((status) => {
          const inColumn = tasks.filter((t) => t.status === status);
          return (
            <Column key={status} status={status} count={inColumn.length}>
              {inColumn.map((task) => (
                <DraggableCard key={task.id} task={task} onDelete={onDelete} onOpen={onOpen} />
              ))}
            </Column>
          );
        })}
      </div>
      <DragOverlay>{active ? <Card task={active} onDelete={onDelete} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
