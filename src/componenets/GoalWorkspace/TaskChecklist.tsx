import { useState } from "react";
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
import { GripVertical, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask, type TaskTodo } from "@/zustand/goalTreeStore";
import { fieldClass } from "@/componenets/Goals/GoalForm";

function TodoRow({ task, todo, compact }: { task: GoalTask; todo: TaskTodo; compact?: boolean }) {
  const updateTodo = useGoalTreeStore((s) => s.updateTodo);
  const deleteTodo = useGoalTreeStore((s) => s.deleteTodo);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(todo.title);
  const saved = todo.id > 0;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: todo.id,
    disabled: !saved,
  });

  const save = () => {
    const title = value.trim();
    setEditing(false);
    if (!title || title === todo.title || containsDangerousInput(title)) {
      setValue(todo.title);
      return;
    }
    updateTodo(task.goalId, task.id, todo.id, { title });
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group flex items-center gap-2 rounded-md px-1 py-1",
        isDragging ? "relative z-10 bg-[#0b1324] shadow-lg" : "hover:bg-white/[0.04]",
        !saved && "opacity-60",
      )}
    >
      {!compact && (
        <button
          type="button"
          className="flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-white/20 hover:text-white/60 active:cursor-grabbing"
          aria-label={`Reorder ${todo.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      )}
      <Checkbox
        checked={todo.done}
        disabled={!saved}
        onCheckedChange={(checked) =>
          updateTodo(task.goalId, task.id, todo.id, { done: checked === true })
        }
        aria-label={todo.done ? `Mark ${todo.title} not done` : `Mark ${todo.title} done`}
        className="border-white/30 data-[state=checked]:border-emerald-400 data-[state=checked]:bg-emerald-500"
      />
      {editing ? (
        <Input
          autoFocus
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setValue(todo.title);
              setEditing(false);
            }
          }}
          className={cn(fieldClass, "h-7 text-base md:text-sm")}
          aria-label="Item title"
        />
      ) : (
        <button
          type="button"
          disabled={!saved}
          onClick={() => {
            setValue(todo.title);
            setEditing(true);
          }}
          title="Click to rename"
          className={cn(
            "min-w-0 flex-1 truncate text-left text-sm",
            todo.done ? "text-white/40 line-through" : "text-white/85",
          )}
        >
          {todo.title}
        </button>
      )}
      {!editing && (
        <button
          type="button"
          disabled={!saved}
          onClick={() => deleteTodo(task.goalId, task.id, todo.id)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-white/30 opacity-100 hover:bg-white/10 hover:text-red-300 pointer-fine:sm:opacity-0 pointer-fine:sm:group-hover:opacity-100 pointer-fine:sm:focus-visible:opacity-100"
          aria-label={`Delete ${todo.title}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </li>
  );
}

/**
 * A task's checklist: add, check off, rename, reorder and delete items.
 * Checking the last item marks the task done (the server applies that rule).
 */
export function TaskChecklist({
  task,
  compact,
  addOnBlur,
}: {
  task: GoalTask;
  compact?: boolean;
  /** Also adds the typed item on leaving the field, so moving on doesn't lose it. */
  addOnBlur?: boolean;
}) {
  const addTodo = useGoalTreeStore((s) => s.addTodo);
  const reorderTodos = useGoalTreeStore((s) => s.reorderTodos);
  const [title, setTitle] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const done = task.todos.filter((t) => t.done).length;
  const unsafe = title.length > 0 && containsDangerousInput(title);

  const add = () => {
    const value = title.trim();
    if (!value || unsafe) return;
    setTitle("");
    addTodo(task.goalId, task.id, value);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = task.todos.map((t) => t.id);
    const from = ids.indexOf(Number(active.id));
    const to = ids.indexOf(Number(over.id));
    if (from >= 0 && to >= 0) reorderTodos(task.goalId, task.id, arrayMove(ids, from, to));
  };

  return (
    <div>
      {task.todos.length > 0 && (
        <div className="mb-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${(done / task.todos.length) * 100}%` }}
            />
          </div>
          <span className="shrink-0 text-xs text-white/50">
            {done} of {task.todos.length}
          </span>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={task.todos.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-0.5">
            {task.todos.map((todo) => (
              <TodoRow key={todo.id} task={task} todo={todo} compact={compact} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="mt-2 flex items-center gap-2"
      >
        <Plus className="ml-1.5 h-4 w-4 shrink-0 text-white/35" />
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={addOnBlur ? add : undefined}
          placeholder={task.todos.length ? "Add an item" : "Add the first step, then press Enter"}
          maxLength={200}
          aria-label="New checklist item"
          className={cn(fieldClass, "h-8 border-transparent bg-transparent text-base focus-visible:bg-white/5 md:text-sm")}
        />
      </form>
      {unsafe && <p className="mt-1 text-xs text-red-300">Remove HTML or script-like text.</p>}
      {!compact && task.todos.length > 0 && (
        <p className="mt-2 text-[11px] text-white/35">
          Checking every item marks the task done.
        </p>
      )}
    </div>
  );
}
