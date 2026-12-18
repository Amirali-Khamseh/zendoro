import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JourneyStep, JourneyStepId } from "@/lib/journey";

interface JourneyTimelineProps {
  steps: JourneyStep[];
  /** hero: large, with hints (empty states, the new-goal page). compact: a goal's header. */
  variant?: "hero" | "compact";
  onStepClick?: (id: JourneyStepId) => void;
  className?: string;
}

const circleStyles: Record<JourneyStep["state"], string> = {
  done: "border-emerald-400/60 bg-emerald-400/15 text-emerald-300",
  current:
    "border-sky-300 bg-sky-400/20 text-white shadow-[0_0_0_4px_rgba(56,189,248,0.15)]",
  upcoming: "border-white/15 bg-white/5 text-white/40",
};

const labelStyles: Record<JourneyStep["state"], string> = {
  done: "text-white/80",
  current: "text-white",
  upcoming: "text-white/45",
};

function StepCircle({
  step,
  index,
  size,
}: {
  step: JourneyStep;
  index: number;
  size: "lg" | "sm";
}) {
  return (
    <span
      className={cn(
        "relative z-10 flex shrink-0 items-center justify-center rounded-full border font-semibold transition-colors",
        size === "lg" ? "h-10 w-10 text-sm" : "h-7 w-7 text-xs",
        circleStyles[step.state],
      )}
    >
      {step.state === "done" ? (
        <Check className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={3} />
      ) : (
        index + 1
      )}
    </span>
  );
}

// A step is a button when the timeline is clickable, plain otherwise.
function StepShell({
  step,
  onStepClick,
  className,
  children,
}: {
  step: JourneyStep;
  onStepClick?: (id: JourneyStepId) => void;
  className: string;
  children: React.ReactNode;
}) {
  const common = {
    className: cn(className, onStepClick && "group cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"),
    "aria-current": step.state === "current" ? ("step" as const) : undefined,
  };
  if (!onStepClick) return <div {...common}>{children}</div>;
  return (
    <button
      type="button"
      {...common}
      onClick={() => onStepClick(step.id)}
      title={step.hint}
    >
      {children}
    </button>
  );
}

const connectorColor = (left: JourneyStep) =>
  left.state === "done" ? "bg-emerald-400/40" : "bg-white/10";

/**
 * The goal journey: Choose your goal, Break it into tasks, Plan each task,
 * Focus, Track progress. Horizontal on wide screens; the hero variant
 * stacks vertically on phones.
 */
export function JourneyTimeline({
  steps,
  variant = "hero",
  onStepClick,
  className,
}: JourneyTimelineProps) {
  const current = steps.find((s) => s.state === "current");

  if (variant === "compact") {
    return (
      <nav aria-label="Goal journey" className={className}>
        <ol className="flex items-center">
          {steps.map((step, i) => (
            <li key={step.id} className={cn("flex items-center", i < steps.length - 1 && "flex-1")}>
              <StepShell
                step={step}
                onStepClick={onStepClick}
                className="flex items-center gap-2 p-1 text-left"
              >
                <StepCircle step={step} index={i} size="sm" />
                <span
                  className={cn(
                    "hidden whitespace-nowrap text-xs font-medium lg:block",
                    labelStyles[step.state],
                    onStepClick && "group-hover:text-white",
                  )}
                >
                  {step.label}
                </span>
              </StepShell>
              {i < steps.length - 1 && (
                <span className={cn("mx-1 h-px min-w-3 flex-1", connectorColor(step))} />
              )}
            </li>
          ))}
        </ol>
        <p className="mt-1.5 text-xs text-white/60 lg:hidden">
          {current ? (
            <>
              Step {steps.indexOf(current) + 1}: <span className="text-white">{current.label}</span>
            </>
          ) : (
            "Every step is done"
          )}
        </p>
      </nav>
    );
  }

  return (
    <nav aria-label="Goal journey" className={className}>
      {/* Wide screens: left to right */}
      <ol className="hidden md:flex">
        {steps.map((step, i) => (
          <li key={step.id} className="relative flex-1">
            {i < steps.length - 1 && (
              <span
                className={cn("absolute left-1/2 top-5 h-px w-full", connectorColor(step))}
                aria-hidden
              />
            )}
            <StepShell
              step={step}
              onStepClick={onStepClick}
              className="flex w-full flex-col items-center gap-2 px-2 py-1 text-center"
            >
              <StepCircle step={step} index={i} size="lg" />
              <span className={cn("text-sm font-semibold", labelStyles[step.state])}>
                {step.label}
              </span>
              <span className="text-xs leading-snug text-white/45">{step.hint}</span>
              {step.detail && (
                <span className="text-[11px] font-medium text-sky-300/80">{step.detail}</span>
              )}
            </StepShell>
          </li>
        ))}
      </ol>

      {/* Phones: top to bottom */}
      <ol className="md:hidden">
        {steps.map((step, i) => (
          <li key={step.id} className="relative pb-4 last:pb-0">
            {i < steps.length - 1 && (
              <span
                className={cn("absolute left-5 top-10 h-[calc(100%-2.5rem)] w-px", connectorColor(step))}
                aria-hidden
              />
            )}
            <StepShell
              step={step}
              onStepClick={onStepClick}
              className="flex w-full items-start gap-3 text-left"
            >
              <StepCircle step={step} index={i} size="lg" />
              <span className="pt-1">
                <span className={cn("block text-sm font-semibold", labelStyles[step.state])}>
                  {step.label}
                </span>
                <span className="block text-xs text-white/45">{step.hint}</span>
                {step.detail && (
                  <span className="block text-[11px] font-medium text-sky-300/80">{step.detail}</span>
                )}
              </span>
            </StepShell>
          </li>
        ))}
      </ol>
    </nav>
  );
}
