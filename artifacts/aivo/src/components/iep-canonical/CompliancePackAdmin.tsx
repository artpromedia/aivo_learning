"use client";

/**
 * Compliance-Pack Admin — design_handoff_iep_agent
 * `01-information-architecture.md` `/admin/district/compliance-packs`.
 *
 * List (`listIepCompliancePacks`) → detail (`getIepCompliancePack`) → the
 * legal-review approval form (`approveIepCompliancePack`). State vocabulary
 * is the closed `CompliancePackState` (draft → legal_review → approved →
 * scheduled → active → rolled_back → retired) — `COMPLIANCE_PACK_STATE_META`
 * is the ONE map this screen renders from; an unrecognized state string
 * falls back to a neutral chip that names itself verbatim, never coerced.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. HUMAN-TYPED-NAME-APPROVAL-FORM: `approverName` is a plain text field
 *      the reviewer types themselves — never pre-filled from the signed-in
 *      session — and the form states, in the UI itself, that iep-svc
 *      rejects a service account or AI actor for this action.
 *   2. Approve is offered ONLY on `draft`/`legal_review` packs; every other
 *      state renders read-only.
 *   3. The fictional US-ZZ pack's "fictional — conformance testing only"
 *      name renders in a prominent, impossible-to-miss banner — never just
 *      inline list text a reader could skim past.
 */
import * as React from "react";
import {
  approveCompliancePack,
  getCompliancePack,
  listCompliancePacks,
  isCanonicalNotEnabled,
  type ApproveCompliancePackInput,
  type CompliancePackWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { COMPLIANCE_PACK_STATE_META } from "./tokens";
import type { StateVisual } from "./tokens";

function packStateMeta(state: string): StateVisual {
  return (COMPLIANCE_PACK_STATE_META as Record<string, StateVisual>)[state] ?? { glyph: "○", label: state, text: "#64748B", bg: "#F1F5F9" };
}

const LAYER_LABELS: Record<string, string> = {
  federal_baseline: "Federal baseline",
  state_required: "State required",
  district_policy: "District policy",
  recommended_practice: "Recommended practice",
};

export function CompliancePackAdmin() {
  const r = useResult(() => listCompliancePacks(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[1120px] p-5">
        <AdminPageHeader title="Compliance packs" />
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-md border border-default bg-surface" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    return (
      <div className="mx-auto max-w-[1120px] p-5">
        <AdminPageHeader title="Compliance packs" />
        {isCanonicalNotEnabled(r.error) ? (
          <NotEnabledState />
        ) : (
          <div className="max-w-lg">
            <ErrorState title="Could not load compliance packs" onRetry={r.reload} />
          </div>
        )}
      </div>
    );
  }

  const packs = r.data ?? [];

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-5 p-5">
      <AdminPageHeader
        title="Compliance packs"
        description="Jurisdiction rule layers — federal baseline, state, district, and recommended-practice."
        actions={<Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />}
      />

      {packs.length === 0 ? (
        <EmptyState title="No compliance packs yet" body="A federal-baseline pack seeds automatically for a new tenant; none has landed here yet." />
      ) : (
        <div className={selectedId ? "grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]" : ""}>
          <ul className="overflow-hidden rounded-md border border-default bg-card divide-y divide-default">
            {packs.map((p) => (
              <PackRow key={p.id} pack={p} selected={p.id === selectedId} onSelect={() => setSelectedId(p.id === selectedId ? null : p.id)} />
            ))}
          </ul>
          {selectedId && <PackDetail id={selectedId} onChanged={r.reload} />}
        </div>
      )}
    </div>
  );
}

function PackRow({ pack, selected, onSelect }: { pack: CompliancePackWire; selected: boolean; onSelect: () => void }) {
  const fictional = pack.jurisdiction === "US-ZZ" || pack.name.toLowerCase().includes("fictional");
  return (
    <li className={selected ? "bg-surface" : "bg-card"}>
      {fictional && (
        <div role="alert" className="mb-2.5 rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900">
          ⚠ {pack.name} — conformance testing only. This pack cites no real statute and must never be presented as
          guidance on any actual state&apos;s IEP law.
        </div>
      )}
      <button
        type="button"
        onClick={onSelect}
        className="w-full rounded-sm px-4 py-3 text-left hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-action"
        aria-expanded={selected}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-muted-faint">{pack.jurisdiction}</span>
          <span className="text-sm font-extrabold text-ink">{pack.name}</span>
          <span className="rounded-sm bg-surface px-2 py-0.5 text-xs font-bold text-muted">{LAYER_LABELS[pack.layer] ?? pack.layer}</span>
          <span className="font-mono text-xs text-muted-faint">v{pack.version}</span>
          <Pill visual={packStateMeta(pack.state)} />
        </div>
      </button>
    </li>
  );
}

function PackDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const r = useResult(() => getCompliancePack(id), [id]);
  if (r.status === "loading") return <p className="text-xs text-muted">Loading pack detail…</p>;
  if (r.status === "error" || !r.data) {
    return (
      <div className="max-w-md">
        <ErrorState title="Could not load pack detail" onRetry={r.reload} />
      </div>
    );
  }
  const pack = r.data;
  const canApprove = pack.state === "draft" || pack.state === "legal_review";

  return (
    <section aria-labelledby="pack-detail-heading" className="rounded-md border border-default bg-card p-4">
      <h2 id="pack-detail-heading" className="text-base font-extrabold text-ink">
        {pack.name}
      </h2>
      <p className="mt-0.5 text-xs text-muted-faint">
        Source authority: {pack.sourceAuthority || "not stated"}
      </p>

      <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold text-muted-faint">Layer</dt>
          <dd className="text-sm font-bold text-ink-2">{LAYER_LABELS[pack.layer] ?? pack.layer}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-muted-faint">Effective period</dt>
          <dd className="text-sm font-bold text-ink-2">
            {pack.effectiveStart ? `${pack.effectiveStart}${pack.effectiveEnd ? ` – ${pack.effectiveEnd}` : " – open"}` : "not yet effective"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-muted-faint">Timeline rules</dt>
          <dd className="text-sm font-bold text-ink-2">{pack.timelineRules.length}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-muted-faint">Required sections</dt>
          <dd className="text-sm font-bold text-ink-2">{pack.requiredSections.length}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <h3 className="text-xs font-extrabold text-ink">Legal review</h3>
        {pack.legalReview ? (
          <dl className="mt-1.5 grid gap-1.5 text-xs">
            <div>
              <dt className="inline font-bold text-muted">Approver: </dt>
              <dd className="inline text-ink-2">
                {pack.legalReview.approverName} ({pack.legalReview.approverRole})
              </dd>
            </div>
            <div>
              <dt className="inline font-bold text-muted">Approved: </dt>
              <dd className="inline text-ink-2">{new Date(pack.legalReview.approvedAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="inline font-bold text-muted">Source documents: </dt>
              <dd className="inline text-ink-2">{pack.legalReview.sourceDocuments.join(", ") || "none listed"}</dd>
            </div>
            <div>
              <dt className="inline font-bold text-muted">Limitations: </dt>
              <dd className="inline text-ink-2">{pack.legalReview.limitations || "none stated"}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-1 text-xs text-muted-faint">No legal review has been recorded for this pack yet.</p>
        )}
      </div>

      {canApprove ? (
        <ApprovalForm packId={pack.id} onApproved={onChanged} />
      ) : (
        <p role="status" className="mt-4 rounded-input border border-default bg-surface px-3.5 py-2.5 text-xs font-semibold text-muted-strong">
          This pack is {packStateMeta(pack.state).label.toLowerCase()} — the legal-review approval action is only offered on
          draft or legal-review packs.
        </p>
      )}
    </section>
  );
}

function ApprovalForm({ packId, onApproved }: { packId: string; onApproved: () => void }) {
  const [approverName, setApproverName] = React.useState("");
  const [approverRole, setApproverRole] = React.useState("");
  const [sourceDocsText, setSourceDocsText] = React.useState("");
  const [effectiveStart, setEffectiveStart] = React.useState("");
  const [effectiveEnd, setEffectiveEnd] = React.useState("");
  const [limitations, setLimitations] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<{ kind: "success" | "error"; message: string } | null>(null);

  const sourceDocuments = sourceDocsText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const valid = approverName.trim().length > 0 && approverRole.trim().length > 0 && effectiveStart && limitations.trim().length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setResult(null);
    const input: ApproveCompliancePackInput = {
      approverName: approverName.trim(),
      approverRole: approverRole.trim(),
      sourceDocuments,
      effectivePeriod: { start: effectiveStart, ...(effectiveEnd ? { end: effectiveEnd } : {}) },
      limitations: limitations.trim(),
    };
    try {
      const res = await approveCompliancePack(packId, input);
      if (res.status === "success") {
        setResult({ kind: "success", message: "Pack approved and moved through legal review." });
        onApproved();
      } else {
        setResult({ kind: "error", message: res.error?.message ?? "Could not approve this pack." });
      }
    } catch {
      setResult({ kind: "error", message: "Could not reach the canonical IEP plane." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-5 border-t border-default pt-4">
      <h3 className="text-sm font-extrabold text-ink">Legal-review approval</h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-faint">
        This gate requires an authenticated human holding the district-admin role and compliance authority. A
        service account or AI actor is rejected by iep-svc regardless of what this form submits — the approver
        name below must be typed by the human doing the review, never pre-filled.
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="cp-approver-name" className="block text-xs font-bold text-ink-2">
            Approver name (required) — type your own name
          </label>
          <input
            id="cp-approver-name"
            value={approverName}
            onChange={(e) => setApproverName(e.target.value)}
            autoComplete="off"
            className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
        <div>
          <label htmlFor="cp-approver-role" className="block text-xs font-bold text-ink-2">
            Approver role (required)
          </label>
          <input
            id="cp-approver-role"
            value={approverRole}
            onChange={(e) => setApproverRole(e.target.value)}
            placeholder="e.g. District Compliance Officer"
            className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
        <div>
          <label htmlFor="cp-eff-start" className="block text-xs font-bold text-ink-2">
            Effective start (required)
          </label>
          <input
            id="cp-eff-start"
            type="date"
            value={effectiveStart}
            onChange={(e) => setEffectiveStart(e.target.value)}
            className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
        <div>
          <label htmlFor="cp-eff-end" className="block text-xs font-bold text-ink-2">
            Effective end (optional)
          </label>
          <input
            id="cp-eff-end"
            type="date"
            value={effectiveEnd}
            onChange={(e) => setEffectiveEnd(e.target.value)}
            className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
      </div>

      <div className="mt-3">
        <label htmlFor="cp-source-docs" className="block text-xs font-bold text-ink-2">
          Source documents (one per line)
        </label>
        <textarea
          id="cp-source-docs"
          value={sourceDocsText}
          onChange={(e) => setSourceDocsText(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
        />
      </div>

      <div className="mt-3">
        <label htmlFor="cp-limitations" className="block text-xs font-bold text-ink-2">
          Limitations (required) — what this review does NOT cover
        </label>
        <textarea
          id="cp-limitations"
          value={limitations}
          onChange={(e) => setLimitations(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
        />
      </div>

      <button
        type="submit"
        disabled={busy || !valid}
        className="mt-3.5 rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {busy ? "Approving…" : "Approve pack"}
      </button>

      {result && (
        <p role={result.kind === "error" ? "alert" : "status"} className={`mt-2.5 text-xs font-bold ${result.kind === "error" ? "text-journey-status-failure-fg" : "text-emerald-700"}`}>
          {result.message}
        </p>
      )}
    </form>
  );
}
