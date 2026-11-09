"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, Check, Sparkles, X } from "lucide-react";
import { PageHeader } from "@/components/primitives";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { GatedButton, IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { IntelConfirmDialog, type IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import { bffMutate } from "@/lib/platform-api/client";
import { canIntel, requiresCaption, type IntelRole, type IntelRoleTranslator } from "@/lib/rbac/intel";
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
  push("standardsAdded", "added", doc.standardsAdded, (c) => c?.officialCode ?? c?.upstreamId ?? "standard");
  push("standardsRemoved", "removed", doc.standardsRemoved, (c) => c?.officialCode ?? c?.upstreamId ?? "standard");
  push("statementsChanged", "changed", doc.statementsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "statement");
  push("gradeMappingsChanged", "changed", doc.gradeMappingsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "mapping");
  push("subjectMappingsChanged", "changed", doc.subjectMappingsChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "mapping");
  push("prerequisitesChanged", "changed", doc.prerequisitesChanged, (c) => c?.officialCode ?? c?.upstreamId ?? "prerequisites");
  if (doc.licenseChanged) {
    out.push({
      key: "license",
      section: "licenseChanged",
      kind: "changed",
      title: "license",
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
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  const t = useTranslations("platformB.intelPages.diffReview");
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
          t("worksheetNote", { decision, accepted: Object.values(decisions).filter((d) => d === "accepted").length, total: entries.length }),
      });
      if (res.status === "success" || res.status === "empty") {
        setReviewState(decision);
        push({
          action: t(decision === "accepted" ? "receipts.diffAccepted" : "receipts.diffRejected"),
          target: `${sourceLabel} · diff ${diff.id.slice(0, 8)}`,
          receiptId: `rcp_${Date.now().toString(36)}`,
          atUtc: nowUtc(),
          actor: operatorName,
        });
      } else {
        push({
          action: t("receipts.reviewFailed"),
          target: (res as any).error ?? t("receipts.refused"),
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
        title: t("approve.title"),
        body: t("approve.body"),
        tone: "warn",
        impact: [t("approve.impact1"), t("approve.impact2")],
        recovery: [t("approve.recovery")],
        rolesCaption: requiresCaption("version.publish", roleT),
        confirmLabel: t("approve.confirm"),
        onConfirm: (reason) => runVersion("approve", vid, { reason }),
      },
      publish: {
        title: t("publish.title"),
        body: t("publish.body"),
        tone: "danger",
        impact: [
          t("publish.impact1"),
          t("publish.impact2"),
          t("publish.impact3"),
        ],
        recovery: [t("publish.recovery1"), t("publish.recovery2")],
        affected: [
          { label: t("affected.districts"), value: String(impact.districts ?? "—") },
          { label: t("affected.schools"), value: String(impact.schools ?? "—") },
          { label: t("affected.assignments"), value: String(impact.activeAssignments ?? "—") },
          { label: t("affected.learners"), value: String(impact.learners ?? "—") },
        ],
        typedKeyword: "PUBLISH ON",
        rolesCaption: requiresCaption("version.publish", roleT),
        confirmLabel: t("publish.confirm"),
        onConfirm: (reason) => runVersion("publish", vid, { changeSummary: reason }),
      },
      rollback: {
        title: t("rollback.title"),
        body: t("rollback.body"),
        tone: "danger",
        impact: [
          t("rollback.impact1"),
          t("rollback.impact2"),
        ],
        recovery: [t("rollback.recovery")],
        affected: [
          { label: t("affected.districts"), value: String(impact.districts ?? "—") },
          { label: t("affected.schools"), value: String(impact.schools ?? "—") },
          { label: t("affected.assignments"), value: String(impact.activeAssignments ?? "—") },
          { label: t("affected.learners"), value: String(impact.learners ?? "—") },
        ],
        typedKeyword: "ROLLBACK ON",
        rolesCaption: requiresCaption("version.publish", roleT),
        confirmLabel: t("rollback.confirm"),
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
          ? action === "approve" ? t("receipts.approved") : action === "publish" ? t("receipts.published") : t("receipts.rolledBack")
          : t("receipts.failed", { action }),
      target: `${sourceLabel} · ${t("receipts.version", { id: versionId.slice(0, 8) })}${res.status === "error" ? `: ${(res as any).error ?? t("receipts.refusedShort")}` : ""}`,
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
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {t("backToQueue")}
        </Link>
      </div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle", { source: sourceLabel, candidate: diff.candidateVersionId.slice(0, 8), sha: (diff.diffSha256 ?? "").slice(0, 10) })}
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        {/* Change cards */}
        <div className="space-y-3">
          {doc == null ? (
            <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
              {t("docUnavailable")}
              {documentUnavailableReason ? (
                <MonoCode className="ml-1.5 text-red-700">{documentUnavailableReason.toUpperCase()}</MonoCode>
              ) : null}
              {t("docUnavailableDetail")}
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-slate-500">
              {t("noChanges", { origin: diff.changeOrigin.replace(/_/g, " ") })}
            </div>
          ) : (
            entries.map((entry) => {
              const decision = decisions[entry.key];
              return (
                <article key={entry.key} className="rounded-lg border border-plane-200 bg-white p-4 ">
                  <header className="flex flex-wrap items-center gap-2">
                    <IntelBadge tone={entry.kind === "added" ? "ok" : entry.kind === "removed" ? "danger" : "warn"}>
                      {entry.kind.toUpperCase()}
                    </IntelBadge>
                    <span className="font-bold text-ink">{entry.key === "license" ? t("licenceBlock") : entry.title}</span>
                    <span className="text-xs font-semibold text-slate-500">{t(`sections.${entry.section}`)}</span>
                    {entry.anchor ? <MonoCode>{entry.anchor}</MonoCode> : null}
                    <span className="ml-auto">
                      <IntelBadge tone={decision === "accepted" ? "ok" : decision === "rejected" ? "danger" : "neutral"}>
                        {t(`decision.${decision ?? "undecided"}`)}
                      </IntelBadge>
                    </span>
                  </header>
                  {(entry.before != null || entry.after != null) && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-plane-100 bg-plane-50/60 p-3">
                        <div className="text-xs font-extrabold text-slate-500">{t("published")}</div>
                        <div className={cn("mt-1 text-xs font-semibold leading-relaxed", entry.before ? "bg-amber-50 text-slate-700" : "text-slate-500")}>
                          {entry.before ?? t("notPresent")}
                        </div>
                      </div>
                      <div className="rounded-xl border border-plane-100 p-3">
                        <div className="text-xs font-extrabold text-slate-500">{t("candidate")}</div>
                        <div className={cn("mt-1 text-xs font-semibold leading-relaxed", entry.after ? "bg-emerald-50 text-slate-700" : "text-slate-500")}>
                          {entry.after ?? t("removed")}
                        </div>
                      </div>
                    </div>
                  )}
                  {entry.aiMapping ? (
                    <div className="mt-3 rounded-xl border-t-2 border-dashed border-aivo-primary/40 bg-aivo-primary/5 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-aivo-primary/10 px-2 py-0.5 text-xs font-extrabold text-aivo-primary">
                          <Sparkles className="h-3 w-3" aria-hidden /> {t("aiProposed")}
                        </span>
                        <span className="text-xs font-bold text-slate-600">{entry.aiMapping}</span>
                        {entry.aiConfidence != null ? (
                          <span
                            className={cn(
                              "text-xs font-extrabold",
                              entry.aiConfidence >= 0.8 ? "text-emerald-700" : entry.aiConfidence >= 0.6 ? "text-amber-700" : "text-red-700",
                            )}
                          >
                            {(entry.aiConfidence * 100).toFixed(0)}%
                          </span>
                        ) : null}
                        <span className="ml-auto text-xs font-semibold text-slate-500">
                          {t("aiNotDecision")}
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
                          "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ring-1 ring-inset transition",
                          decision === "accepted"
                            ? "bg-emerald-600 text-white ring-emerald-600"
                            : "text-emerald-700 ring-emerald-200 hover:bg-emerald-50",
                        )}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden /> {t("accept")}
                      </button>
                      <button
                        type="button"
                        aria-pressed={decision === "rejected"}
                        onClick={() => setDecisions((d) => ({ ...d, [entry.key]: "rejected" }))}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold ring-1 ring-inset transition",
                          decision === "rejected"
                            ? "bg-red-600 text-white ring-red-600"
                            : "text-red-700 ring-red-200 hover:bg-red-50",
                        )}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden /> {t("reject")}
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
          <section className="rounded-lg border border-plane-200 bg-white p-4 ">
            <h2 className="font-heading text-sm font-semibold text-ink">{t("reviewState")}</h2>
            <dl className="mt-2 space-y-1.5 text-xs font-semibold text-slate-500">
              <div className="flex justify-between"><dt>{t("worksheetDecided")}</dt><dd className="tabular-nums text-ink">{decided} / {entries.length}</dd></div>
              <div className="flex justify-between"><dt>{t("diffDecision")}</dt><dd><IntelBadge tone={reviewState === "accepted" ? "ok" : reviewState === "rejected" ? "danger" : "neutral"}>{t(`decision.${reviewState}`)}</IntelBadge></dd></div>
              <div className="flex justify-between"><dt>{t("changeOrigin")}</dt><dd className="text-ink">{diff.changeOrigin.replace(/_/g, " ")}</dd></div>
            </dl>
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="text-xs font-extrabold text-amber-700">{t("impactIfPublished")}</div>
              <div className="mt-1 grid grid-cols-2 gap-1 text-xs font-bold text-amber-800">
                <span>{t("impact.districts", { n: String(impact.districts ?? "—") })}</span>
                <span>{t("impact.schools", { n: String(impact.schools ?? "—") })}</span>
                <span>{t("impact.assignments", { n: String(impact.activeAssignments ?? "—") })}</span>
                <span>{t("impact.learners", { n: String(impact.learners ?? "—") })}</span>
              </div>
              <div className="mt-1 text-xs font-semibold text-amber-700">{t("aggregateOnly")}</div>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-xs font-bold text-slate-500">{t("reviewerNote")}</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                disabled={!canReview || reviewState !== "pending"}
                className="w-full resize-y rounded-xl border border-plane-200 px-3 py-2 text-xs outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20 disabled:bg-plane-50"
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
                {reviewState === "accepted" ? t("receipts.diffAccepted") : t("acceptDiff")}
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="review.decide"
                variant="secondary"
                disabled={busy || reviewState !== "pending" || note.trim().length === 0}
                onClick={() => { void submitDecision("rejected"); }}
              >
                {t("rejectDiff")}
              </GatedButton>
              {entries.length > 0 && !allDecided && reviewState === "pending" ? (
                <p className="text-xs font-semibold text-slate-500">
                  {t("submitHint")}
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-lg border border-plane-200 bg-white p-4 ">
            <h2 className="font-heading text-sm font-semibold text-ink">{t("publication")}</h2>
            <p className="mt-1 text-xs font-semibold leading-snug text-slate-500">
              {t("publicationBody")}
            </p>
            <div className="mt-3 grid gap-2">
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="secondary"
                disabled={reviewState !== "accepted"}
                onClick={() => versionAction("approve")}
              >
                {t("approve.confirm")}
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="primary"
                disabled={reviewState !== "accepted"}
                onClick={() => versionAction("publish")}
              >
                {t("publishNowEllipsis")}
              </GatedButton>
              <GatedButton
                role={intelRole}
                capability="version.publish"
                variant="danger"
                onClick={() => versionAction("rollback")}
              >
                {t("rollbackEllipsis")}
              </GatedButton>
            </div>
            {!canPublish ? (
              <p className="mt-2 text-xs font-semibold text-slate-500">{requiresCaption("version.publish", roleT)}</p>
            ) : null}
          </section>
        </aside>
      </div>

      <div className="mt-4 rounded-lg border border-plane-200 bg-white ">
        <ConsoleFooter>
          <span>
            {t("footerDiff")} <MonoCode>{diff.id}</MonoCode> · {t("footerCreated", { at: diff.createdAt?.slice(0, 16).replace("T", " ") ?? "—" })}
          </span>
          <span>{t("footerRoles")}</span>
        </ConsoleFooter>
      </div>

      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
