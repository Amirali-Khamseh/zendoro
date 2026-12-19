import { Lightbulb, Loader2, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// Small pieces shared by every assistant card, so the AI reads the same
// everywhere: violet accents and a sparkle.

export function AssistButton({
  onClick,
  loading,
  disabled,
  children,
  size = "sm",
  className,
}: {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  size?: "sm" | "default";
  className?: string;
}) {
  return (
    <Button
      type="button"
      size={size}
      variant="outline"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "border-violet-400/30 bg-violet-500/10 text-violet-100 hover:border-violet-300/50 hover:bg-violet-500/20 hover:text-white",
        className,
      )}
    >
      {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
      {children}
    </Button>
  );
}

export function Thinking({ label = "Thinking…" }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-violet-200/80">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-300/70"
            style={{ animationDelay: `${i * 0.15 - 0.3}s` }}
          />
        ))}
      </span>
      {label}
    </p>
  );
}

export function AssistError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-200">
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-medium text-red-100 underline underline-offset-2">
          Try again
        </button>
      )}
    </div>
  );
}

export function Tip({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs text-white/55">
      <Lightbulb className="mt-px h-3.5 w-3.5 shrink-0 text-amber-200/70" />
      <span>{children}</span>
    </p>
  );
}

/** A small label on a draft; with `onRemove`, a button to leave that part out. */
export function Chip({
  icon: Icon,
  children,
  onRemove,
  removeLabel,
  onClick,
  title,
}: {
  icon?: typeof Sparkles;
  children: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  onClick?: () => void;
  title?: string;
}) {
  const body = (
    <>
      {Icon && <Icon className="h-3 w-3 text-white/45" />}
      {children}
    </>
  );
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 py-0.5 pl-2 pr-1 text-[11px] text-white/70">
      {onClick ? (
        <button type="button" onClick={onClick} title={title} className="inline-flex items-center gap-1 hover:text-white">
          {body}
        </button>
      ) : (
        <span className="inline-flex items-center gap-1" title={title}>
          {body}
        </span>
      )}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? "Remove"}
          className="rounded-full p-0.5 text-white/35 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      ) : (
        <span className="w-1" />
      )}
    </span>
  );
}

/** A card the assistant's drafts sit in. */
export function DraftCard({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-3 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3", className)}>
      {title && (
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-200/80">
          <Sparkles className="h-3.5 w-3.5" />
          {title}
        </p>
      )}
      {children}
    </div>
  );
}

/** The accept / dismiss row under a draft. */
export function DraftActions({
  acceptLabel,
  onAccept,
  onDismiss,
  saving,
  disabled,
}: {
  acceptLabel: string;
  onAccept: () => void;
  onDismiss?: () => void;
  saving?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        onClick={onAccept}
        disabled={disabled || saving}
        aria-busy={saving || undefined}
        className="bg-sky-500 text-white hover:bg-sky-400"
      >
        {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
        {acceptLabel}
      </Button>
      {onDismiss && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onDismiss}
          disabled={saving}
          className="text-white/60 hover:bg-white/10 hover:text-white"
        >
          Dismiss
        </Button>
      )}
    </div>
  );
}

/** What's left of a draft once it's been accepted or dismissed. */
export function DraftDone({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-white/45">{children}</p>;
}
