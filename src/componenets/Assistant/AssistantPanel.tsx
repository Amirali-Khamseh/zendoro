import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowUp, RotateCcw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  aiApi,
  aiErrorMessage,
  type ChatMessage,
  type Proposal,
  type ProposalStatus,
  type TaskChange,
  type TaskDraft,
} from "@/lib/aiApi";
import { containsDangerousInput } from "@/lib/inputSanitization";
import { cn } from "@/lib/utils";
import { useGoalTreeStore, type GoalTask, type GoalTree } from "@/zustand/goalTreeStore";
import { AssistError, DraftCard, Thinking } from "./AssistParts";
import { ChatMarkdown } from "./ChatMarkdown";
import { TaskDraftList } from "./TaskDraftList";
import { PlanCard } from "./PlanCard";
import { ChangeList } from "./ChangeList";
import { changeToPatch, draftToTaskInput, planToInput, type PlanSelection } from "./drafts";

const STARTERS = [
  "Break this goal into tasks",
  "Plan my next task",
  "What should I focus on today?",
  "I'm stuck. What's the smallest next step?",
];

function ProposalView({
  proposal,
  tree,
  onAcceptTasks,
  onAcceptPlan,
  onAcceptChanges,
  onDismiss,
  onOpenTask,
}: {
  proposal: Proposal;
  tree: GoalTree;
  onAcceptTasks: (drafts: TaskDraft[]) => Promise<void>;
  onAcceptPlan: (pick: PlanSelection) => Promise<void>;
  onAcceptChanges: (changes: TaskChange[]) => Promise<void>;
  onDismiss: () => void;
  onOpenTask: (task: GoalTask) => void;
}) {
  if (proposal.kind === "tasks") {
    return (
      <DraftCard title="Suggested tasks">
        <TaskDraftList drafts={proposal.tasks} status={proposal.status} onAccept={onAcceptTasks} onDismiss={onDismiss} />
      </DraftCard>
    );
  }
  if (proposal.kind === "plan") {
    return (
      <DraftCard title="Suggested plan">
        <PlanCard
          task={tree.tasks.find((t) => t.id === proposal.taskId)}
          plan={proposal.plan}
          status={proposal.status}
          showTitle={proposal.taskTitle}
          onAccept={onAcceptPlan}
          onDismiss={onDismiss}
        />
      </DraftCard>
    );
  }
  return (
    <DraftCard title="Suggested changes">
      <ChangeList
        changes={proposal.changes}
        tasks={tree.tasks}
        status={proposal.status}
        onAccept={onAcceptChanges}
        onDismiss={onDismiss}
        onOpenTask={onOpenTask}
      />
    </DraftCard>
  );
}

/**
 * A side panel to talk with the assistant about this goal. The conversation
 * is kept per goal. Suggestions come as cards to edit and accept; nothing is
 * saved until you accept it.
 */
export function AssistantPanel({
  tree,
  open,
  onOpenChange,
  onOpenTask,
}: {
  tree: GoalTree;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenTask: (task: GoalTask) => void;
}) {
  const goalId = tree.id;
  const addTasks = useGoalTreeStore((s) => s.addTasks);
  const applyPlan = useGoalTreeStore((s) => s.applyPlan);
  const updateTask = useGoalTreeStore((s) => s.updateTask);

  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const load = async () => {
    setLoadError(null);
    try {
      setMessages((await aiApi.chatHistory(goalId)).messages);
    } catch (e) {
      setLoadError(aiErrorMessage(e));
    }
  };

  // Load the conversation each time the panel opens.
  useEffect(() => {
    if (open) load();
    // load reads goalId, which is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goalId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, pending]);

  const unsafe = containsDangerousInput(input);
  const sending = pending !== null;

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || sending || containsDangerousInput(message)) return;
    setPending(message);
    setInput("");
    setSendError(null);
    try {
      const { userMessage, reply } = await aiApi.sendChat(goalId, message);
      setMessages((list) => [...(list ?? []), userMessage, reply]);
    } catch (e) {
      setSendError(aiErrorMessage(e));
      setInput(message);
    } finally {
      setPending(null);
      inputRef.current?.focus();
    }
  };

  const clear = async () => {
    setConfirmingClear(false);
    try {
      await aiApi.clearChat(goalId);
      setMessages([]);
    } catch (e) {
      setSendError(aiErrorMessage(e));
    }
  };

  const markProposal = (messageId: number, index: number, status: ProposalStatus) => {
    setMessages((list) =>
      (list ?? []).map((m) =>
        m.id === messageId && m.content.proposals
          ? {
              ...m,
              content: {
                ...m.content,
                proposals: m.content.proposals.map((p, i) => (i === index ? { ...p, status } : p)),
              },
            }
          : m,
      ),
    );
    // If this fails the card just shows again next time; the save itself is done.
    aiApi.setProposalStatus(goalId, messageId, index, status).catch(() => {});
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-white/10 bg-[#0b1324] text-white shadow-2xl duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-right"
        >
          <div className="flex items-start gap-2 border-b border-white/10 px-4 py-3">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="flex items-center gap-1.5 text-base font-semibold">
                <Sparkles className="h-4 w-4 text-violet-300" /> Assistant
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="truncate text-xs text-white/50">
                About "{tree.title}". Suggestions are saved only when you accept them.
              </DialogPrimitive.Description>
            </div>
            {messages && messages.length > 0 &&
              (confirmingClear ? (
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-white/60">Start over?</span>
                  <button type="button" onClick={clear} className="rounded px-1.5 py-1 text-red-300 hover:bg-white/10">
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="rounded px-1.5 py-1 text-white/60 hover:bg-white/10"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  className="flex h-7 items-center gap-1 rounded-md px-2 text-xs text-white/50 hover:bg-white/10 hover:text-white"
                  title="Clear this conversation"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Start over
                </button>
              ))}
            <DialogPrimitive.Close
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 [overflow-wrap:anywhere]" aria-live="polite">
            {loadError && <AssistError message={loadError} onRetry={load} />}
            {!messages && !loadError && <Thinking label="Loading the conversation…" />}

            {messages?.length === 0 && !pending && (
              <div className="space-y-3">
                <p className="text-sm text-white/70">
                  Ask about this goal: what to do next, how to split a task, or how to fit it into your week.
                </p>
                <div className="flex flex-col items-start gap-2">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-left text-sm text-violet-100 transition-colors hover:bg-violet-500/20"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages?.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-sky-500/20 px-3 py-2 text-sm text-white">
                    {m.content.text}
                  </p>
                </div>
              ) : (
                <div key={m.id} className="space-y-2">
                  <ChatMarkdown>{m.content.text}</ChatMarkdown>
                  {m.content.proposals?.map((p, i) => (
                    <ProposalView
                      key={i}
                      proposal={p}
                      tree={tree}
                      onOpenTask={onOpenTask}
                      onDismiss={() => markProposal(m.id, i, "dismissed")}
                      onAcceptTasks={async (drafts) => {
                        await addTasks(goalId, drafts.map(draftToTaskInput));
                        markProposal(m.id, i, "applied");
                      }}
                      onAcceptPlan={async (pick) => {
                        if (p.kind !== "plan") return;
                        const task = tree.tasks.find((t) => t.id === p.taskId);
                        if (!task) return;
                        await applyPlan(goalId, task.id, planToInput(task, p.plan, pick));
                        markProposal(m.id, i, "applied");
                      }}
                      onAcceptChanges={async (changes) => {
                        for (const change of changes) {
                          const task = tree.tasks.find((t) => t.id === change.taskId);
                          await updateTask(goalId, change.taskId, changeToPatch(change, task));
                        }
                        markProposal(m.id, i, "applied");
                      }}
                    />
                  ))}
                </div>
              ),
            )}

            {pending && (
              <>
                <div className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-sky-500/20 px-3 py-2 text-sm text-white/80">
                    {pending}
                  </p>
                </div>
                <Thinking />
              </>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-white/10 p-3"
          >
            {sendError && (
              <div className="mb-2">
                <AssistError message={sendError} />
              </div>
            )}
            {unsafe && <p className="mb-2 text-xs text-red-300">Remove HTML or script-like text.</p>}
            <div className="flex items-end gap-2">
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Ask about this goal…"
                aria-label="Message to the assistant"
                className={cn(
                  "max-h-36 min-h-10 flex-1 resize-none border-white/15 bg-white/5 text-base text-white placeholder:text-white/35 md:text-sm",
                  "focus-visible:border-violet-400/60 focus-visible:ring-violet-400/20",
                )}
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || unsafe || sending}
                aria-label="Send"
                className="h-10 w-10 shrink-0 bg-violet-500 text-white hover:bg-violet-400"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-white/35">Enter to send, Shift + Enter for a new line. AI can be wrong; check before you accept.</p>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
