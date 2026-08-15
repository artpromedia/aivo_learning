"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { serializeQuery, type GridFetcher, type GridPage } from "@aivo/admin-contracts/grid";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { Drawer, DrawerHeader } from "@/components/ui/Drawer";
import { Button } from "@/components/primitives";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import {
  ApprovalStateChip,
  DigestCode,
  TermStateChip,
} from "@/components/model-ops/ModelOpsBits";
import { CandidateDetailBody } from "@/components/model-ops/CandidateDetail";
import {
  CandidateDecisionActions,
  ModelOpsGatedButton,
  MutationReceiptStrip,
  type ModelOpsMutationOutcome,
} from "@/components/model-ops/ModelOpsActions";
import type { Operator } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import {
  MODEL_OPS_REASON_MIN_CHARS,
  adaptCandidateDetail,
  adaptCandidateRows,
  type ModelOpsCandidateDetail,
  type ModelOpsCandidateRow,
} from "@/lib/platform-api/model-ops-shared";
import type { ModelOpsRole } from "@/lib/rbac/model-ops";
import { COPY } from "@/copy";

/**
 * Foundation Candidates island (screen 02): AdminDataGrid over the
 * model-program candidate registry, row click → 600px drawer detail, and the
 * guarded actions (register / approve base / reject / block / revoke).
 *
 * Honesty rules carried through:
 *   · the grid's fetcher adapts through `adaptCandidateRows` — an
 *     unrecognized wire shape THROWS, so the grid shows its error+retry
 *     state, never an empty-but-plausible table;
 *   · the registry does not paginate yet: a bare list renders as ONE honest
 *     page (`total = rows.length`) — no fabricated cursors;
 *   · tri-state terms render as separate chips; `unverified` blocks like
 *     prohibited and never renders as allowed;
 *   · a missing security/compat/eval record renders "not run — never a
 *     pass", not a gap;
 *   · commercially_blocked / rejected candidates stay fully visible.
 */

type CandidateGridRow = ModelOpsCandidateRow & { id: string };

function candidatesFetcher(): GridFetcher<CandidateGridRow> {
  return async (query): Promise<GridPage<CandidateGridRow>> => {
    const params = serializeQuery(query);
    const search = params.toString();
    const res = await fetch(
      `/api/bff/model-serving/model-program/candidates${search ? `?${search}` : ""}`,
      { headers: { accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const wire: unknown = await res.json();
    // Throws on shape drift → the grid's error state (unknown ≠ empty).
    const rows = adaptCandidateRows(wire).map((r) => ({ ...r, id: r.candidateId }));
    const w = wire as Record<string, unknown>;
    const paginated = "nextCursor" in w || "prevCursor" in w || "offset" in w;
    return {
      rows,
      nextCursor: paginated && typeof w.nextCursor === "string" ? w.nextCursor : null,
      prevCursor: paginated && typeof w.prevCursor === "string" ? w.prevCursor : null,
      total: paginated ? (typeof w.total === "number" ? w.total : null) : rows.length,
      offset: paginated && typeof w.offset === "number" ? w.offset : 1,
      hiddenColumns: [],
      missingSources: [],
      asOf: typeof w.asOf === "string" ? w.asOf : new Date().toISOString(),
    };
  };
}

function ReviewCell({
  verdict,
  notRunHint,
  toneFor,
}: {
  verdict: string | null;
  notRunHint: string;
  toneFor: (v: string) => "ok" | "warn" | "danger" | "neutral";
}) {
  if (verdict == null) {
    return (
      <IntelBadge tone="neutral" title={notRunHint}>
        not run
      </IntelBadge>
    );
  }
  return <IntelBadge tone={toneFor(verdict)}>{verdict.replace(/_/g, " ")}</IntelBadge>;
}

type DetailState =
  | { phase: "loading" }
  | { phase: "unavailable"; reason: string }
  | { phase: "ready"; detail: ModelOpsCandidateDetail };

function useCandidateDetail(candidateId: string | null, reloadKey: number): DetailState | null {
  const [state, setState] = useState<DetailState | null>(null);
  useEffect(() => {
    if (candidateId == null) {
      setState(null);
      return;
    }
    let cancelled = false;
    setState({ phase: "loading" });
    (async () => {
      try {
        const res = await fetch(
          `/api/bff/model-serving/model-program/candidates/${encodeURIComponent(candidateId)}`,
          { headers: { accept: "application/json" }, cache: "no-store" },
        );
        if (!res.ok) throw new Error(`http_${res.status}`);
        const detail = adaptCandidateDetail(await res.json());
        if (!cancelled) setState({ phase: "ready", detail });
      } catch (err) {
        const reason = err instanceof Error && /^http_/.test(err.message) ? err.message : "adapter_error";
        if (!cancelled) setState({ phase: "unavailable", reason });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [candidateId, reloadKey]);
  return state;
}

/** Register-candidate neutral confirm — identity + intent + reason only. */
function RegisterCandidateDialog({
  open,
  operatorName,
  onClose,
  onSubmit,
}: {
  open: boolean;
  operatorName: string;
  onClose: () => void;
  onSubmit: (fields: { modelRef: string; displayName: string; reason: string }) => Promise<void>;
}) {
  const [modelRef, setModelRef] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return null;
  const armed =
    modelRef.trim().length > 0 && reason.trim().length >= MODEL_OPS_REASON_MIN_CHARS && !busy;
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-[min(560px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Register a foundation candidate"
      >
        <h2 className="font-heading text-lg font-semibold text-ink">
          Register a foundation candidate?
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-slate-500">
          {COPY.modelOps.candidateRegisterNote} Provider allowlist:{" "}
          <MonoCode>huggingface</MonoCode> — revision-pinned refs only.
        </p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            Model ref (revision-pinned, e.g. hf:Qwen/Qwen3-8B@&lt;commit-sha&gt;)
          </span>
          <input
            value={modelRef}
            onChange={(e) => setModelRef(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">Display name (optional)</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="off"
            className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            {COPY.modelOps.reasonLabel(MODEL_OPS_REASON_MIN_CHARS, "the candidate row")}
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="e.g. screen for the 2026-Q4 bake-off — multilingual floor focus"
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <p className="mt-3 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-2.5 text-[11.5px] font-semibold leading-relaxed text-slate-500">
          {COPY.modelOps.actingAs(operatorName)} {COPY.modelOps.receiptPromise}
        </p>
        <div className="mt-4 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>
            {COPY.destructive.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={!armed}
            onClick={async () => {
              setBusy(true);
              try {
                await onSubmit({
                  modelRef: modelRef.trim(),
                  displayName: displayName.trim(),
                  reason: reason.trim(),
                });
                onClose();
                setModelRef("");
                setDisplayName("");
                setReason("");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Working…" : "Register candidate"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CandidatesClient({
  canManage,
  role,
  operator,
}: {
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const fetcher = useMemo(() => candidatesFetcher(), []);
  const [open, setOpen] = useState<CandidateGridRow | null>(null);
  const [registering, setRegistering] = useState(false);
  const [reload, setReload] = useState(0);
  const [registerOutcome, setRegisterOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const detail = useCandidateDetail(open?.candidateId ?? null, reload);

  // Drawer.tsx deliberately leaves Esc to the parent — wire it here.
  const closeDrawer = useCallback(() => setOpen(null), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeDrawer]);

  const columns: GridColumn<CandidateGridRow>[] = [
    {
      key: "candidate",
      label: "Candidate",
      cardRole: "title",
      cell: (r) => (
        <span className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-aivo-primary/10 font-mono text-[10px] font-bold text-aivo-primary">
            {r.displayName.slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-extrabold text-ink">{r.displayName}</span>
            <span className="block truncate text-[11.5px] font-semibold text-slate-400">{r.provider}</span>
          </span>
        </span>
      ),
    },
    {
      key: "revision",
      label: "Revision · architecture",
      cell: (r) => (
        <span className="block">
          <MonoCode>rev {r.immutableRevision}</MonoCode>
          <span className="mt-0.5 block text-[11.5px] font-semibold text-slate-400">
            {r.architectureFamily} ·{" "}
            {r.parameterCountM == null ? "— params" : `${r.parameterCountM.toLocaleString()}M`} · ctx{" "}
            {r.contextLength == null ? "—" : r.contextLength.toLocaleString()}
          </span>
        </span>
      ),
    },
    {
      key: "license",
      label: "License",
      cell: (r) => (
        <span className="block">
          <span className="text-[12.5px] font-bold text-slate-600">{r.licenseIdentifier}</span>
          {r.metadataVerified ? null : (
            <span className="mt-0.5 block">
              <IntelBadge tone="warn">metadata unverified</IntelBadge>
            </span>
          )}
        </span>
      ),
    },
    {
      key: "terms",
      label: "Terms — tri-state",
      cell: (r) => (
        <span className="flex max-w-[300px] flex-wrap gap-1">
          <TermStateChip label="commercial" state={r.terms.commercialUse} />
          <TermStateChip label="derivatives" state={r.terms.derivativeModels} />
          <TermStateChip label="redistribution" state={r.terms.redistribution} />
          <TermStateChip label="output training" state={r.terms.modelOutputTraining} />
        </span>
      ),
    },
    {
      key: "security",
      label: "Security",
      cell: (r) => (
        <ReviewCell
          verdict={r.securityVerdict}
          notRunHint={COPY.modelOps.securityNotRunHint}
          toneFor={(v) => (v === "pass" ? "ok" : v === "needs_isolation" ? "warn" : v === "fail" ? "danger" : "neutral")}
        />
      ),
    },
    {
      key: "compat",
      label: "Compatibility",
      cell: (r) => (
        <ReviewCell
          verdict={r.compatVerdict}
          notRunHint={COPY.modelOps.compatNotRunHint}
          toneFor={(v) => (v === "pass" ? "ok" : v === "fail" ? "danger" : "neutral")}
        />
      ),
    },
    {
      key: "evaluation",
      label: "Evaluation",
      cell: (r) =>
        r.evaluationState == null ? (
          <IntelBadge tone="neutral" title={COPY.modelOps.evalNotRunHint}>
            not run
          </IntelBadge>
        ) : (
          <ApprovalStateChip state={r.evaluationState} />
        ),
    },
    {
      key: "approval",
      label: "Approval",
      cardRole: "badge",
      cell: (r) => <ApprovalStateChip state={r.approvalState} />,
    },
    {
      key: "digest",
      label: "Weights digest",
      cell: (r) => (r.weightsDigest ? <DigestCode digest={r.weightsDigest} /> : <span className="text-slate-300">—</span>),
    },
    {
      key: "reviewed",
      label: "Reviewed · owner",
      cell: (r) => (
        <span className="block text-[11.5px] font-semibold text-slate-500">
          {r.reviewedAt ?? "—"}
          <span className="block text-slate-400">{r.owner ?? "—"}</span>
        </span>
      ),
    },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ModelOpsGatedButton
            role={role}
            capability="candidate.register"
            variant="secondary"
            onClick={() => setRegistering(true)}
          >
            Register candidate
          </ModelOpsGatedButton>
          <span className="text-[11.5px] font-semibold text-slate-400">
            {COPY.modelOps.candidateRegisterNote}
          </span>
        </div>
      ) : null}

      <MutationReceiptStrip outcome={registerOutcome} />

      <AdminDataGrid<CandidateGridRow>
        heading="Foundation candidates"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.displayName}
        canManage={canManage}
        onRowClick={(r) => setOpen(r)}
        emptyTitle="No foundation candidates registered"
        emptyBody={COPY.modelOps.candidateRegisterNote}
        reloadKey={reload}
      />

      <Drawer open={open != null} onClose={closeDrawer} width={600}>
        {open ? (
          <>
            <DrawerHeader onClose={closeDrawer}>
              <div className="flex flex-wrap items-center gap-2">
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">
                  {open.candidateId}
                </MonoCode>
                <span className="font-heading text-[17px] font-semibold text-ink">
                  {open.displayName}
                </span>
                <ApprovalStateChip state={open.approvalState} />
              </div>
              <div className="mt-1 text-[12px] font-semibold text-slate-400">
                {open.provider} · rev <MonoCode>{open.immutableRevision}</MonoCode> ·{" "}
                {open.licenseIdentifier}
              </div>
            </DrawerHeader>

            {canManage ? (
              <div className="border-b border-plane-100 px-[22px] py-4">
                <CandidateDecisionActions
                  candidateId={open.candidateId}
                  displayName={open.displayName}
                  role={role}
                  operator={operator}
                  onMutated={() => setReload((n) => n + 1)}
                />
              </div>
            ) : null}

            {detail == null || detail.phase === "loading" ? (
              <div role="status" aria-label="Loading candidate detail" className="space-y-2 p-6">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="h-9 animate-pulse rounded-lg bg-plane-100" />
                ))}
              </div>
            ) : detail.phase === "unavailable" ? (
              <div className="px-[22px] py-8 text-center text-[13px] font-semibold text-freshness-unavailable">
                {COPY.modelOps.candidateDetailUnavailable}{" "}
                <MonoCode className="text-red-600">{detail.reason.toUpperCase()}</MonoCode>
              </div>
            ) : (
              <CandidateDetailBody detail={detail.detail} />
            )}
          </>
        ) : null}
      </Drawer>

      <RegisterCandidateDialog
        open={registering}
        operatorName={operator.name}
        onClose={() => setRegistering(false)}
        onSubmit={async (fields) => {
          const res = await bffMutate<{ candidate?: { candidateId?: string }; receipt?: { ref?: string; id?: string; event?: string; actor?: string; at?: string } }>(
            "POST",
            "model-serving/model-program/candidates",
            {
              modelRef: fields.modelRef,
              provider: "huggingface",
              ...(fields.displayName ? { displayName: fields.displayName } : {}),
              reason: fields.reason,
            },
          );
          if (res.status === "success") {
            const r = res.data?.receipt;
            setRegisterOutcome({
              action: "Register candidate",
              target: res.data?.candidate?.candidateId ?? fields.modelRef,
              receipt: r ? { ref: r.ref ?? r.id, event: r.event, actor: r.actor, at: r.at } : null,
            });
            setReload((n) => n + 1);
          } else {
            setRegisterOutcome({
              action: "Register candidate",
              target: fields.modelRef,
              receipt: null,
              error: res.status === "error" ? res.error : "EMPTY_RESPONSE",
            });
          }
        }}
      />
    </>
  );
}
