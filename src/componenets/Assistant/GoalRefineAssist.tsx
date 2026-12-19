import { useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { aiApi, aiErrorMessage, dateAt, type GoalRefinement } from "@/lib/aiApi";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { AssistButton, AssistError, DraftCard, Thinking, Tip } from "./AssistParts";
import { dayText } from "./drafts";

export type GoalFieldValues = {
  title: string;
  why: string;
  description: string;
  targetDate: Date | undefined;
};

const MAX_TITLE = 120;
const MAX_TEXT = 1000;

function Suggestion({
  label,
  value,
  same,
  onUse,
}: {
  label: string;
  value: string;
  same: boolean;
  onUse: () => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-white/40">{label}</p>
        <p className="text-sm text-white/90">{value}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={same}
        onClick={onUse}
        className="h-7 shrink-0 px-2 text-xs text-sky-300 hover:bg-sky-500/10 hover:text-sky-200 disabled:text-white/30"
      >
        {same ? "In use" : "Use"}
      </Button>
    </div>
  );
}

/**
 * Step 1 help: the assistant reads the goal as written so far and suggests a
 * sharper title, why, finish line and date. Each one can be used on its own.
 */
export function GoalRefineAssist({
  values,
  onUse,
}: {
  values: GoalFieldValues;
  onUse: (fields: Partial<GoalFieldValues>) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<GoalRefinement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const title = values.title.trim();
  const unsafe = [values.title, values.why, values.description].some((v) => v && containsDangerousInput(v));

  const ask = async () => {
    setAsking(true);
    setError(null);
    try {
      setResult(
        await aiApi.refineGoal({
          title,
          why: values.why.trim() || null,
          description: values.description.trim() || null,
          targetDate: values.targetDate ? format(values.targetDate, "yyyy-MM-dd") : null,
        }),
      );
    } catch (e) {
      setError(aiErrorMessage(e));
    } finally {
      setAsking(false);
    }
  };

  const suggested: Partial<GoalFieldValues> = result
    ? {
        title: result.title.slice(0, MAX_TITLE),
        ...(result.why ? { why: result.why.slice(0, MAX_TEXT) } : {}),
        ...(result.description ? { description: result.description.slice(0, MAX_TEXT) } : {}),
        ...(result.targetDate ? { targetDate: dateAt(result.targetDate, "12:00") } : {}),
      }
    : {};
  const sameDate =
    Boolean(result?.targetDate && values.targetDate) &&
    format(values.targetDate!, "yyyy-MM-dd") === result!.targetDate;

  return (
    <div className="space-y-3">
      {!result && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <AssistButton onClick={ask} loading={asking} disabled={title.length < 3 || unsafe}>
            Help me sharpen this
          </AssistButton>
          {asking ? (
            <Thinking label="Reading your goal…" />
          ) : (
            <span className="text-xs text-white/45">
              {title.length < 3
                ? "Write a few words first, and the assistant can make the goal specific and measurable."
                : "The assistant suggests a clearer goal; you pick what to keep."}
            </span>
          )}
        </div>
      )}
      {error && <AssistError message={error} onRetry={ask} />}

      {result && (
        <DraftCard title="Suggestions">
          <div className="space-y-3">
            <Suggestion
              label="Goal"
              value={suggested.title!}
              same={suggested.title === values.title}
              onUse={() => onUse({ title: suggested.title })}
            />
            {suggested.why && (
              <Suggestion
                label="Why it matters"
                value={suggested.why}
                same={suggested.why === values.why}
                onUse={() => onUse({ why: suggested.why })}
              />
            )}
            {suggested.description && (
              <Suggestion
                label="Done looks like"
                value={suggested.description}
                same={suggested.description === values.description}
                onUse={() => onUse({ description: suggested.description })}
              />
            )}
            {result.targetDate && (
              <Suggestion
                label="Target date"
                value={dayText(result.targetDate)}
                same={sameDate}
                onUse={() => onUse({ targetDate: suggested.targetDate })}
              />
            )}
          </div>
          {result.questions.length > 0 && (
            <div>
              <p className="text-[11px] uppercase tracking-wider text-white/40">Worth thinking about</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-white/75">
                {result.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          )}
          <Tip>{result.tip}</Tip>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onUse(suggested)}
              className="bg-sky-500 text-white hover:bg-sky-400"
            >
              Use all
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={ask}
              disabled={asking}
              className="text-white/60 hover:bg-white/10 hover:text-white"
            >
              Ask again
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setResult(null)}
              className="text-white/60 hover:bg-white/10 hover:text-white"
            >
              Close
            </Button>
          </div>
          {asking && <Thinking label="Thinking again…" />}
        </DraftCard>
      )}
    </div>
  );
}
