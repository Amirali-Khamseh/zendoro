import { useState } from "react";
import { format, startOfToday } from "date-fns";
import { CalendarIcon, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { GoalFields, GoalInput, GoalStatus } from "@/zustand/goalStore";
import { DEFAULT_GOAL_COLOR, GOAL_COLORS, goalColor } from "./goalColors";
import { GoalRefineAssist, type GoalFieldValues } from "@/componenets/Assistant/GoalRefineAssist";

export const fieldClass =
  "border-white/15 bg-white/5 text-white placeholder:text-white/35 focus-visible:border-sky-400/60 focus-visible:ring-sky-400/20";

const STATUSES: { value: GoalStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

interface GoalFormProps {
  goal?: GoalFields | null; // present: editing it
  submitLabel: string;
  onSubmit: (input: GoalInput & { title: string }) => Promise<void>;
  onCancel?: () => void;
  /** Title ideas shown as chips under the title field. */
  examples?: string[];
  /** Offer the assistant's "Help me sharpen this". */
  assist?: boolean;
}

/** The goal fields: title, why, what done looks like, target date, color, and (when editing) status. */
export function GoalForm({ goal, submitLabel, onSubmit, onCancel, examples, assist }: GoalFormProps) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [why, setWhy] = useState(goal?.why ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [targetDate, setTargetDate] = useState<Date | undefined>(goal?.targetDate ?? undefined);
  const [color, setColor] = useState(goal ? goalColor(goal) : DEFAULT_GOAL_COLOR);
  const [status, setStatus] = useState<GoalStatus>(goal?.status ?? "active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);

  const unsafe = [title, why, description].some((v) => v && containsDangerousInput(v));

  const applySuggestion = (fields: Partial<GoalFieldValues>) => {
    if (fields.title !== undefined) setTitle(fields.title);
    if (fields.why !== undefined) setWhy(fields.why);
    if (fields.description !== undefined) setDescription(fields.description);
    if (fields.targetDate !== undefined) setTargetDate(fields.targetDate);
  };
  const canSave = title.trim().length > 0 && !unsafe && !saving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        why: why.trim() || null,
        description: description.trim() || null,
        targetDate: targetDate ?? null,
        color,
        ...(goal ? { status } : {}),
      });
    } catch (err) {
      setError(errorMessage(err, "Couldn't save the goal. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="goal-title" className="text-white/80">
          What do you want to achieve?
        </Label>
        <Input
          id="goal-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Run a half marathon"
          maxLength={120}
          autoFocus
          className={cn(fieldClass, "h-11 text-base")}
        />
        {examples && !title && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setTitle(ex)}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/60 transition-colors hover:border-white/25 hover:text-white"
              >
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="goal-why" className="text-white/80">
          Why does it matter to you?
        </Label>
        <Textarea
          id="goal-why"
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          placeholder="The reason you'll come back to on a hard day."
          rows={2}
          maxLength={1000}
          className={fieldClass}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="goal-done" className="text-white/80">
          What does done look like? <span className="font-normal text-white/40">(optional)</span>
        </Label>
        <Textarea
          id="goal-done"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Finish a 21 km race in under 2 hours."
          rows={2}
          maxLength={1000}
          className={fieldClass}
        />
      </div>

      {assist && (
        <GoalRefineAssist values={{ title, why, description, targetDate }} onUse={applySuggestion} />
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-white/80">Target date</Label>
          <Popover open={dateOpen} onOpenChange={setDateOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  fieldClass,
                  "w-full justify-start font-normal hover:bg-white/10 hover:text-white",
                  !targetDate && "text-white/40",
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {targetDate ? format(targetDate, "PPP") : "No target date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={targetDate}
                onSelect={(d) => {
                  setTargetDate(d);
                  setDateOpen(false);
                }}
                disabled={goal ? undefined : { before: startOfToday() }}
              />
              {targetDate && (
                <div className="border-t p-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => setTargetDate(undefined)}
                  >
                    Clear date
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>

        <div className="space-y-1.5">
          <Label className="text-white/80">Color</Label>
          <div className="flex min-h-9 flex-wrap items-center gap-2" role="radiogroup" aria-label="Goal color">
            {GOAL_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={color === c.value}
                aria-label={c.name}
                title={c.name}
                onClick={() => setColor(c.value)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-[#00091d] transition-transform hover:scale-110",
                  color === c.value && "ring-2 ring-white/80",
                )}
                style={{ backgroundColor: c.value }}
              >
                {color === c.value && <Check className="h-3.5 w-3.5 text-black/70" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {goal && (
        <div className="space-y-1.5">
          <Label className="text-white/80">Status</Label>
          <div className="flex w-full rounded-lg border border-white/10 bg-white/5 p-1 sm:inline-flex sm:w-auto" role="radiogroup" aria-label="Goal status">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={status === s.value}
                onClick={() => setStatus(s.value)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1 text-sm transition-colors sm:flex-none sm:px-3",
                  status === s.value ? "bg-white/15 text-white" : "text-white/50 hover:text-white",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {unsafe && (
        <p className="text-sm text-red-300">Remove HTML or script-like text before saving.</p>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            className="text-white/70 hover:bg-white/10 hover:text-white"
          >
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={!canSave} className="bg-sky-500 text-white hover:bg-sky-400">
          {saving ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
