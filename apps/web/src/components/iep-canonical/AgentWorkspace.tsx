"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { AgentMode, AgentTurnResponse, EvidenceRef } from "@aivo/iep-contracts";
import {
  createAgentSession,
  createAgentTurn,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  listLearnerPlans,
  listPlanVersions,
} from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "./NotEnabledState";
import { AgentResponseCard, humanizeAudience, type AgentPendingPhase } from "./AgentResponseCard";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { AGENT_MODE_LABELS } from "./tokens";

interface TranscriptEntry {
  id: string;
  mode: AgentMode;
  inputText: string;
  response: AgentTurnResponse | null;
}

const MODES = Object.keys(AGENT_MODE_LABELS) as AgentMode[];

function genKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`;
}

export function AgentWorkspace({ learnerId, backHref }: { learnerId: string; backHref: string }) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error" | "no_plan">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [planId, setPlanId] = React.useState<string | null>(null);
  const [baseVersionId, setBaseVersionId] = React.useState<string | null>(null);
  const [versionLabel, setVersionLabel] = React.useState<string>("unavailable");

  const [mode, setMode] = React.useState<AgentMode>("learner_summary");
  const sessionsByMode = React.useRef<Map<AgentMode, string>>(new Map());
  const [transcript, setTranscript] = React.useState<TranscriptEntry[]>([]);
  const [selected, setSelected] = React.useState<number>(-1);
  const [composerText, setComposerText] = React.useState("");
  const [pendingPhase, setPendingPhase] = React.useState<AgentPendingPhase | null>(null);
  const [sendError, setSendError] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<"save_draft" | "create_task" | "submit_recommendation" | null>(null);
  const [drawerCites, setDrawerCites] = React.useState<EvidenceRef[] | null>(null);
  const lastCitationButtonRef = React.useRef<HTMLElement | null>(null);

  const loadBoot = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const plans = await listLearnerPlans(learnerId);
      if (!alive) return;
      if (plans.status !== "success") {
        if (isCanonicalNotEnabled(plans.error)) return setBoot("not_enabled");
        setBootError(plans.error?.message ?? "Could not load this learner's IEP plan.");
        return setBoot("error");
      }
      const plan = (plans.data ?? [])[0];
      if (!plan) return setBoot("no_plan");
      setPlanId(plan.id);
      if (plan.activeVersionId) {
        setBaseVersionId(plan.activeVersionId);
        setVersionLabel("current active version");
      } else {
        // No active version yet — a turn still needs a REAL version id
        // (iep-svc requires `baseVersionId` to be a uuid), so fall back to
        // the plan's newest version rather than sending an empty string
        // that would fail validation on every send.
        const versions = await listPlanVersions(plan.id);
        if (!alive) return;
        const latest = versions.status === "success" ? (versions.data ?? [])[0] : undefined;
        if (latest) {
          setBaseVersionId(latest.id);
          setVersionLabel(`draft version ${latest.versionNumber} — no active version yet`);
        } else {
          setVersionLabel("no version exists yet for this plan");
        }
      }
      setBoot("ready");
    })();
    return () => {
      alive = false;
    };
  }, [learnerId]);

  React.useEffect(() => loadBoot(), [loadBoot]);

  async function ensureSession(forMode: AgentMode): Promise<string | null> {
    const existing = sessionsByMode.current.get(forMode);
    if (existing) return existing;
    const created = await createAgentSession(learnerId, { mode: forMode, ...(planId ? { planId } : {}) });
    if (created.status !== "success" || !created.data) {
      setSendError(created.error?.message ?? "Could not open an agent session.");
      return null;
    }
    sessionsByMode.current.set(forMode, created.data.id);
    return created.data.id;
  }

  async function send() {
    const text = composerText.trim();
    if (!text || pendingPhase) return;
    if (!baseVersionId) {
      setSendError("This plan has no version yet for the agent to read against.");
      return;
    }
    setSendError(null);
    setComposerText("");
    setPendingPhase("preparing");
    const sessionId = await ensureSession(mode);
    if (!sessionId) {
      setPendingPhase(null);
      return;
    }
    setPendingPhase("retrieving_evidence");
    const result = await createAgentTurn(sessionId, {
      input: text,
      requestKey: genKey(),
      baseVersionId,
      mode,
    });
    setPendingPhase(null);
    if (result.status !== "success" || !result.data) {
      if (isCanonicalRetired(result.error)) {
        setSendError(result.error?.message ?? "This canonical route has been retired.");
      } else {
        setSendError(result.error?.message ?? "The agent could not complete this request.");
      }
      return;
    }
    setTranscript((prev) => {
      const next = [...prev, { id: genKey(), mode, inputText: text, response: result.data! }];
      setSelected(next.length - 1);
      return next;
    });
  }

  function onComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  async function runAction(kind: "save_draft" | "create_task" | "submit_recommendation") {
    const entry = selected >= 0 ? transcript[selected] : null;
    if (!entry || !baseVersionId) return;
    const sessionId = sessionsByMode.current.get(entry.mode);
    if (!sessionId) return;
    setBusyAction(kind);
    const instruction =
      kind === "save_draft"
        ? "Save this as a draft."
        : kind === "create_task"
          ? "Create a task to follow up on this."
          : "Submit this as a recommendation for team review.";
    const result = await createAgentTurn(sessionId, {
      input: instruction,
      requestKey: genKey(),
      baseVersionId,
      mode: entry.mode,
    });
    setBusyAction(null);
    if (result.status === "success" && result.data) {
      setTranscript((prev) => {
        const next = [...prev, { id: genKey(), mode: entry.mode, inputText: instruction, response: result.data! }];
        setSelected(next.length - 1);
        return next;
      });
    } else {
      setSendError(result.error?.message ?? "That action could not be completed.");
    }
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading agent workspace…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={backHref} backLabel="Back to IEP overview" />;
  if (boot === "no_plan") {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <h1 className="font-heading text-xl font-bold text-ink">No canonical IEP plan yet</h1>
        <p className="mt-2 text-[13.5px] text-muted">
          This learner has no canonical IEP plan for the Agent to read. Create a plan in iep-svc before
          opening the workspace.
        </p>
      </div>
    );
  }
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load the agent workspace" body={bootError ?? undefined} onRetry={loadBoot} />
      </div>
    );
  }

  const current = selected >= 0 ? transcript[selected] : null;

  return (
    <div className="flex h-[calc(100vh-64px)] min-h-[560px] flex-col">
      <div className="flex items-center gap-2 border-b border-default px-4 py-2.5">
        <Link href={backHref} className="inline-flex items-center gap-1 text-[12.5px] font-extrabold text-muted hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
        <h1 className="ml-2 font-heading text-[16px] font-bold text-ink">IEP Agent workspace</h1>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[252px_1fr_312px]">
        {/* Left: mode selector + conversation */}
        <nav aria-label="Agent modes and conversation" className="flex min-h-0 flex-col border-b border-default lg:border-b-0 lg:border-r">
          <div className="overflow-y-auto p-2.5">
            <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-wide text-muted">Mode</h2>
            <ul className="mt-1.5 space-y-0.5" role="radiogroup" aria-label="Agent mode">
              {MODES.map((m) => (
                <li key={m}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    className={`w-full rounded-input px-2.5 py-1.5 text-left text-[12.5px] font-bold ${mode === m ? "bg-primary/10 text-primary" : "text-ink-2 hover:bg-surface"}`}
                    onClick={() => setMode(m)}
                  >
                    {AGENT_MODE_LABELS[m]}
                  </button>
                </li>
              ))}
            </ul>

            {transcript.length > 0 && (
              <>
                <h2 className="mt-4 px-1 text-[11px] font-extrabold uppercase tracking-wide text-muted">Conversation</h2>
                <ul className="mt-1.5 space-y-0.5">
                  {transcript.map((t, i) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        className={`w-full truncate rounded-input px-2.5 py-1.5 text-left text-[12px] font-semibold ${selected === i ? "bg-surface text-ink" : "text-muted hover:bg-surface"}`}
                        onClick={() => setSelected(i)}
                      >
                        {t.inputText}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="mt-auto border-t border-default p-2.5">
            <label htmlFor="agent-composer" className="block text-[11px] font-bold text-muted">
              Ask the agent — Enter to send, Shift+Enter for a new line
            </label>
            <textarea
              id="agent-composer"
              className="mt-1 w-full rounded-input border border-default bg-card p-2 text-[13px]"
              rows={3}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              onKeyDown={onComposerKeyDown}
              disabled={!!pendingPhase}
            />
            {sendError && (
              <p role="alert" className="mt-1.5 text-[12px] font-bold text-error">
                {sendError}
              </p>
            )}
            <button
              type="button"
              className="mt-1.5 w-full rounded-input px-3 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-60"
              style={{ backgroundColor: "#7C3AED" }}
              onClick={() => void send()}
              disabled={!composerText.trim() || !!pendingPhase}
            >
              Send
            </button>
          </div>
        </nav>

        {/* Center: response + working area */}
        <main className="min-h-0 overflow-y-auto p-4">
          {!current && !pendingPhase ? (
            <p className="text-[13.5px] text-muted">
              Pick a mode on the left and ask the agent a question to get started. Every response cites
              its sources, states what&apos;s missing, and never applies a change on its own.
            </p>
          ) : (
            <AgentResponseCard
              audienceLabel={current?.response ? humanizeAudience(current.response.envelope.audience) : "Staff"}
              baseVersionLabel={versionLabel}
              dataAsOf={current?.response?.envelope.dataFreshAsOf ?? null}
              agentAvailable={!current?.response?.deterministicFallback}
              pendingPhase={pendingPhase}
              response={current?.response ?? null}
              onOpenCitation={(cite) => setDrawerCites([cite])}
              onSaveDraft={() => void runAction("save_draft")}
              onCreateTask={() => void runAction("create_task")}
              onSubmitRecommendation={() => void runAction("submit_recommendation")}
              busyAction={busyAction}
            />
          )}
        </main>

        {/* Right: evidence drawer */}
        <div className="min-h-0 overflow-y-auto">
          <EvidenceDrawer cites={drawerCites} onClose={() => setDrawerCites(null)} restoreFocusRef={lastCitationButtonRef} />
        </div>
      </div>
    </div>
  );
}
