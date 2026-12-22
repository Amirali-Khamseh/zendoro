import { Check } from "lucide-react";
import type { TaskStep, TaskStepId } from "@/lib/taskSteps";
import { cn } from "@/lib/utils";

/**
 * The task's questions, left to right, in the look of the goal journey. Each
 * step shows its answer and opens on a click, in any order.
 */
export function TaskTimeline({
  steps,
  current,
  onStepClick,
}: {
  steps: TaskStep[];
  current: TaskStepId;
  onStepClick: (id: TaskStepId) => void;
}) {
  return (
    <nav aria-label="Task plan">
      <ol className="flex">
        {steps.map((step, i) => {
          const on = step.id === current;
          const answered = step.answer !== null;
          return (
            <li key={step.id} className="relative min-w-0 flex-1">
              {i < steps.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    // From the edge of this circle to the edge of the next.
                    "absolute left-[calc(50%+18px)] top-[18px] h-px w-[calc(100%-36px)]",
                    answered ? "bg-emerald-400/40" : "bg-white/10",
                  )}
                />
              )}
              <button
                type="button"
                onClick={() => onStepClick(step.id)}
                aria-current={on ? "step" : undefined}
                aria-label={`${step.label}: ${step.answer ?? "not set"}`}
                className="group flex w-full flex-col items-center rounded-lg py-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                    on
                      ? "border-sky-300 bg-sky-400/20 text-white shadow-[0_0_0_4px_rgba(56,189,248,0.15)]"
                      : answered
                        ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-300"
                        : "border-white/15 bg-white/5 text-white/40 group-hover:text-white",
                  )}
                >
                  {answered && !on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span
                  className={cn(
                    "mt-1.5 max-w-full truncate text-[11px] font-medium sm:text-xs",
                    on ? "text-white" : answered ? "text-white/80" : "text-white/45 group-hover:text-white",
                  )}
                >
                  {step.label}
                </span>
                <span className="h-4 max-w-full truncate text-[11px] text-sky-300/80">{step.answer}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
