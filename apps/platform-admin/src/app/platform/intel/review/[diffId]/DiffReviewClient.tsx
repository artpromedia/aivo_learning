"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Sparkles, X } from "lucide-react";
import { PageHeader } from "@/components/primitives";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { GatedButton, IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { IntelConfirmDialog, type IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import { bffMutate } from "@/lib/platform-api/client";
import { canIntel, requiresCaption, type IntelRole } from "@/lib/rbac/intel";
import type { IntelDiffRow } from "@/lib/platform-api/intel";
import { cn } from "@/lib/cn";

/**
 * The three-panel semantic-diff review: change sections (center), review
 * state + approval rail (right). Every AI-proposed mapping is visibly
 * PROPOSED — "Not a decision until a reviewer accepts it" — and the durable
 * decision is the diff-level accept/reject recorded by identity-svc. The
 * publication rail is a SEPARATE gate: approve, then publish (typed
 * `PUBLISH ON`), then roll back (typed `ROLLBACK ON`), each with its own
 * receipt.
 */

interface ChangeEntry {
  key: string;
  section: string;
  kind: "added" | "removed" | "changed";
  title: string;
  anchor: string | null;
  before: string | null;
  after: string | null;
  aiMapping: string | null;
  aiConfidence: number | null;
}

function sectionEntries(doc: any): ChangeEntry[] {
  if (doc == null || typeof doc !== "object") return [];
  const out: ChangeEntry[] = [];
  const push = (
    section: string,
    kind: ChangeEntry["kind"],
    arr: any[] | undefined,
    titleOf: (c: any) => string,
  ) => {
    for (const [i, c] of (arr ?? []).entries()) {
      const beforeText = c?.before?.officialText ?? c?.before?.official_text ?? null;
      const afterText = c?.after?.officialText ?? c?.after?.official_text ?? null;
      out.push({
        key: `${section}:${i}:${c?.upstreamId ?? titleOf(c)}`,
        section,
        kind,
        title: titleOf(c),
        anchor: c?.officialCode ?? c?.upstreamId ?? null,
        before: beforeText != null ? String(beforeText) : c?.before != null ? JSON.stringify(c.before) : null,
        after: afterText != null ? String(afterText) : c?.after != null ? JSON.stringify(c.after) : null,
        aiMapping:
          c?.after?.subject ?? c?.subject
            ? `${c?.after?.subject ?? c?.subject}${c?.after?.gradeBand ? ` · ${c.after.gradeBand}` : ""}`
            : null,
        aiConfidence: typeof c?.confidence === "number" ? c.confidence : null,
      });
    }
  };
  push("Standards added", "added", doc.standardsAdded, (c) => c?.officialCode ?? c?.upstreamId ?? "standard");
  push("Standards removed", "removed", doc.standardsRemoved, (c) => c?.officialCode ?? c?.upstreamId ?? "standard");
  push("Statements changed", "changed", doc.statementsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "statement");
  push("Grade mappings changed", "changed", doc.gradeMappingsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "mapping");
  push("Subject mappings changed", "changed", doc.subjectMappingsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "mapping");
  push("Prerequisites changed", "changed", doc.prerequisitesChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "prerequisites");
  if (doc.licenseChanged) {
    out.push({
      key: "license",
      section: "Licence changed",
      kind: "changed",
      title: "Licence block",
      anchor: null,
      before: doc.licenseBefore ? JSON.stringify(doc.licenseBefore) : null,
      after: doc.licenseAfter ? JSON.stringify(doc.licenseAfter) : null,
      aiMapping: null,
      aiConfidence: null,
    });
  }
  return out;
}

export function DiffReviewClient(props: {
  diff: IntelDiffRow;
  document: any;
  documentUnavailableReason: string | null;
  sourceLabel: string;
  intelRole: IntelRole;
  operatorName: string;
}) {
  return (
    <IntelReceiptHost>
      <DiffReviewInner {...props} />
    </IntelReceiptHost>
  );
}

function DiffReviewInner({ diff, document: doc, documentUnavailableReason, sourceLabel, intelRole, operatorName }: {
  diff: IntelDiffRow;
  document: any;
  documentUnavailableReason: string | null;
  sourceLabel: string;
  intelRole: IntelRole;
  operatorName: string;
}) {
  const entries = useMemo(() => sectionEntries(doc), [doc]);
  const [decisions, setDecisions] = useState<Record<string, "accepted" | "rejected">>({});
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<IntelConfirmConfig | null>(null);
  const [reviewState, setReviewState] = useState(diff.reviewState);
  const [busy, setBusy] = useState(false);
  const { push } = useIntelReceipts();

  const canReview = canIntel(intelRole, "review.decide");
  const canPublish = canIntel(intelRole, "version.publish");
  const decided = Object.keys(decisions).length;
  const allDecided = entries.length > 0 && decided === entries.length;
  const anyRejected = Object.values(decisions).includes("rejected");
  const impact = diff.impactCounts ?? {};
  const nowUtc = () => new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

  async function submitDecision(decision: "accepted" | "rejected") {
    setBusy(true);
    try {
      const res = await bffMutate("POST", `identity/api/platform/curriculum-sync/diffs/${diff.id}/review`, {
        decision,
        note:
          note.trim() ||
          `${decision} · worksheet: ${Object.values(decisions).filter((d) => d === "accepted").length}/${entries.length} changes accepted`,
      });
      if (res.status === "success" || res.status === "empty") {
        setReviewState(decision);
        push({
          action: `Diff ${decision}`,
          target: `${sourceLabel} · diff ${diff.id.slice(0, 8)}`,
          receiptId: `rcp_${Date.now().toString(36)}`,
          atUtc: nowUtc(),
          actor: operatorName,
        });
      } else {
        push({
          action: "FAILED — review decision",
          target: (res as any).error ?? "request refused",
          receiptId: "no-receipt",
          atUtc: nowUtc(),
          actor: operatorName,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  function versionAction(kind: "approve" | "publish" | "rollback") {
    const vid = diff.candidateVersionId;
    const configs: Record<typeof kind, IntelConfirmConfig> = {
      approve: {
        title: "Approve candidate version?",
        body: "Approval records that a human reviewed this candidate. It does not publish.",
        tone: "warn",
        impact: ["The candidate becomes APPROVED and eligible for publication.", "Nothing serves until a separate publish decision."],
        recovery: ["An approved candidate can still be rejected before publication via reparse/replacement."],
        rolesCaption: requiresCaption("version.publish"),
        confirmLabel: "Approve candidate",
        onConfirm: (reason) => runVersion("approve", vid, { reason }),
      },
      publish: {
        title: "Publish this version now?",
        body: "Publication swaps the serving version for every scope assigned to this source.",
        tone: "danger",
        impact: [
          "The candidate becomes the PUBLISHED version and starts serving.",
          "Every active assignment window resolves to it on next read.",
          "District admins see the change summary you record here.",
        ],
        recovery: [
          "Roll back to the prior published version from this rail (typed ROLLBACK ON).",
          "Historical lesson provenance keeps pointing at the superseded version forever.",
        ],
        affected: [
          { label: "Districts", value: String(impact.districts ?? "—") },
          { label: "Schools", value: String(impact.schools ?? "—") },
          { label: "Assignments", value: String(impact.activeAssignments ?? "—") },
          { label: "≈Learners", value: String(impact.learners ?? "—") },
        ],
        typedKeyword: "PUBLISH ON",
        rolesCaption: requiresCaption("version.publish"),
        confirmLabel: "Publish now",
        onConfirm: (reason) => runVersion("publish", vid, { changeSummary: reason }),
      },
      rollback: {
        title: "Roll back the published version?",
        body: "Rollback returns serving to the prior published version for every assigned scope.",
        tone: "danger",
        impact: [
          "The current published version stops serving.",
          "The rollback target resumes serving immediately.",
        ],
        recovery: ["Publishing again is a NEW publish decision with its own review + approval."],
        affected: [
          { label: "Districts", value: String(impact.districts ?? "—") },
          { label: "Schools", value: String(impact.schools ?? "—") },
          { label: "Assignments", value: String(impact.activeAssignments ?? "—") },
          { label: "≈Learners", value: String(impact.learners ?? "—") },
        ],
        typedKeyword: "ROLLBACK ON",
        rolesCaption: requiresCaption("version.publish"),
        confirmLabel: "Roll back",
        onConfirm: (reason) => runVersion("rollback", vid, { reason }),
      },
    };
    setConfirm(configs[kind]);
  }

  async function runVersion(action: string, versionId: string, body: Record<string, string>) {
    const res = await bffMutate("POST", `identity/api/platform/curriculum-sync/versions/${versionId}/${action}`, body);
    push({
      action:
        res.status === "success" || res.status === "empty"
          ? action === "approve" ? "Candidate approved" : action === "publish" ? "Version published" : "Version rolled back"
          : `FAILED — ${action}`,
      target: `${sourceLabel} · version ${versionId.slice(0, 8)}${res.status === "error" ? `: ${(res as any).error ?? "refused"}` : ""}`,
      receiptId: `rcp_${Date.now().toString(36)}`,
      atUtc: nowUtc(),
      actor: operatorName,
    });
  }

  return (
    <>
      <div className="mb-4">
        <Link
          href="/platform/intel/review"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-400 hover:text-slate-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to queue
        </Link>
      </div>
      <PageHeader
        title="Semantic diff"
        subtitle={`${sourceLabel} · candidate ${diff.candidateVersionId.slice(0, 8)} · diff sha256:${(diff.diffSha256 ?? "").slice(0, 10)}…`}
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        {/* Change cards */}
        <div className="space-y-3">
          {doc == null ? (
            <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
              The semantic diff document could not be read
              {documentUnavailableReason ? (
                <MonoCode className="ml-1.5 text-red-600">{documentUnavailableReason.toUpperCase()}</MonoCode>
              ) : null}
              . Change counts below come from the diff row; the full change detail is unavailable —
              not empty.
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-slate-400">
              This diff carries no semantic content changes ({diff.changeOrigin.replace(/_/g, " ")}).
            </div>
          ) : (
            entries.map((entry) => {
              const decision = decisions[entry.key];
              return (
                <article key={entry.key} className="rounded-[20px] border border-plane-200 bg-white p-4 shadow-sm">
                  <header className="flex flex-wrap items-center gap-2">
                    <IntelBadge tone={entry.kind === "added" ? "ok" : entry.kind === "removed" ? "danger" : "warn"}>
                      {entry.kind.toUpperCase()}
                    </IntelBadge>
                    <span className="font-bold text-ink">{entry.title}</span>
                    <span className="text-[11.5px] font-semibold text-slate-400">{entry.section}</span>
                    {entry.anchor ? <MonoCode>{entry.anchor}</MonoCode> : null}
                    <span className="ml-auto">
                      <IntelBadge tone={decision === "accepted" ? "ok" : decision === "rejected" ? "danger" : "neutral"}>
                        {decision ?? "Undecided"}
                      </IntelBadge>
                    </span>
                  </header>
                  {(entry.before != null || entry.after != null) && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-plane-100 bg-plane-50/60 p-3">
                        <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Published</div>
                        <div className={cn("mt-1 text-[12.5px] font-semibold leading-relaxed", entry.before ? "bg-amber-50 text-slate-700" : "text-slate-300")}>
                          {entry.before ?? "— not present —"}
                        </div>
                      </div>
                      <div className="rounded-xl border border-plane-100 p-3">
                        <div className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Candidate</div>
                        <div className={cn("mt-1 text-[12.5px] font-semibold leading-relaxed", entry.after ? "bg-emerald-50 text-slate-700" : "text-slate-300")}>
                          {entry.after ?? "— removed —"}
                        </div>
                      </div>
                    </div>
                  )}
                  {entry.aiMapping ? (
                    <div className="mt-3 rounded-xl border-t-2 border-dashed border-aivo-primary/40 bg-aivo-primary/5 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-aivo-primary/10 px-2 py-0.5 text-[10.5px] font-extrabold text-aivo-primary">
                          <Sparkles className="h-3 w-3" aria-hidden /> AI-PROPOSED MAPPING
                        </span>
                        <span className="text-[12.5px] font-bold text-slate-600">{entry.aiMapping}</span>
                        {entry.aiConfidence != null ? (
                          <span
                            className={cn(
                              "text-[12px] font-extrabold",
                              entry.aiConfidence >= 0.8 ? "text-emerald-700" : entry.aiConfidence >= 0.6 ? "text-amber-700" : "text-red-700",
                            )}
                          >
                            {(entry.aiConfidence * 100).toFixed(0)}%
                          </span>
                        ) : null}
                        <span className="ml-auto text-[10.5px] font-semibold text-slate-400">
                          Not a decision until a reviewer accepts it
                        </span>
                      </div>
                    </div>
                  ) : null}
                  {canReview ? (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        aria-pressed={decision === "accepted"}
                        onClick={() => setDecisions((d) => ({ ...d, [entry.key]: "accepted" }))}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[12.5px] font-bold ring-1 ring-inset transition",
                          decision === "accepted"
                            ? "bg-emerald-600 text-white ring-emerald-600"
                            : "text-emerald-700 ring-emerald-200 hover:bg-emerald-50",
                        )}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden /> Accept
                      </button>
                      <button
                        type="button"
                        aria-pressed={decision === "rejected"}
                        onClick={() => setDecisions((d) => ({ ...d, [entry.key]: "rejected" }))}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[12.5px] font-bold ring-1 ring-inset transition",
                          decision === "rejected"
                            ? "bg-red-600 text-white ring-red-600"
                            : "text-red-700 ring-red-200 hover:bg-red-50",
                        )}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden /> Reject
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </div>

        {/* Review state + approval rail */}
        <aside className="h-fit space-y-4 xl:sticky xl:top-4">
          <section className="rounded-[20px] border border-plane-200 bg-white p-4 shadow-sm">
            <h2 className="font-heading text-sm font-semibold text-ink">Review state</h2>
            <dl className="mt-2 space-y-1.5 text-[12.5px] font-semibold text-slate-500">
              <div className="flex justify-between"><dt>Worksheet decided</dt><dd className="tabular-nums text-ink">{decided} / {entries.length}</dd></div>
              <div className="flex justify-between"><dt>Diff decision</dt><dd><IntelBadge tone={reviewState === "accepted" ? "ok" : reviewState === "rejected" ? "danger" : "neutral"}>{reviewState}</IntelBadge></dd></div>
              <div className="flex justify-between"><dt>Change origin</dt><dd className="text-ink">{diff.changeOrigin.replace(/_/g, " ")}</dd></div>
            </dl>
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-amber-700">Impact if published</div>
              <div className="mt-1 grid grid-cols-2 gap-1 text-[12px] font-bold text-amber-800">
                <span>{String(impact.districts ?? "—")} districts</span>
                <span>{String(impact.schools ?? "—")} schools</span>
                <span>{String(impact.activeAssignments ?? "—")} assignments</span>
                <span>≈{String(impact.learners ?? "—")} learners</span>
              </div>
              <div className="mt-1 text-[10.5px] font-semibold text-amber-700">Aggregate counts only — no learner identities in this plane.</div>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-[11px] font-bold text-slate-500">Reviewer note (recorded with the decision)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                disabled={!canReview || reviewState !== "pending"}
                className="w-full resize-y rounded-xl border border-plane-200 px-3 py-2 text-[12.5px] outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20 disabled:bg-plane-50"
              />
            </label>
            <div className="mt-3 grid gap-2">
              <GatedButton
                role={intelRole}
                capability="review.decide"
                variant="primary"
                disabled={busy || reviewState !== "pending" || (entries.length > 0 && !allDecided) || anyRejected}
                onClick={() => { void submitDecision("accepted"); }}
              >
                {reviewState === "accepted" ? "Diff accepted" : "Accept diff (submit for approval)"}
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="review.decide"
                variant="secondary"
                disabled={busy || reviewState !== "pending" || note.trim().length === 0}
                onClick={() => { void submitDecision("rejected"); }}
              >
                Reject diff (note required)
              </GatedButton>
              {entries.length > 0 && !allDecided && reviewState === "pending" ? (
                <p className="text-[11px] font-semibold text-slate-400">
                  Submit enables when every shown change is decided; a single rejected change rejects
                  the diff (the durable decision is diff-level).
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-[20px] border border-plane-200 bg-white p-4 shadow-sm">
            <h2 className="font-heading text-sm font-semibold text-ink">Publication</h2>
            <p className="mt-1 text-[11.5px] font-semibold leading-snug text-slate-400">
              Separate gate, separate actor, separate receipt. The publish gate FAILS CLOSED without
              an accepted diff.
            </p>
            <div className="mt-3 grid gap-2">
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="secondary"
                disabled={reviewState !== "accepted"}
                onClick={() => versionAction("approve")}
              >
                Approve candidate
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="primary"
                disabled={reviewState !== "accepted"}
                onClick={() => versionAction("publish")}
              >
                Publish now…
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="danger"
                onClick={() => versionAction("rollback")}
              >
                Roll back published version…
              </GatedButton>
            </div>
            {!canPublish ? (
              <p className="mt-2 text-[11px] font-semibold text-slate-400">{requiresCaption("version.publish")}</p>
            ) : null}
          </section>
        </aside>
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Diff <MonoCode>{diff.id}</MonoCode> · created {diff.createdAt?.slice(0, 16).replace("T", " ") ?? "—"}
          </span>
          <span>Review: + Curriculum Reviewer · Approve/publish/rollback: Platform Admin, Curriculum Ops Manager</span>
        </ConsoleFooter>
      </div>

      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
