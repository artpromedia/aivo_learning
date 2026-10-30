"use client";

/**
 * PWN Builder — design_handoff_iep_agent `01-information-architecture.md`
 * `/learners/:learnerId/iep/notices/:id` (id = the carrier NOTICE's id).
 *
 * Blocking issues are the server's exact `pwn-missing:*` codes
 * (`services/iep-svc/src/domain/compliance/pwn.ts` `pwnBlockingIssues` /
 * `pwnIssuanceIssues`), rendered as a linked error summary. The narrative
 * is the server's deterministic assembly — never client-generated. Issuance
 * is blocked until complete AND countersigned by someone other than the
 * author.
 *
 * KNOWN BACKEND GAP (documented, not worked around): iep-svc has no
 * `GET /api/iep/notices/:noticeId/pwn` lookup-by-carrier route (only
 * `GET /api/iep/pwn/:id` by the PWN's own id), and `createIepPwn` has no
 * duplicate guard. This screen therefore calls create AT MOST ONCE per
 * notice per browser, caches the returned PWN id in `sessionStorage`, and
 * — when no cached id exists — tells the user plainly that it cannot check
 * whether a PWN already exists for this notice, rather than risking a
 * silent duplicate create.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { EvidenceRef } from "@aivo/iep-contracts";
import {
  countersignPwn,
  createPwn,
  draftPwnNarrative,
  getNotice,
  getPwn,
  isCanonicalNotEnabled,
  issueNotice,
  recordNoticeDelivery,
  updatePwn,
  type NoticeWire,
  type PwnFieldsInput,
  type PwnOptionConsidered,
  type PwnWire,
} from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FormErrorBanner } from "@/components/states/FieldError";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { DELIVERY_STATE_META, PWN_ISSUE_TEXT } from "./tokens";

const inputCls = "min-h-[44px] w-full rounded-md border border-default bg-card p-2 text-[13px]";
const cacheKey = (noticeId: string) => `pwn-for-notice:${noticeId}`;

/** Client-side mirror of `pwnBlockingIssues` for instant inline hints ONLY — the server call is always authoritative. */
function mirrorBlockingIssues(f: {
  actionDescription: string;
  explanation: string;
  evidenceReliedUpon: EvidenceRef[];
  proceduralSafeguardsStatement: string;
  assistanceResources: string[];
  optionsConsidered: PwnOptionConsidered[];
  issuingAgency: string;
  language: string;
}): string[] {
  const issues: string[] = [];
  if (!f.actionDescription.trim()) issues.push("pwn-missing:action.description");
  if (!f.explanation.trim()) issues.push("pwn-missing:explanation");
  if (!f.evidenceReliedUpon.length) issues.push("pwn-missing:evidenceReliedUpon");
  if (!f.proceduralSafeguardsStatement.trim()) issues.push("pwn-missing:proceduralSafeguardsStatement");
  if (!f.assistanceResources.length) issues.push("pwn-missing:assistanceResources");
  if (!f.optionsConsidered.length || f.optionsConsidered.some((o) => !o.option.trim() || !o.rejectedReason.trim())) {
    issues.push("pwn-missing:optionsConsidered");
  }
  if (!f.issuingAgency.trim()) issues.push("pwn-missing:issuingAgency");
  if (!f.language.trim()) issues.push("pwn-missing:language");
  return issues;
}

function IssueSummary({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null;
  const unique = [...new Set(issues)];
  return (
    <div role="alert" className="rounded-input border border-red-200 bg-red-50 p-3.5">
      <p className="text-[13px] font-extrabold text-red-700">
        {unique.length} blocking issue{unique.length === 1 ? "" : "s"}:
      </p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        {unique.map((code) => {
          const known = PWN_ISSUE_TEXT[code];
          return (
            <li key={code} className="text-[12.5px] font-semibold text-red-700">
              <a href={known ? `#${known.fieldId}` : undefined} className="underline underline-offset-2">
                {known?.message ?? code}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PwnBuilder({ learnerId, noticeId }: { learnerId: string; noticeId: string }) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error" | "not_pwn" | "no_pwn_found">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<NoticeWire | null>(null);
  const [pwn, setPwn] = React.useState<PwnWire | null>(null);
  const [creating, setCreating] = React.useState(false);

  const [form, setForm] = React.useState({
    actionKind: "proposed" as "proposed" | "refused",
    actionDescription: "",
    explanation: "",
    evidenceReliedUpon: [] as EvidenceRef[],
    proceduralSafeguardsStatement: "",
    assistanceResources: [] as string[],
    optionsConsidered: [] as PwnOptionConsidered[],
    otherRelevantFactors: "",
    effectiveDate: "",
    issuingAgency: "",
    language: "en",
  });
  const [evidenceIdInput, setEvidenceIdInput] = React.useState("");
  const [resourceInput, setResourceInput] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [narrativeIssues, setNarrativeIssues] = React.useState<string[]>([]);
  const [narrativeBusy, setNarrativeBusy] = React.useState(false);
  const [countersignError, setCountersignError] = React.useState<string | null>(null);
  const [issueIssues, setIssueIssues] = React.useState<string[]>([]);
  const [issueError, setIssueError] = React.useState<string | null>(null);
  const [issueBusy, setIssueBusy] = React.useState(false);

  const load = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const noticeResult = await getNotice(noticeId);
      if (!alive) return;
      if (noticeResult.status !== "success" || !noticeResult.data) {
        if (isCanonicalNotEnabled(noticeResult.error)) return setBoot("not_enabled");
        setBootError(noticeResult.error?.message ?? "Could not load this notice.");
        return setBoot("error");
      }
      setNotice(noticeResult.data);
      if (noticeResult.data.noticeType !== "prior_written_notice") {
        return setBoot("not_pwn");
      }

      const cached = typeof window !== "undefined" ? window.sessionStorage.getItem(cacheKey(noticeId)) : null;
      if (cached) {
        const pwnResult = await getPwn(cached);
        if (!alive) return;
        if (pwnResult.status === "success" && pwnResult.data) {
          setPwn(pwnResult.data);
          hydrateForm(pwnResult.data);
          return setBoot("ready");
        }
      }
      setBoot("no_pwn_found");
    })();
    return () => {
      alive = false;
    };
  }, [noticeId]);

  React.useEffect(() => load(), [load]);

  function hydrateForm(p: PwnWire) {
    setForm({
      actionKind: p.actionKind,
      actionDescription: p.actionDescription,
      explanation: p.explanation,
      evidenceReliedUpon: p.evidenceReliedUpon,
      proceduralSafeguardsStatement: p.proceduralSafeguardsStatement,
      assistanceResources: p.assistanceResources,
      optionsConsidered: p.optionsConsidered,
      otherRelevantFactors: p.otherRelevantFactors ?? "",
      effectiveDate: p.effectiveDate ?? "",
      issuingAgency: p.issuingAgency,
      language: p.language,
    });
  }

  async function onCreate() {
    setCreating(true);
    setSaveError(null);
    const input: PwnFieldsInput = {
      actionKind: form.actionKind,
      actionDescription: form.actionDescription || "Pending — describe the action",
      explanation: form.explanation || "Pending — describe why",
      issuingAgency: form.issuingAgency || "Pending — name the issuing agency",
      language: form.language,
    };
    const result = await createPwn(noticeId, input);
    setCreating(false);
    if (result.status !== "success" || !result.data) {
      setSaveError(result.error?.message ?? "Could not create the PWN record.");
      return;
    }
    if (typeof window !== "undefined") window.sessionStorage.setItem(cacheKey(noticeId), result.data.id);
    setPwn(result.data);
    hydrateForm(result.data);
    setBoot("ready");
  }

  async function onSaveFields() {
    if (!pwn) return;
    setSaving(true);
    setSaveError(null);
    const result = await updatePwn(pwn.id, {
      actionKind: form.actionKind,
      actionDescription: form.actionDescription,
      explanation: form.explanation,
      evidenceReliedUpon: form.evidenceReliedUpon,
      proceduralSafeguardsStatement: form.proceduralSafeguardsStatement,
      assistanceResources: form.assistanceResources,
      optionsConsidered: form.optionsConsidered,
      otherRelevantFactors: form.otherRelevantFactors || undefined,
      effectiveDate: form.effectiveDate || undefined,
      issuingAgency: form.issuingAgency,
      language: form.language,
    });
    setSaving(false);
    if (result.status !== "success" || !result.data) {
      if (result.error?.code === "notice_already_issued") {
        setSaveError("This notice has already been issued — PWN fields are frozen and can no longer be edited.");
        return;
      }
      setSaveError(result.error?.message ?? "Could not save these fields.");
      return;
    }
    setPwn(result.data);
  }

  async function onDraftNarrative() {
    if (!pwn) return;
    setNarrativeBusy(true);
    setNarrativeIssues([]);
    const result = await draftPwnNarrative(pwn.id);
    setNarrativeBusy(false);
    if (result.status !== "success" || !result.data) {
      const issues = (result.error?.details as { issues?: string[] } | undefined)?.issues;
      setNarrativeIssues(issues ?? []);
      if (!issues?.length) setSaveError(result.error?.message ?? "Could not draft the narrative.");
      return;
    }
    setPwn(result.data);
  }

  async function onCountersign() {
    if (!pwn) return;
    setCountersignError(null);
    const result = await countersignPwn(pwn.id);
    if (result.status !== "success" || !result.data) {
      if (result.error?.code === "reviewer_equals_author") {
        setCountersignError("The reviewer must be someone other than the author of this PWN.");
        return;
      }
      setCountersignError(result.error?.message ?? "Could not record the countersign.");
      return;
    }
    setPwn(result.data);
  }

  async function onIssue() {
    if (!notice) return;
    setIssueBusy(true);
    setIssueError(null);
    setIssueIssues([]);
    const result = await issueNotice(notice.id);
    setIssueBusy(false);
    if (result.status !== "success" || !result.data) {
      const issues = (result.error?.details as { issues?: string[] } | undefined)?.issues;
      if (issues?.length) {
        setIssueIssues(issues);
        return;
      }
      setIssueError(result.error?.message ?? "Could not issue this notice.");
      return;
    }
    setNotice(result.data);
  }

  async function onDeliver(state: "delivered" | "viewed" | "acknowledged" | "delivery_failed") {
    if (!notice) return;
    const result = await recordNoticeDelivery(notice.id, { state });
    if (result.status === "success" && result.data) setNotice(result.data);
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading PWN builder…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={`/learners/${learnerId}/iep`} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load this notice" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (boot === "not_pwn") {
    return (
      <div className="mx-auto max-w-lg p-7 text-center">
        <h1 className="font-heading text-lg font-bold text-ink">Not a Prior Written Notice</h1>
        <p className="mt-2 text-[13px] text-muted">
          This notice is type &ldquo;{notice?.noticeType}&rdquo; — the PWN builder only applies to
          prior_written_notice carriers.
        </p>
        <Link href={`/learners/${encodeURIComponent(learnerId)}/iep`} className="mt-4 inline-block text-[12.5px] font-extrabold text-primary underline underline-offset-2">
          Back to IEP overview
        </Link>
      </div>
    );
  }

  const frozen = notice?.deliveryState !== "draft";

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-5 p-5">
      <div className="flex items-center gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex items-center gap-1 text-[12.5px] font-extrabold text-muted hover:text-ink"
        >
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-xl font-bold text-ink">Prior Written Notice builder</h1>
        {notice && <Pill visual={DELIVERY_STATE_META[notice.deliveryState] ?? DELIVERY_STATE_META.draft} />}
      </div>

      {boot === "no_pwn_found" && (
        <div className="rounded-input border border-dashed border-default bg-surface p-4">
          <p className="text-[13px] font-semibold text-ink-2">
            No PWN record found in this browser session for this notice. iep-svc has no route to look up an
            existing PWN by its carrier notice id — only by the PWN&apos;s own id — so this screen cannot confirm
            whether one already exists elsewhere.
          </p>
          <p className="mt-2 text-[12.5px] text-muted">
            Create one only if you are sure none exists yet for this notice; creating a second PWN for the same
            notice would leave two ambiguous records.
          </p>
          {saveError && <FormErrorBanner title="Could not create">{saveError}</FormErrorBanner>}
          <button
            type="button"
            className="mt-3 min-h-[44px] rounded-input px-4 text-[13px] font-extrabold text-white disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-600)" }}
            disabled={creating}
            onClick={() => void onCreate()}
          >
            {creating ? "Creating…" : "Start a new PWN for this notice"}
          </button>
        </div>
      )}

      {pwn && notice && (
        <>
          {frozen && (
            <div role="status" className="rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12.5px] font-bold text-ink-2">
              This notice is {notice.deliveryState} — typed fields are frozen and can no longer be edited.
            </div>
          )}

          <section className="flex flex-col gap-3 rounded-input border border-default bg-card p-4">
            <h2 className="text-[14px] font-extrabold text-ink">Typed fields</h2>
            {saveError && <FormErrorBanner title="Could not save">{saveError}</FormErrorBanner>}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-[12px] font-extrabold text-ink-2">
                Action kind
                <select className={inputCls} disabled={frozen} value={form.actionKind} onChange={(e) => setForm((f) => ({ ...f, actionKind: e.target.value as "proposed" | "refused" }))}>
                  <option value="proposed">Proposed</option>
                  <option value="refused">Refused</option>
                </select>
              </label>
              <label className="text-[12px] font-extrabold text-ink-2" id="pwn-agency">
                Issuing agency
                <input className={inputCls} disabled={frozen} value={form.issuingAgency} onChange={(e) => setForm((f) => ({ ...f, issuingAgency: e.target.value }))} />
              </label>
            </div>

            <label className="text-[12px] font-extrabold text-ink-2" id="pwn-action-description">
              Action description
              <textarea className={inputCls} rows={2} disabled={frozen} value={form.actionDescription} onChange={(e) => setForm((f) => ({ ...f, actionDescription: e.target.value }))} />
            </label>
            <label className="text-[12px] font-extrabold text-ink-2" id="pwn-explanation">
              Explanation
              <textarea className={inputCls} rows={3} disabled={frozen} value={form.explanation} onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))} />
            </label>

            <div id="pwn-evidence">
              <span className="text-[12px] font-extrabold text-ink-2">Evidence relied upon (ids)</span>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {form.evidenceReliedUpon.map((e, i) => (
                  <li key={i} className="flex items-center gap-1 rounded-pill border border-default px-2 py-1 text-[11.5px] font-mono text-muted">
                    {e.evidenceId}
                    {!frozen && (
                      <button type="button" onClick={() => setForm((f) => ({ ...f, evidenceReliedUpon: f.evidenceReliedUpon.filter((_, idx) => idx !== i) }))} aria-label={`Remove evidence ${e.evidenceId}`}>
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {!frozen && (
                <div className="mt-1.5 flex gap-2">
                  <input className={inputCls} placeholder="Evidence id" value={evidenceIdInput} onChange={(e) => setEvidenceIdInput(e.target.value)} />
                  <button
                    type="button"
                    className="min-h-[44px] shrink-0 rounded-input border border-default px-3 text-[12px] font-extrabold text-muted"
                    onClick={() => {
                      if (!evidenceIdInput.trim()) return;
                      setForm((f) => ({ ...f, evidenceReliedUpon: [...f.evidenceReliedUpon, { evidenceId: evidenceIdInput.trim(), kind: "evidence_snapshot_item" }] }));
                      setEvidenceIdInput("");
                    }}
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            <label className="text-[12px] font-extrabold text-ink-2" id="pwn-safeguards">
              Procedural safeguards statement
              <textarea className={inputCls} rows={2} disabled={frozen} value={form.proceduralSafeguardsStatement} onChange={(e) => setForm((f) => ({ ...f, proceduralSafeguardsStatement: e.target.value }))} />
            </label>

            <div id="pwn-resources">
              <span className="text-[12px] font-extrabold text-ink-2">Assistance resources</span>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12.5px] text-ink-2">
                {form.assistanceResources.map((r, i) => (
                  <li key={i} className="flex items-center gap-2">
                    {r}
                    {!frozen && (
                      <button type="button" className="text-[11px] font-bold text-muted" onClick={() => setForm((f) => ({ ...f, assistanceResources: f.assistanceResources.filter((_, idx) => idx !== i) }))}>
                        remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {!frozen && (
                <div className="mt-1.5 flex gap-2">
                  <input className={inputCls} placeholder="Resource (e.g. parent center phone number)" value={resourceInput} onChange={(e) => setResourceInput(e.target.value)} />
                  <button
                    type="button"
                    className="min-h-[44px] shrink-0 rounded-input border border-default px-3 text-[12px] font-extrabold text-muted"
                    onClick={() => {
                      if (!resourceInput.trim()) return;
                      setForm((f) => ({ ...f, assistanceResources: [...f.assistanceResources, resourceInput.trim()] }));
                      setResourceInput("");
                    }}
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            <div id="pwn-options">
              <span className="text-[12px] font-extrabold text-ink-2">Options considered — every rejected option keeps its reason</span>
              {form.optionsConsidered.map((o, i) => (
                <div key={i} className="mt-1.5 flex flex-col gap-1 rounded-md border border-default bg-surface p-2 sm:flex-row">
                  <input
                    className={inputCls}
                    placeholder="Option"
                    disabled={frozen}
                    value={o.option}
                    onChange={(e) => {
                      const next = [...form.optionsConsidered];
                      next[i] = { ...next[i]!, option: e.target.value };
                      setForm((f) => ({ ...f, optionsConsidered: next }));
                    }}
                  />
                  <input
                    className={inputCls}
                    placeholder="Rejected because…"
                    disabled={frozen}
                    value={o.rejectedReason}
                    onChange={(e) => {
                      const next = [...form.optionsConsidered];
                      next[i] = { ...next[i]!, rejectedReason: e.target.value };
                      setForm((f) => ({ ...f, optionsConsidered: next }));
                    }}
                  />
                  {!frozen && (
                    <button type="button" className="shrink-0 text-[11px] font-bold text-muted" onClick={() => setForm((f) => ({ ...f, optionsConsidered: f.optionsConsidered.filter((_, idx) => idx !== i) }))}>
                      remove
                    </button>
                  )}
                </div>
              ))}
              {!frozen && (
                <button
                  type="button"
                  className="mt-1.5 rounded-input border border-default px-2.5 py-1.5 text-[12px] font-extrabold text-muted hover:bg-surface"
                  onClick={() => setForm((f) => ({ ...f, optionsConsidered: [...f.optionsConsidered, { option: "", rejectedReason: "" }] }))}
                >
                  + Add option considered
                </button>
              )}
            </div>

            <label className="text-[12px] font-extrabold text-ink-2">
              Other relevant factors (optional)
              <textarea className={inputCls} rows={2} disabled={frozen} value={form.otherRelevantFactors} onChange={(e) => setForm((f) => ({ ...f, otherRelevantFactors: e.target.value }))} />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-[12px] font-extrabold text-ink-2">
                Effective date (optional)
                <input type="date" className={inputCls} disabled={frozen} value={form.effectiveDate} onChange={(e) => setForm((f) => ({ ...f, effectiveDate: e.target.value }))} />
              </label>
              <label className="text-[12px] font-extrabold text-ink-2" id="pwn-language">
                Language
                <input className={inputCls} disabled={frozen} value={form.language} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))} />
              </label>
            </div>

            <IssueSummary issues={mirrorBlockingIssues(form)} />

            {!frozen && (
              <button type="button" className="min-h-[44px] self-start rounded-input px-4 text-[13px] font-extrabold text-white disabled:opacity-60" style={{ backgroundColor: "var(--brand-600)" }} disabled={saving} onClick={() => void onSaveFields()}>
                {saving ? "Saving…" : "Save fields"}
              </button>
            )}
          </section>

          <section id="pwn-narrative" className="rounded-input border border-default bg-card p-4">
            <h2 className="text-[14px] font-extrabold text-ink">Deterministic narrative preview</h2>
            <p className="mt-1 text-[11.5px] text-muted">Assembled server-side, verbatim from the typed fields above — never AI-drafted here.</p>
            <IssueSummary issues={narrativeIssues} />
            {pwn.narrativeText ? (
              <pre className="mt-2 whitespace-pre-wrap rounded-md border border-default bg-surface p-3 text-[12.5px] leading-relaxed text-ink-2">{pwn.narrativeText}</pre>
            ) : (
              <p className="mt-2 text-[12.5px] text-muted">No narrative drafted yet.</p>
            )}
            <button
              type="button"
              className="mt-3 min-h-[44px] rounded-input border border-default px-4 text-[13px] font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60"
              disabled={narrativeBusy}
              onClick={() => void onDraftNarrative()}
            >
              {narrativeBusy ? "Drafting…" : "Draft narrative from typed fields"}
            </button>
          </section>

          <section id="pwn-countersign" className="rounded-input border border-default bg-card p-4">
            <h2 className="text-[14px] font-extrabold text-ink">Reviewer countersign</h2>
            {countersignError && <FormErrorBanner title="Could not countersign">{countersignError}</FormErrorBanner>}
            {pwn.reviewerCountersignedAt ? (
              <p className="mt-1.5 text-[12.5px] font-bold text-emerald-700">Countersigned {pwn.reviewerCountersignedAt.slice(0, 16).replace("T", " ")}.</p>
            ) : (
              <>
                <p className="mt-1.5 text-[12.5px] text-muted">Required before issuance — the reviewer must differ from the author.</p>
                <button type="button" className="mt-2 min-h-[44px] rounded-input border border-default px-4 text-[13px] font-extrabold text-ink-2 hover:bg-surface" onClick={() => void onCountersign()}>
                  Countersign as reviewer
                </button>
              </>
            )}
          </section>

          <section className="rounded-input border border-default bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-extrabold text-ink">Issuance &amp; delivery</h2>
              <Pill visual={DELIVERY_STATE_META[notice.deliveryState] ?? DELIVERY_STATE_META.draft} />
            </div>
            <IssueSummary issues={issueIssues} />
            {issueError && <FormErrorBanner title="Could not issue">{issueError}</FormErrorBanner>}
            {notice.deliveryState === "draft" ? (
              <button
                type="button"
                className="mt-2 min-h-[44px] rounded-input px-4 text-[13px] font-extrabold text-white disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-600)" }}
                disabled={issueBusy}
                onClick={() => void onIssue()}
              >
                {issueBusy ? "Issuing…" : "Issue notice"}
              </button>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {(["delivered", "viewed", "acknowledged", "delivery_failed"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="min-h-[44px] rounded-input border border-default px-3.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface"
                    onClick={() => void onDeliver(s)}
                  >
                    Mark {s.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
