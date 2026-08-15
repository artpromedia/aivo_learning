"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/primitives";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { DigestCode } from "@/components/model-ops/ModelOpsBits";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import {
  adaptCandidateRows,
  adaptEvalSuiteRows,
  adaptManifestRows,
  truncateDigest,
  type ModelOpsCandidateRow,
  type ModelOpsEvalSuiteRow,
  type ModelOpsManifestRow,
} from "@/lib/platform-api/model-ops-shared";
import {
  DESIGN_RECIPE_TO_PROGRAM,
  WIZARD_ARTIFACT_OPTIONS,
  WIZARD_ARTIFACT_STORAGE_URI,
  WIZARD_CHECKPOINT_OPTIONS,
  WIZARD_FAMILY_OPTIONS,
  WIZARD_GPU_PROFILES,
  WIZARD_PURPOSE_MIN_CHARS,
  WIZARD_RECIPES,
  WIZARD_STEP_BLURBS,
  WIZARD_STEP_LABELS,
  campaignWizardBlockers,
  emptyWizardDraft,
  wizardCanSubmit,
  type CampaignWizardContext,
  type CampaignWizardDraft,
} from "@/lib/platform-api/model-ops-wizard";
import { canModelOps, type ModelOpsRole } from "@/lib/rbac/model-ops";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Campaign-builder wizard (spec 07 — normative): 1020×700 modal, left step
 * rail with FREE navigation (validation surfaces at Review, it never blocks
 * browsing), draft id requested at open, ten steps with the exact field /
 * pin / blocker semantics, live blocker list + acknowledgment + submit at
 * Review. Submission ≠ launch: the server answers `awaiting human approval`
 * (0 of 2) and the requester cannot self-approve (server-enforced; the UI
 * states it). Read-only roles browse the whole flow but cannot submit.
 *
 * Honesty rules:
 *   · candidate / manifest / suite options are LIVE reads — a source read
 *     failure disables ONLY its step, with the reason and a Retry;
 *   · GPU estimates render only when the backend supplies a measured one —
 *     today none does, so every profile says "no measured estimate — the
 *     backend supplies one at queue time" (NEVER an invented completion
 *     time);
 *   · the submitted panel renders exclusively from the server's response.
 */

// ---------------------------------------------------------------------------
// Per-step live reads (loading | unavailable+retry | ready)
// ---------------------------------------------------------------------------

export type WizardRead<T> =
  | { phase: "loading" }
  | { phase: "unavailable"; reason: string }
  | { phase: "ready"; rows: T[] };

async function readWizardSource<T>(path: string, adapt: (w: unknown) => T[]): Promise<WizardRead<T>> {
  try {
    const res = await fetch(`/api/bff/${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return { phase: "unavailable", reason: `http_${res.status}` };
    return { phase: "ready", rows: adapt(await res.json()) };
  } catch (err) {
    const reason =
      err instanceof Error && /wire shape unrecognized/.test(err.message)
        ? "adapter_error"
        : "network";
    return { phase: "unavailable", reason };
  }
}

function useWizardSource<T>(
  open: boolean,
  path: string,
  adapt: (w: unknown) => T[],
  initial?: WizardRead<T>,
): [WizardRead<T>, () => void] {
  const [state, setState] = useState<WizardRead<T>>(initial ?? { phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || initial != null) return;
    let cancelled = false;
    setState({ phase: "loading" });
    void readWizardSource(path, adapt).then((r) => {
      if (!cancelled) setState(r);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, path, attempt, initial]);
  return [state, () => setAttempt((n) => n + 1)];
}

// ---------------------------------------------------------------------------
// Option card (radio/checkbox row — screen 06 anatomy)
// ---------------------------------------------------------------------------

interface WizardOption {
  id: string;
  label: string;
  desc: ReactNode;
  meta?: string | null;
  mono?: boolean;
  disabled?: boolean;
  /** Red per-option reason line — a blocked option stays visible with it. */
  reason?: string | null;
}

function OptionCards({
  options,
  selectedIds,
  multi,
  onToggle,
}: {
  options: WizardOption[];
  selectedIds: string[];
  multi: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="flex max-w-[660px] flex-col gap-2" role={multi ? "group" : "radiogroup"}>
      {options.map((o) => {
        const selected = selectedIds.includes(o.id);
        return (
          <div
            key={o.id}
            role={multi ? "checkbox" : "radio"}
            aria-checked={selected}
            aria-disabled={o.disabled === true}
            tabIndex={o.disabled ? -1 : 0}
            onClick={() => {
              if (!o.disabled) onToggle(o.id);
            }}
            onKeyDown={(e) => {
              if (!o.disabled && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onToggle(o.id);
              }
            }}
            className={cn(
              "flex items-start gap-3 rounded-[14px] border px-3.5 py-3",
              selected ? "border-aivo-primary bg-aivo-primary/[0.06]" : "border-plane-200 bg-white",
              o.disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex h-[17px] w-[17px] shrink-0 items-center justify-center text-[11px] font-extrabold text-white",
                multi ? "rounded-md" : "rounded-full",
                selected
                  ? "bg-aivo-primary shadow-[inset_0_0_0_1.5px_#7C3AED]"
                  : "bg-white shadow-[inset_0_0_0_1.5px_#CBD5E1]",
              )}
            >
              {selected ? "✓" : ""}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span
                  className={cn(
                    "text-[12.5px] font-extrabold text-ink",
                    o.mono && "font-mono",
                  )}
                >
                  {o.label}
                </span>
                {o.meta ? (
                  <span className="text-[10.5px] font-bold text-aivo-primary">{o.meta}</span>
                ) : null}
              </div>
              <div className="mt-0.5 text-[11.5px] font-semibold leading-relaxed text-slate-500">
                {o.desc}
              </div>
              {o.reason ? (
                <div className="mt-1 text-[11px] font-bold text-red-700">{o.reason}</div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Per-step read failure panel: disables ONLY this step, names the reason. */
function StepUnavailable({
  what,
  reason,
  onRetry,
}: {
  what: string;
  reason: string;
  onRetry: () => void;
}) {
  return (
    <div className="max-w-[660px] rounded-[14px] border border-plane-200 bg-white px-4 py-6 text-center">
      <p className="text-[12.5px] font-semibold text-freshness-unavailable">
        {COPY.modelOps.wizardStepUnavailable(what)}{" "}
        <MonoCode className="text-red-600">{reason.toUpperCase()}</MonoCode>
      </p>
      <div className="mt-3">
        <Button variant="secondary" onClick={onRetry}>
          {COPY.data.retry}
        </Button>
      </div>
    </div>
  );
}

function StepLoading({ what }: { what: string }) {
  return (
    <div role="status" aria-label={`Loading ${what}`} className="max-w-[660px] space-y-2">
      <span className="sr-only">Loading {what} — nothing shown here is data.</span>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-[14px] bg-plane-100 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Submission wire response (rendered VERBATIM — receipts only from response)
// ---------------------------------------------------------------------------

interface WizardSubmitWire {
  campaign?: { campaignId?: string; status?: string; approvals?: unknown[] };
  campaignId?: string;
  state?: string;
  approvalsRequired?: number;
  approvalsRecorded?: number;
  reservation?: string;
  receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string };
}

// ---------------------------------------------------------------------------
// The wizard
// ---------------------------------------------------------------------------

export function CampaignWizard({
  open,
  onClose,
  canManage,
  role,
  operator,
  initialStep = 0,
  initialCandidates,
  initialManifests,
  initialSuites,
}: {
  open: boolean;
  onClose: () => void;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
  /** Test/deep-link hook — steps are freely navigable by design. */
  initialStep?: number;
  /** Test hooks: pre-resolved reads (node render tests have no fetch). */
  initialCandidates?: WizardRead<ModelOpsCandidateRow>;
  initialManifests?: WizardRead<ModelOpsManifestRow>;
  initialSuites?: WizardRead<ModelOpsEvalSuiteRow>;
}) {
  const [step, setStep] = useState(initialStep);
  const [draft, setDraft] = useState<CampaignWizardDraft>(emptyWizardDraft);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<WizardSubmitWire | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stepUp = useStepUp(operator);

  const [candidates, retryCandidates] = useWizardSource(
    open,
    "model-serving/model-program/candidates",
    adaptCandidateRows,
    initialCandidates,
  );
  const [manifests, retryManifests] = useWizardSource(
    open,
    "model-serving/model-program/manifests",
    adaptManifestRows,
    initialManifests,
  );
  const [suites, retrySuites] = useWizardSource(
    open,
    "model-serving/model-program/eval-suites",
    adaptEvalSuiteRows,
    initialSuites,
  );

  // Draft id is the SERVER's — requested once at open; when the registry
  // does not serve drafts the header says the id is assigned at submission
  // (an honest absence, never an invented TC number).
  useEffect(() => {
    if (!open || draftId != null) return;
    let cancelled = false;
    void bffMutate<{ draftId?: string; campaignId?: string }>(
      "POST",
      "model-serving/model-program/campaigns/drafts",
      {},
    ).then((res) => {
      if (cancelled || res.status !== "success") return;
      const id = res.data?.draftId ?? res.data?.campaignId;
      if (typeof id === "string") setDraftId(id);
    });
    return () => {
      cancelled = true;
    };
  }, [open, draftId]);

  const patch = useCallback(
    (p: Partial<CampaignWizardDraft>) => setDraft((d) => ({ ...d, ...p })),
    [],
  );

  // Esc closes (a draft discards silently — only a submission is audited).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const manifestRows = manifests.phase === "ready" ? manifests.rows : [];
  const candidateRows = candidates.phase === "ready" ? candidates.rows : [];
  const suiteRows = suites.phase === "ready" ? suites.rows : [];

  // Blocker context derives from the REAL manifest read — never fixed ids.
  const ctx: CampaignWizardContext = {
    safetyManifestIds: manifestRows
      .filter(
        (m) =>
          (m.role != null && /preference|safety/i.test(m.role)) ||
          (m.purpose != null && /safety/i.test(m.purpose)),
      )
      .map((m) => m.manifestId),
    approvedIepManifestIds: manifestRows
      .filter(
        (m) =>
          (m.status === "dataset_approved" || m.status === "approved") &&
          [m.family, m.tutorScope, m.manifestId, m.purpose].some(
            (v) => v != null && /iep/i.test(v),
          ),
      )
      .map((m) => m.manifestId),
    // No backend serves measured GPU estimates yet — the cost-cap blocker
    // fires only against a measurement, never an invented number.
    measuredMaxUsd: null,
  };
  const blockers = campaignWizardBlockers(draft, ctx);
  const submitArmed = wizardCanSubmit(draft, ctx, canManage && canModelOps(role, "campaign.launch"));

  const stepComplete = [
    draft.purpose.trim().length >= WIZARD_PURPOSE_MIN_CHARS,
    draft.baseCandidateId != null,
    draft.recipe != null,
    draft.manifestIds.length > 0,
    draft.suiteVersion != null,
    true,
    true,
    true,
    draft.costCapUsd.trim().length > 0,
    false,
  ];

  const selectedCandidate = candidateRows.find((c) => c.candidateId === draft.baseCandidateId) ?? null;
  const selectedSuite = suiteRows.find((s) => s.suiteVersion === draft.suiteVersion) ?? null;
  const selectedGpu = WIZARD_GPU_PROFILES.find((g) => g.id === draft.gpuProfileId)!;

  async function submit() {
    if (!submitArmed || busy || draft.recipe == null) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await stepUp.run("model_campaign.submit", async () => {
        const res = await bffMutate<WizardSubmitWire>("POST", "model-serving/model-program/campaigns", {
          ...(draftId ? { draftId } : {}),
          purpose: draft.purpose.trim(),
          family: draft.family,
          baseCandidateId: draft.baseCandidateId,
          // The design's 8 recipe names ride `recipe`; the program's ids
          // (TRAINING_RECIPE_IDS — 9 of them) ride `recipeIds` per the
          // documented mapping in model-ops-wizard.ts.
          recipe: draft.recipe,
          recipeIds: DESIGN_RECIPE_TO_PROGRAM[draft.recipe!],
          manifestIds: draft.manifestIds,
          suiteVersion: draft.suiteVersion,
          ...(selectedSuite?.state === "superseded" && draft.supersededSuiteReason.trim()
            ? { supersededSuiteReason: draft.supersededSuiteReason.trim() }
            : {}),
          gpuProfileId: draft.gpuProfileId,
          checkpointPolicy: draft.checkpointPolicy,
          artifactPolicy: draft.artifactPolicy,
          storageUri: WIZARD_ARTIFACT_STORAGE_URI,
          costCapUsd: draft.costCapUsd ? Number(draft.costCapUsd) : null,
          acknowledged: true,
        });
        if (res.status === "success") {
          setSubmitted(res.data ?? {});
        } else if (res.status === "error" && res.error !== "step_up_required") {
          setSubmitError(res.error);
        } else if (res.status === "empty") {
          setSubmitted({});
        }
        return res;
      });
    } finally {
      setBusy(false);
    }
  }

  const submittedRows: { k: string; v: ReactNode }[] = [];
  if (submitted) {
    const id = submitted.campaign?.campaignId ?? submitted.campaignId;
    if (id) submittedRows.push({ k: "Campaign", v: <MonoCode>{id} · draft submitted</MonoCode> });
    submittedRows.push({
      k: "Action",
      v: <MonoCode>campaign.submitted_for_approval</MonoCode>,
    });
    const state = submitted.state ?? submitted.campaign?.status;
    if (state) {
      const recorded =
        submitted.approvalsRecorded ?? (Array.isArray(submitted.campaign?.approvals) ? submitted.campaign?.approvals.length : null);
      const required = submitted.approvalsRequired ?? 2;
      submittedRows.push({
        k: "State",
        v: `${state.replace(/_/g, " ")}${recorded == null ? "" : ` — ${recorded} of ${required} approvals`} · nothing is queued or running yet`,
      });
    }
    if (selectedCandidate?.weightsDigest || draft.manifestIds.length > 0 || draft.suiteVersion) {
      submittedRows.push({
        k: "Pins",
        v: (
          <MonoCode>
            {selectedCandidate?.weightsDigest
              ? `${truncateDigest(selectedCandidate.weightsDigest)} (base) · `
              : ""}
            {draft.manifestIds.join(", ")}
            {draft.suiteVersion ? ` · suite ${draft.suiteVersion}` : ""}
          </MonoCode>
        ),
      });
    }
    if (submitted.reservation) submittedRows.push({ k: "Reservation", v: submitted.reservation });
    if (submitted.receipt?.actor) {
      submittedRows.push({
        k: "Performed by",
        v: `${submitted.receipt.actor} · recorded on the audit event`,
      });
    }
    if (submitted.receipt?.at) submittedRows.push({ k: "When", v: <MonoCode>{submitted.receipt.at}</MonoCode> });
    if (submitted.receipt?.ref ?? submitted.receipt?.id) {
      submittedRows.push({
        k: "Receipt",
        v: <MonoCode>{submitted.receipt?.ref ?? submitted.receipt?.id}</MonoCode>,
      });
    }
  }

  const reviewRows: { k: string; v: ReactNode }[] = [
    { k: "Purpose", v: draft.purpose.trim() || "—" },
    {
      k: "Model family",
      v: WIZARD_FAMILY_OPTIONS.find((f) => f.id === draft.family)?.label ?? draft.family,
    },
    {
      k: "Base lineage",
      v: selectedCandidate ? (
        <>
          {selectedCandidate.displayName} @ rev{" "}
          <MonoCode>{selectedCandidate.immutableRevision}</MonoCode>
          {selectedCandidate.weightsDigest ? (
            <>
              {" "}
              · <DigestCode digest={selectedCandidate.weightsDigest} />
            </>
          ) : null}
        </>
      ) : (
        "none selected"
      ),
    },
    {
      k: "Recipe",
      v: draft.recipe ? (
        <>
          <MonoCode>{draft.recipe}</MonoCode>{" "}
          <span className="text-slate-400">
            (program: {DESIGN_RECIPE_TO_PROGRAM[draft.recipe].join(" + ")})
          </span>
        </>
      ) : (
        "none selected"
      ),
    },
    {
      k: "Dataset manifests",
      v: draft.manifestIds.length > 0 ? draft.manifestIds.join(" · ") : "none selected",
    },
    {
      k: "Evaluation suite",
      v: selectedSuite ? (
        <>
          eval-suite {selectedSuite.suiteVersion}
          {selectedSuite.corpusDigest ? (
            <>
              {" "}
              · corpus <DigestCode digest={selectedSuite.corpusDigest} />
            </>
          ) : null}
          {selectedSuite.runtimeImageDigest ? <> · runtime {selectedSuite.runtimeImageDigest}</> : null}
          {selectedSuite.state === "superseded" ? (
            <span className="text-amber-700"> · superseded — selection recorded with reason</span>
          ) : null}
        </>
      ) : (
        "none selected"
      ),
    },
    { k: "GPU profile", v: `${selectedGpu.label} — ${COPY.modelOps.wizardNoMeasuredEstimate}` },
    {
      k: "Checkpoint policy",
      v: WIZARD_CHECKPOINT_OPTIONS.find((c) => c.id === draft.checkpointPolicy)?.label ?? "—",
    },
    {
      k: "Artifact & storage",
      v: `${WIZARD_ARTIFACT_OPTIONS.find((a) => a.id === draft.artifactPolicy)?.label ?? "—"} · ${WIZARD_ARTIFACT_STORAGE_URI}`,
    },
    {
      k: "Cost guardrail",
      v: draft.costCapUsd
        ? `$${Number(draft.costCapUsd).toLocaleString("en-US")} cap · auto-cancel, checkpoint retained`
        : "no cap set",
    },
    { k: "Required approvers", v: COPY.modelOps.wizardApproversRow },
  ];

  function stepBody(): ReactNode {
    if (submitted) {
      return (
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden
              >
                <path d="M12 8v4M12 16h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z" />
              </svg>
            </span>
            <div>
              <h3 className="font-heading text-[17px] font-semibold text-ink">
                {COPY.modelOps.wizardSubmittedTitle}
              </h3>
              <p className="mt-0.5 text-[11.5px] font-semibold text-slate-400">
                {COPY.modelOps.wizardSubmittedBody}
              </p>
            </div>
          </div>
          <div className="mt-4 max-w-[720px] overflow-hidden rounded-[14px] border border-plane-100">
            {submittedRows.map((r) => (
              <div key={r.k} className="flex gap-3.5 border-b border-plane-50 px-3.5 py-2">
                <span className="w-[140px] shrink-0 pt-px text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-slate-400">
                  {r.k}
                </span>
                <span className="min-w-0 text-[12px] font-bold leading-relaxed text-slate-700">
                  {r.v}
                </span>
              </div>
            ))}
          </div>
          {submitted.receipt == null ? (
            <p className="mt-3 max-w-[720px] text-[11.5px] font-semibold text-slate-400">
              {COPY.modelOps.noReceiptBlock}
            </p>
          ) : null}
        </div>
      );
    }

    switch (step) {
      case 0:
        return (
          <>
            <label className="mb-3.5 block max-w-[660px]">
              <span className="mb-1.5 block text-[11.5px] font-extrabold text-slate-600">
                {COPY.modelOps.wizardPurposeLabel}
              </span>
              <input
                value={draft.purpose}
                onChange={(e) => patch({ purpose: e.target.value })}
                className="w-full rounded-xl border border-plane-200 px-3 py-2.5 text-[13px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
              />
            </label>
            <OptionCards
              multi={false}
              options={WIZARD_FAMILY_OPTIONS.map((f) => ({ ...f }))}
              selectedIds={[draft.family]}
              onToggle={(id) => patch({ family: id as CampaignWizardDraft["family"] })}
            />
          </>
        );
      case 1:
        if (candidates.phase === "loading") return <StepLoading what="base-model candidates" />;
        if (candidates.phase === "unavailable") {
          return (
            <StepUnavailable what="base-model candidate" reason={candidates.reason} onRetry={retryCandidates} />
          );
        }
        if (candidateRows.length === 0) {
          return (
            <p className="max-w-[660px] text-[12.5px] font-semibold text-slate-400">
              No foundation candidates registered — register and approve a base before drafting a
              campaign.
            </p>
          );
        }
        return (
          <OptionCards
            multi={false}
            options={candidateRows.map((c) => ({
              id: c.candidateId,
              label: c.displayName,
              desc: (
                <>
                  {c.architectureFamily} ·{" "}
                  {c.parameterCountM == null ? "— params" : `${c.parameterCountM.toLocaleString()}M`} ·{" "}
                  {c.licenseIdentifier}
                  {c.weightsDigest ? (
                    <>
                      {" "}
                      · weights <DigestCode digest={c.weightsDigest} />
                    </>
                  ) : null}{" "}
                  · rev <MonoCode>{c.immutableRevision}</MonoCode>
                </>
              ),
              meta: c.approvalState,
              disabled: c.approvalState !== "approved_base",
              reason:
                c.approvalState !== "approved_base"
                  ? COPY.modelOps.wizardNotSelectable(c.approvalState)
                  : null,
            }))}
            selectedIds={draft.baseCandidateId ? [draft.baseCandidateId] : []}
            onToggle={(id) => patch({ baseCandidateId: id })}
          />
        );
      case 2:
        return (
          <OptionCards
            multi={false}
            options={WIZARD_RECIPES.map((r) => ({ id: r.id, label: r.id, mono: true, desc: r.desc }))}
            selectedIds={draft.recipe ? [draft.recipe] : []}
            onToggle={(id) => patch({ recipe: id as CampaignWizardDraft["recipe"] })}
          />
        );
      case 3:
        if (manifests.phase === "loading") return <StepLoading what="dataset manifests" />;
        if (manifests.phase === "unavailable") {
          return (
            <StepUnavailable what="dataset manifests" reason={manifests.reason} onRetry={retryManifests} />
          );
        }
        if (manifestRows.length === 0) {
          return (
            <p className="max-w-[660px] text-[12.5px] font-semibold text-slate-400">
              No dataset manifests registered — manifests are created by the governed build
              pipeline, never assembled here.
            </p>
          );
        }
        return (
          <OptionCards
            multi
            options={manifestRows.map((m) => {
              const selectable = m.status === "dataset_approved" || m.status === "approved";
              return {
                id: m.manifestId,
                label: `${m.name} · ${m.manifestId}`,
                desc: (
                  <>
                    {m.purpose ?? "—"}
                    {m.tokenCount != null ? <> · {m.tokenCount.toLocaleString()} tokens</> : null}
                    {m.contentDigest ? (
                      <>
                        {" "}
                        · digest <DigestCode digest={m.contentDigest} />
                      </>
                    ) : null}
                  </>
                ),
                meta: m.status,
                disabled: !selectable,
                reason: selectable
                  ? null
                  : `${COPY.modelOps.wizardNotSelectable(m.status)}${m.approvedBy ? ` (${m.approvedBy})` : ""}`,
              };
            })}
            selectedIds={draft.manifestIds}
            onToggle={(id) =>
              patch({
                manifestIds: draft.manifestIds.includes(id)
                  ? draft.manifestIds.filter((x) => x !== id)
                  : [...draft.manifestIds, id],
              })
            }
          />
        );
      case 4:
        if (suites.phase === "loading") return <StepLoading what="evaluation suites" />;
        if (suites.phase === "unavailable") {
          return (
            <StepUnavailable what="evaluation suite" reason={suites.reason} onRetry={retrySuites} />
          );
        }
        if (suiteRows.length === 0) {
          return (
            <p className="max-w-[660px] text-[12.5px] font-semibold text-slate-400">
              No evaluation suites registered — a campaign cannot pin a suite that does not exist.
            </p>
          );
        }
        return (
          <>
            <OptionCards
              multi={false}
              options={suiteRows.map((s) => {
                const blocked = s.state !== "current" && s.state !== "superseded";
                return {
                  id: s.suiteVersion,
                  label: `eval-suite ${s.suiteVersion}${s.state === "current" ? " (current)" : ""}`,
                  desc: (
                    <>
                      {s.corpusDigest ? (
                        <>
                          Pinned corpus <DigestCode digest={s.corpusDigest} />
                        </>
                      ) : (
                        "corpus digest not served"
                      )}
                      {s.runtimeImageDigest ? <> · runtime {s.runtimeImageDigest}</> : null}
                      {s.codeSha ? (
                        <>
                          {" "}
                          · code <MonoCode>{s.codeSha.slice(0, 7)}</MonoCode>
                        </>
                      ) : null}
                      {s.note ? <> · {s.note}</> : null}
                    </>
                  ),
                  meta: s.state === "current" ? "recommended" : s.state,
                  disabled: blocked,
                  reason: blocked
                    ? (s.note ?? "blocked — requires Responsible AI approval before it can be selected")
                    : s.state === "superseded"
                      ? "superseded — selecting it is recorded with a reason"
                      : null,
                };
              })}
              selectedIds={draft.suiteVersion ? [draft.suiteVersion] : []}
              onToggle={(id) => patch({ suiteVersion: id })}
            />
            {selectedSuite?.state === "superseded" ? (
              <label className="mt-3 block max-w-[660px]">
                <span className="mb-1.5 block text-[11.5px] font-extrabold text-slate-600">
                  {COPY.modelOps.wizardSupersededReasonLabel}
                </span>
                <input
                  value={draft.supersededSuiteReason}
                  onChange={(e) => patch({ supersededSuiteReason: e.target.value })}
                  className="w-full rounded-xl border border-plane-200 px-3 py-2.5 text-[13px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
                />
              </label>
            ) : null}
          </>
        );
      case 5:
        return (
          <OptionCards
            multi={false}
            options={WIZARD_GPU_PROFILES.map((g) => ({
              id: g.id,
              label: g.label,
              desc: g.facts,
              meta: g.blockedReason ? "blocked" : COPY.modelOps.wizardNoMeasuredEstimate,
              disabled: g.blockedReason != null,
              reason: g.blockedReason,
            }))}
            selectedIds={[draft.gpuProfileId]}
            onToggle={(id) => patch({ gpuProfileId: id as CampaignWizardDraft["gpuProfileId"] })}
          />
        );
      case 6:
        return (
          <OptionCards
            multi={false}
            options={WIZARD_CHECKPOINT_OPTIONS.map((c) => ({ ...c }))}
            selectedIds={[draft.checkpointPolicy]}
            onToggle={(id) => patch({ checkpointPolicy: id as CampaignWizardDraft["checkpointPolicy"] })}
          />
        );
      case 7:
        return (
          <>
            <OptionCards
              multi={false}
              options={WIZARD_ARTIFACT_OPTIONS.map((a) => ({ ...a }))}
              selectedIds={[draft.artifactPolicy]}
              onToggle={(id) => patch({ artifactPolicy: id as CampaignWizardDraft["artifactPolicy"] })}
            />
            <p className="mt-3 max-w-[660px] rounded-xl border border-plane-100 bg-plane-50/60 px-3.5 py-2.5 text-[11.5px] font-semibold text-slate-500">
              {COPY.modelOps.wizardStorageFixed(WIZARD_ARTIFACT_STORAGE_URI)}
            </p>
          </>
        );
      case 8:
        return (
          <div className="max-w-[660px]">
            <label className="block max-w-[260px]">
              <span className="mb-1.5 block text-[11.5px] font-extrabold text-slate-600">
                {COPY.modelOps.wizardCostLabel}
              </span>
              <input
                value={draft.costCapUsd}
                onChange={(e) => patch({ costCapUsd: e.target.value.replace(/[^0-9]/g, "") })}
                inputMode="numeric"
                className="w-full rounded-xl border border-plane-200 px-3 py-2.5 font-mono text-[14px] font-extrabold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
              />
            </label>
            <div className="mt-2.5 rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-2.5 text-[11.5px] font-semibold leading-relaxed text-slate-500">
              Selected profile: {selectedGpu.label} — {COPY.modelOps.wizardNoMeasuredEstimate}.{" "}
              {COPY.modelOps.wizardCostSemantics}
            </div>
          </div>
        );
      case 9:
        return (
          <div className="max-w-[720px]">
            {blockers.length > 0 ? (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5">
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-red-700">
                  {COPY.modelOps.wizardBlockersHeading}
                </div>
                <ul className="mt-1">
                  {blockers.map((b) => (
                    <li key={b} className="mt-1 text-[11.5px] font-bold leading-relaxed text-red-800">
                      • {b}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mb-3">
                <IntelBadge tone="ok">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />{" "}
                  {COPY.modelOps.wizardNoBlockers}
                </IntelBadge>
              </div>
            )}
            <div className="overflow-hidden rounded-[14px] border border-plane-100">
              {reviewRows.map((r) => (
                <div key={r.k} className="flex gap-3.5 border-b border-plane-50 px-3.5 py-2">
                  <span className="w-[150px] shrink-0 pt-px text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-slate-400">
                    {r.k}
                  </span>
                  <span className="min-w-0 text-[12px] font-bold leading-relaxed text-slate-700">
                    {r.v}
                  </span>
                </div>
              ))}
            </div>
            <div
              role="checkbox"
              aria-checked={draft.acknowledged}
              tabIndex={0}
              onClick={() => patch({ acknowledged: !draft.acknowledged })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  patch({ acknowledged: !draft.acknowledged });
                }
              }}
              className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-plane-200 bg-white px-3.5 py-2.5 hover:bg-plane-50"
            >
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold text-white",
                  draft.acknowledged
                    ? "bg-aivo-primary shadow-[inset_0_0_0_1.5px_#7C3AED]"
                    : "bg-white shadow-[inset_0_0_0_1.5px_#CBD5E1]",
                )}
              >
                {draft.acknowledged ? "✓" : ""}
              </span>
              <span className="text-[12px] font-semibold leading-relaxed text-slate-600">
                {COPY.modelOps.wizardAck}
              </span>
            </div>
            {!canManage || !canModelOps(role, "campaign.launch") ? (
              <p className="mt-2.5 text-[11.5px] font-bold text-amber-700">
                {COPY.modelOps.wizardReadOnly}
              </p>
            ) : null}
            {submitError ? (
              <p className="mt-2.5 text-[11.5px] font-bold text-red-700">
                FAILED — {submitError}. No draft is known to have been submitted.
              </p>
            ) : null}
          </div>
        );
      default:
        return null;
    }
  }

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={COPY.modelOps.wizardTitle}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[min(700px,calc(100vh-56px))] w-[min(1020px,100%)] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-plane-100 px-[22px] py-4">
          <div>
            <div className="font-heading text-lg font-semibold text-ink">
              {COPY.modelOps.wizardTitle}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
              {COPY.modelOps.wizardDraftLine(draftId)}
            </div>
          </div>
          <span className="ml-auto rounded-full bg-plane-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-slate-600 shadow-[inset_0_0_0_1px_#E2E8F0]">
            {COPY.modelOps.wizardStepOf(step + 1)}
          </span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-plane-100 text-slate-500 hover:bg-plane-200"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Body: rail + step */}
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="Wizard steps — freely navigable"
            className="w-[252px] shrink-0 overflow-y-auto border-r border-plane-100 bg-[#FCFCFD] px-2.5 py-3"
          >
            {WIZARD_STEP_LABELS.map((label, i) => {
              const active = i === step && !submitted;
              const done = stepComplete[i] || submitted != null;
              return (
                <button
                  key={label}
                  type="button"
                  aria-current={active ? "step" : undefined}
                  onClick={() => {
                    if (!submitted) setStep(i);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-aivo-primary/[0.06]",
                    active && "bg-aivo-primary/[0.08]",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold",
                      done
                        ? "bg-emerald-50 text-emerald-700 shadow-[inset_0_0_0_1px_#A7F3D0]"
                        : active
                          ? "bg-aivo-primary text-white"
                          : "bg-white text-slate-500 shadow-[inset_0_0_0_1px_#E2E8F0]",
                    )}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  <span
                    className={cn(
                      "text-[12px] leading-tight",
                      active ? "font-extrabold text-ink" : "font-semibold text-slate-500",
                    )}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
            {!submitted ? (
              <>
                <h3 className="font-heading text-[17px] font-semibold text-ink">
                  {WIZARD_STEP_LABELS[step]}
                </h3>
                <p className="mb-3.5 mt-1 max-w-[640px] text-[12px] font-semibold leading-relaxed text-slate-500">
                  {WIZARD_STEP_BLURBS[step]}
                </p>
              </>
            ) : null}
            {stepBody()}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center gap-2.5 border-t border-plane-100 px-[22px] py-3">
          <span className="flex-1 text-[11px] font-semibold text-slate-400">
            {COPY.modelOps.wizardFooterNote}
          </span>
          {!submitted && step > 0 ? (
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))}>
              Back
            </Button>
          ) : null}
          {!submitted && step < 9 ? (
            <Button variant="primary" onClick={() => setStep((s) => Math.min(9, s + 1))}>
              Continue
            </Button>
          ) : null}
          {!submitted && step === 9 ? (
            <Button variant="primary" disabled={!submitArmed || busy} onClick={submit}>
              {busy ? "Working…" : "Submit for approval"}
            </Button>
          ) : null}
          {submitted ? (
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          ) : null}
        </div>
      </div>
      {/* Step-up dialog rides inside this stacking context (so it layers
          above the wizard) — stop propagation so its clicks never close the
          wizard underneath a pending verification. */}
      <div onClick={(e) => e.stopPropagation()}>{stepUp.node}</div>
    </div>
  );
}
