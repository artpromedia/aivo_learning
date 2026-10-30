"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { AgentMode, AgentTurnResponse, EvidenceRef, ProvenanceLabel } from "@aivo/iep-contracts";
import {
  artifactConflictInfo,
  createAgentArtifact,
  createAgentSession,
  createAgentTurn,
  getAgentSession,
  isArtifactRetryable,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  listAgentSessions,
  listLearnerPlans,
  listPlanVersions,
  type AgentArtifactKind,
  type CanonicalVersionSummaryWire,
  type CreateAgentArtifactInput,
} from "@/lib/api/iepCanonical";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "./NotEnabledState";
import {
  AgentResponseCard,
  humanizeAudience,
  type AgentPendingPhase,
  type ArtifactSaveStates,
} from "./AgentResponseCard";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { Pill } from "./Pill";
import { VersionBanner } from "./VersionBanner";
import { AGENT_MODE_LABELS, AGENT_STATE_META } from "./tokens";

interface TranscriptEntry {
  id: string;
  sessionId: string;
  mode: AgentMode;
  inputText: string;
  response: AgentTurnResponse | null;
  /** The turn's own idempotency key — the fallback typed-action reference when `response.turnId` is absent. */
  turnRequestKey: string;
  /** True for a restored pre-migration turn whose full validated content is not stored. */
  restoredWithoutContent?: boolean;
  /** The stored concise explanation, rendered ONLY for `restoredWithoutContent` turns. */
  explanation?: string;
}

const MODES = Object.keys(AGENT_MODE_LABELS) as AgentMode[];

const ACTION_TO_KIND = {
  save_draft: "draft",
  create_task: "task",
  submit_recommendation: "recommendation",
} as const;

function genKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`;
}

/**
 * D2 owns the committed-entity route mapping (wave-5 C6 contract): a
 * recommendation and a saved draft have real entity pages in this app; a
 * task lands in the staff task queue (no per-task page exists — the queue
 * link is labeled as the queue, never presented as an entity page).
 */
export function committedArtifactHref(kind: AgentArtifactKind, learnerId: string, entityId: string): string {
  if (kind === "recommendation") return `/learners/${encodeURIComponent(learnerId)}/iep/recommendations/${encodeURIComponent(entityId)}`;
  if (kind === "draft") return `/learners/${encodeURIComponent(learnerId)}/iep/agent/drafts/${encodeURIComponent(entityId)}`;
  return `/iep/tasks`;
}

/** True for the generic per-turn-reauthorization denial (F04) — the workspace closes honestly. */
function isAccessRevoked(error: { code: string; message: string } | undefined): boolean {
  return error?.code === "SVC_403" && /forbidden/i.test(error.message);
}

export function AgentWorkspace({ learnerId, backHref }: { learnerId: string; backHref: string }) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error" | "no_plan">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [planId, setPlanId] = React.useState<string | null>(null);
  const [baseVersionId, setBaseVersionId] = React.useState<string | null>(null);
  const [versions, setVersions] = React.useState<CanonicalVersionSummaryWire[]>([]);
  const [versionLabel, setVersionLabel] = React.useState<string>("unavailable");

  const [mode, setMode] = React.useState<AgentMode>("learner_summary");
  const sessionsByMode = React.useRef<Map<AgentMode, string>>(new Map());
  const [transcript, setTranscript] = React.useState<TranscriptEntry[]>([]);
  const [selected, setSelected] = React.useState<number>(-1);
  const [composerText, setComposerText] = React.useState("");
  const [pendingPhase, setPendingPhase] = React.useState<AgentPendingPhase | null>(null);
  const [sendError, setSendError] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<"save_draft" | "create_task" | "submit_recommendation" | null>(null);
  /** Typed-save lifecycle keyed by the source turn (turnId ?? turnRequestKey). */
  const [saves, setSaves] = React.useState<Record<string, ArtifactSaveStates>>({});
  /**
   * Idempotency keys for typed actions, keyed `${sourceKey}:${kind}` — a
   * RETRY after any failure reuses the SAME key, so concurrent or duplicate
   * saves surface exactly one entity.
   */
  const actionKeysRef = React.useRef<Map<string, string>>(new Map());
  /** F04: a per-turn reauthorization denial ends the session view honestly. */
  const [accessRevoked, setAccessRevoked] = React.useState(false);
  const [drawerCites, setDrawerCites] = React.useState<{ cites: EvidenceRef[]; label: ProvenanceLabel } | null>(null);
  const lastCitationButtonRef = React.useRef<HTMLElement | null>(null);
  const nameFor = useLearnerNames(React.useMemo(() => [learnerId], [learnerId]));
  const learnerName = nameFor(learnerId);

  /** Re-reads the plan + versions and points the workspace at the CURRENT active version. Never touches the transcript or the composer. */
  const refreshVersions = React.useCallback(async (): Promise<void> => {
    const plans = await listLearnerPlans(learnerId);
    if (plans.status !== "success") return;
    const plan = (plans.data ?? [])[0];
    if (!plan) return;
    setPlanId(plan.id);
    const versionsResult = await listPlanVersions(plan.id);
    const rows = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];
    setVersions(rows);
    if (plan.activeVersionId) {
      setBaseVersionId(plan.activeVersionId);
      const active = rows.find((v) => v.id === plan.activeVersionId);
      setVersionLabel(active ? `Version ${active.versionNumber} (current active)` : "current active version");
    } else {
      const latest = rows[0];
      if (latest) {
        setBaseVersionId(latest.id);
        setVersionLabel(`draft version ${latest.versionNumber} — no active version yet`);
      } else {
        setVersionLabel("no version exists yet for this plan");
      }
    }
  }, [learnerId]);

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
      // Versions are always loaded so the mandatory version banner can name
      // the version's real state — a turn also needs a REAL version id
      // (iep-svc requires `baseVersionId` to be a uuid).
      const versionsResult = await listPlanVersions(plan.id);
      if (!alive) return;
      const rows = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];
      setVersions(rows);
      if (plan.activeVersionId) {
        setBaseVersionId(plan.activeVersionId);
        const active = rows.find((v) => v.id === plan.activeVersionId);
        setVersionLabel(active ? `Version ${active.versionNumber} (current active)` : "current active version");
      } else {
        const latest = rows[0];
        if (latest) {
          setBaseVersionId(latest.id);
          setVersionLabel(`draft version ${latest.versionNumber} — no active version yet`);
        } else {
          setVersionLabel("no version exists yet for this plan");
        }
      }

      // Replay: restore the newest ACTIVE session's stored turns — the
      // rendered content is the STORED validated response verbatim (never a
      // re-generation), and committed artifacts render committed again.
      const sessions = await listAgentSessions(learnerId);
      if (!alive) return;
      const activeSession = sessions.status === "success" ? (sessions.data ?? []).find((s) => s.state === "active") : undefined;
      if (activeSession) {
        const detail = await getAgentSession(activeSession.id);
        if (!alive) return;
        if (detail.status === "success" && detail.data) {
          sessionsByMode.current.set(activeSession.mode, activeSession.id);
          const restoredSaves: Record<string, ArtifactSaveStates> = {};
          const entries: TranscriptEntry[] = (detail.data.turns ?? []).map((t) => {
            const response = (t.response ?? null) as AgentTurnResponse | null;
            const sourceKey = response?.turnId ?? t.requestKey ?? t.id;
            for (const artifact of t.createdArtifacts ?? []) {
              restoredSaves[sourceKey] = {
                ...restoredSaves[sourceKey],
                [artifact.kind]: {
                  phase: "committed",
                  entityId: artifact.id,
                  href: committedArtifactHref(artifact.kind, learnerId, artifact.id),
                  created: false,
                },
              };
            }
            return {
              id: t.id,
              sessionId: activeSession.id,
              mode: (t.mode ?? activeSession.mode) as AgentMode,
              inputText: t.input ?? "(restored turn)",
              response,
              turnRequestKey: t.requestKey ?? t.id,
              restoredWithoutContent: !response,
              explanation: t.explanation,
            };
          });
          if (entries.length > 0) {
            setTranscript(entries);
            setSelected(entries.length - 1);
            setSaves(restoredSaves);
            setMode(activeSession.mode);
          }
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
      if (isAccessRevoked(created.error)) {
        setAccessRevoked(true);
        return null;
      }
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
    const requestKey = genKey();
    const result = await createAgentTurn(sessionId, {
      input: text,
      requestKey,
      baseVersionId,
      mode,
    });
    setPendingPhase(null);
    if (result.status !== "success" || !result.data) {
      if (isAccessRevoked(result.error)) {
        // F04: every turn re-checks authorization — a revoked relationship
        // ends the workspace, it never limps on as if authorized.
        setAccessRevoked(true);
        return;
      }
      if (result.error?.code === "audience_changed") {
        setSendError("Your verified role changed, so this session no longer matches it. Go back and reopen the workspace to start a new session.");
        return;
      }
      if (isCanonicalRetired(result.error)) {
        setSendError(result.error?.message ?? "This canonical route has been retired.");
      } else {
        setSendError(result.error?.message ?? "The agent could not complete this request.");
      }
      return;
    }
    setTranscript((prev) => {
      const next = [...prev, { id: genKey(), sessionId, mode, inputText: text, response: result.data!, turnRequestKey: requestKey }];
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

  /**
   * F09 — the TYPED artifact action. Never a natural-language turn: the body
   * carries only the immutable source-turn reference, the stored content
   * hash, the exact plan/version the turn was drafted against, and an
   * idempotency key that every retry REUSES.
   */
  async function runAction(action: "save_draft" | "create_task" | "submit_recommendation") {
    const entry = selected >= 0 ? transcript[selected] : null;
    if (!entry?.response || !planId) return;
    const kind = ACTION_TO_KIND[action];
    const response = entry.response;
    const sourceKey = response.turnId ?? entry.turnRequestKey;

    if (kind !== "task" && !response.contentHash) {
      setSaves((prev) => ({
        ...prev,
        [sourceKey]: {
          ...prev[sourceKey],
          [kind]: { phase: "error", message: "This turn predates stored validated content and cannot back a save. Re-run the turn.", retryable: false },
        },
      }));
      return;
    }

    const actionKeyId = `${sourceKey}:${kind}`;
    let requestKey = actionKeysRef.current.get(actionKeyId);
    if (!requestKey) {
      requestKey = genKey();
      actionKeysRef.current.set(actionKeyId, requestKey);
    }

    const body: CreateAgentArtifactInput = {
      kind,
      ...(response.turnId ? { turnId: response.turnId } : { turnRequestKey: entry.turnRequestKey }),
      ...(response.contentHash ? { proposalHash: response.contentHash } : {}),
      planId,
      // The version this turn was DRAFTED against — the server compares it
      // to the current active version and answers stale_base_version when
      // the plan moved (the safe-refresh conflict flow below).
      baseVersionId: response.envelope.baseVersionId,
      requestKey,
    };

    setBusyAction(action);
    setSaves((prev) => ({ ...prev, [sourceKey]: { ...prev[sourceKey], [kind]: { phase: "pending" } } }));
    const result = await createAgentArtifact(entry.sessionId, body);
    setBusyAction(null);

    if (result.status === "success" && result.data) {
      const committed = result.data;
      setSaves((prev) => ({
        ...prev,
        [sourceKey]: {
          ...prev[sourceKey],
          [kind]: {
            phase: "committed",
            entityId: committed.entityId,
            href: committedArtifactHref(kind, learnerId, committed.entityId),
            created: committed.created,
          },
        },
      }));
      return;
    }

    const conflict = artifactConflictInfo(result.error);
    if (conflict) {
      setSaves((prev) => ({
        ...prev,
        [sourceKey]: { ...prev[sourceKey], [kind]: { phase: "conflict", activeVersionId: conflict.activeVersionId } },
      }));
      return;
    }
    if (isAccessRevoked(result.error)) {
      setAccessRevoked(true);
      return;
    }
    if (result.error?.code === "audience_changed") {
      setSaves((prev) => ({
        ...prev,
        [sourceKey]: {
          ...prev[sourceKey],
          [kind]: { phase: "error", message: "Your verified role changed — open a new session before saving.", retryable: false },
        },
      }));
      return;
    }
    setSaves((prev) => ({
      ...prev,
      [sourceKey]: {
        ...prev[sourceKey],
        [kind]: {
          phase: "error",
          message: result.error?.message ?? "That action could not be completed.",
          retryable: isArtifactRetryable(result.error),
        },
      },
    }));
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

  if (accessRevoked) {
    // F04: real per-turn reauthorization denial — the session view ends
    // honestly. An open tab is not permanent authority.
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-12 text-center" role="status">
        <Pill visual={AGENT_STATE_META.access_denied} />
        <h1 className="font-heading text-xl font-bold text-ink">This session ended</h1>
        <p className="text-[13.5px] leading-relaxed text-muted">
          Your access to this learner&apos;s records changed, so the workspace closed. Every turn
          re-checks authorization — an open tab is not permanent authority.
        </p>
        <Link
          href={backHref}
          className="inline-flex min-h-[44px] items-center rounded-input border-[1.5px] border-[#DDD1F5] px-5 text-[14px] font-extrabold text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
        >
          Back to caseload
        </Link>
      </div>
    );
  }

  const current = selected >= 0 ? transcript[selected] : null;
  const baseVersion = versions.find((v) => v.id === baseVersionId) ?? null;
  const currentStale =
    !!current?.response && !!baseVersionId && current.response.envelope.baseVersionId !== baseVersionId;
  const currentSourceKey = current?.response ? (current.response.turnId ?? current.turnRequestKey) : current?.turnRequestKey;

  return (
    <div className="flex h-[calc(100vh-64px)] min-h-[560px] flex-col">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-default px-4 py-2.5">
        <Link href={backHref} className="inline-flex min-h-[44px] items-center gap-1 text-[12.5px] font-extrabold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2">
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
        <div className="ml-2 min-w-0">
          {/* Learner identity — mandatory on every RT D2 screen. */}
          <h1 className="truncate font-heading text-[16px] font-bold text-ink">
            {learnerName ?? "Learner"} · IEP Agent workspace
          </h1>
          <p className="text-[11.5px] text-muted">Aivo Adaptive Learning Engine · IEP workspace</p>
        </div>
        <div className="ml-auto">
          {baseVersion ? (
            <VersionBanner
              state={baseVersion.state}
              versionNumber={baseVersion.versionNumber}
              effectiveStart={baseVersion.effectiveStart}
              className="px-3 py-1.5"
            />
          ) : (
            <span className="text-[12px] font-bold text-muted">Base version: {versionLabel}</span>
          )}
        </div>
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
                    className={`min-h-[44px] w-full rounded-input px-2.5 py-1.5 text-left text-[12.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${mode === m ? "bg-primary/10 text-primary" : "text-ink-2 hover:bg-surface"}`}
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
                        className={`min-h-[44px] w-full truncate rounded-input px-2.5 py-1.5 text-left text-[12px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${selected === i ? "bg-surface text-ink" : "text-muted hover:bg-surface"}`}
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
              className="mt-1.5 min-h-[44px] w-full rounded-input px-3 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
              style={{ backgroundColor: "var(--brand-600)" }}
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
          ) : current?.restoredWithoutContent && !pendingPhase ? (
            <div className="rounded-input border border-default bg-surface p-4">
              <Pill visual={AGENT_STATE_META.deterministic_fallback} />
              <p className="mt-2 text-[13px] font-bold text-ink-2">
                This turn predates stored validated content, so only its concise explanation can be
                shown. Re-run the question to get a full, saveable response.
              </p>
              {current.explanation && <p className="mt-2 text-[13px] text-ink-2">{current.explanation}</p>}
            </div>
          ) : (
            <AgentResponseCard
              audienceLabel={current?.response ? humanizeAudience(current.response.envelope.audience) : "Staff"}
              baseVersionLabel={versionLabel}
              dataAsOf={current?.response?.envelope.dataFreshAsOf ?? null}
              agentAvailable={!current?.response?.deterministicFallback}
              pendingPhase={pendingPhase}
              response={current?.response ?? null}
              staleBase={currentStale}
              onOpenCitation={(cite, label) => setDrawerCites({ cites: [cite], label })}
              onSaveDraft={() => void runAction("save_draft")}
              onCreateTask={() => void runAction("create_task")}
              onSubmitRecommendation={() => void runAction("submit_recommendation")}
              busyAction={busyAction}
              saveStates={currentSourceKey ? saves[currentSourceKey] : undefined}
              onRefreshConflict={() => void refreshVersions()}
            />
          )}
        </main>

        {/* Right: evidence drawer */}
        <div className="min-h-0 overflow-y-auto">
          <EvidenceDrawer
            cites={drawerCites?.cites ?? null}
            learnerId={learnerId}
            provenance={drawerCites?.label ?? null}
            onClose={() => setDrawerCites(null)}
            restoreFocusRef={lastCitationButtonRef}
          />
        </div>
      </div>
    </div>
  );
}
