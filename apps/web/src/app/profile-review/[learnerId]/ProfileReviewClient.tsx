"use client";

/**
 * ProfileReviewClient — the care-team review of a synthesized
 * learner-adaptive-profile revision (design handoff `AivoProfileReview`).
 *
 * Everything on this screen cites evidence: assertion cards carry the fixed
 * 8-color evidence-badge palette + confidence, conflicts keep both sides
 * visible as a range (amber border), hypotheses are labeled (indigo border),
 * and the drawer drills into the underlying evidence rows (role, setting,
 * support, instrument). Approve is role-gated server-side; this UI only
 * surfaces the affordance for reviewer roles.
 *
 * Data flows through the BFF proxy (`/api/bff/assessment/...`) so the browser
 * never holds service URLs; in the self-contained topology (no
 * assessment-svc) an honest "not available" card renders instead.
 *
 * Platform support: the raw revision and evidence reads are audited
 * need-to-know reads for a platform admin (four-area Discovery contract §7,
 * §9 Q15) — the service answers `403 admin_requires_reason` without an
 * `x-support-reason`. So a platform admin states a reason first; it is sent
 * (percent-encoded, in any language) on every raw read of this screen, and
 * nothing is fetched before it exists.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Loader2,
  RefreshCcw,
  Scale,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";

// Fixed evidence-badge palette (design README — do not improvise).
const BADGES: Record<string, { bg: string; fg: string; label: string }> = {
  learner: { bg: "#DCFCE7", fg: "#166534", label: "Learner demonstrated" },
  parent: { bg: "#FCE7F3", fg: "#BE185D", label: "Parent reported" },
  caregiver: { bg: "#FEF3C7", fg: "#B45309", label: "Caregiver reported" },
  teacher: { bg: "#CFFAFE", fg: "#0E7490", label: "Teacher observed" },
  therapist: { bg: "#D1FAE5", fg: "#047857", label: "Therapist observed" },
  official: { bg: "#E2E8F0", fg: "#334155", label: "Official record" },
  system: { bg: "#E2E8F0", fg: "#334155", label: "System-derived" },
};

const REVIEWER_ROLES = new Set(["admin", "district_admin", "school_admin", "sped_lead", "platform_admin"]);

/** Roles whose raw profile reads are audited platform-support reads (need `x-support-reason`). */
const SUPPORT_REASON_ROLES = new Set(["platform_admin"]);
/** The service's refusal code for a support read without a reason (assessment-svc, iep-svc, tutor-svc). */
const ADMIN_REQUIRES_REASON = "admin_requires_reason";
/** Mirrors the service's cap on the audited reason. */
const SUPPORT_REASON_MAX = 500;

/**
 * The reason as an `x-support-reason` header value. Header values are
 * ByteStrings — any character above U+00FF (Japanese, Arabic, Hindi… every UI
 * language support staff write in) makes fetch() throw — so the reason
 * travels percent-encoded UTF-8; assessment-svc decodes it before auditing
 * (`supportReasonFrom`). A lone surrogate (which cannot be encoded) becomes
 * U+FFFD instead of throwing.
 */
function supportReasonHeader(reason: string): string {
  return encodeURIComponent(
    reason.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "�"),
  );
}

interface Revision {
  id: string;
  profileVersion: number;
  reviewStatus: string;
  revisionReason: string;
  synthesisVersion: string | null;
  bundleSnapshotId: string | null;
  createdAt: string;
  accessProfile: Record<string, unknown>;
  accommodations: Array<{ source: string; accommodation: string; required: boolean; confidence: number }>;
  synthesisProfile: {
    strengths?: string[];
    interestsAndMotivators?: string[];
    regulationSupports?: string[];
    sensoryAccessNeeds?: string[];
    communicationProfile?: {
      expressiveForms: string[];
      aacAvailable: boolean;
      bySetting: Array<{ setting: string; forms: string[]; sourceRole: string }>;
    } | null;
    contradictions?: Array<{
      constructId: string;
      summary: string;
      positions: Array<{
        sourceRole: string;
        setting?: string;
        value: unknown;
        evidenceIds: string[];
        createdAt?: string;
        observedAt?: string;
      }>;
      status: string;
      createdAt?: string;
      detectedAt?: string;
    }>;
    hypotheses?: Array<{ text: string; evidenceIds: string[]; testVia: string }>;
    missingEvidence?: Array<{ constructId: string; domain: string; reason: string }>;
    evidenceSufficiency?: Array<{ domain: string; level: string; contributorRoles: string[] }>;
    reportedContext?: Array<{ label: string; reportedByRole: string; verificationStatus: string }>;
    limitations?: string[];
  };
  fieldProvenance: Record<
    string,
    { evidenceIds: string[]; sourceRoles: string[]; settings: string[]; confidence: number; contradiction: string; verification: string }
  >;
}

interface EvidenceRow {
  id: string;
  constructId: string;
  contributorRole: string;
  contributorRelationship: string | null;
  discipline: string | null;
  evidenceKind: string;
  value: unknown;
  knowledgeState: string | null;
  setting: string | null;
  independenceLevel: string | null;
  instrumentVersion: string | null;
  createdAt: string;
}

const bff = (learnerId: string, path: string) =>
  `/api/bff/assessment/api/assessments/learner/${encodeURIComponent(learnerId)}/profile${path}`;

export function ProfileReviewClient({
  learnerId,
  learnerName,
  viewerRole,
}: {
  learnerId: string;
  learnerName: string;
  viewerRole: string;
}) {
  const t = useTranslations("assessmentEcosystem.review");
  const [state, setState] = React.useState<
    | { phase: "loading" }
    | { phase: "unavailable" }
    | { phase: "empty" }
    | { phase: "reason_required" }
    | { phase: "ready"; revision: Revision }
  >({ phase: "loading" });
  const [drawer, setDrawer] = React.useState<{ title: string; provKey: string; evidence: EvidenceRow[] | null } | null>(null);
  const [acting, setActing] = React.useState<"approve" | "synthesize" | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  // The audited need-to-know reason for a platform-support read (never
  // persisted client-side; the service audits it with each read).
  const needsSupportReason = SUPPORT_REASON_ROLES.has(viewerRole);
  const [supportReason, setSupportReason] = React.useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = React.useState("");

  /** Headers for every raw read: the support reason rides along when one was given. */
  const readHeaders = React.useCallback(
    (): Record<string, string> => ({
      accept: "application/json",
      ...(supportReason ? { "x-support-reason": supportReasonHeader(supportReason) } : {}),
    }),
    [supportReason],
  );

  const load = React.useCallback(async () => {
    // No raw read leaves the browser before a platform admin states why.
    if (needsSupportReason && !supportReason) return setState({ phase: "reason_required" });
    try {
      const res = await fetch(bff(learnerId, "/revisions/latest?status=any"), { headers: readHeaders() });
      if (res.status === 503) return setState({ phase: "unavailable" });
      if (res.status === 404) return setState({ phase: "empty" });
      if (res.status === 403) {
        const body = (await res.json().catch(() => null)) as { code?: unknown } | null;
        return setState({ phase: body?.code === ADMIN_REQUIRES_REASON ? "reason_required" : "unavailable" });
      }
      if (!res.ok) return setState({ phase: "unavailable" });
      const json = (await res.json()) as { revision?: Revision };
      if (!json.revision) return setState({ phase: "empty" });
      setState({ phase: "ready", revision: json.revision });
    } catch {
      setState({ phase: "unavailable" });
    }
  }, [learnerId, needsSupportReason, supportReason, readHeaders]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const synthesize = async () => {
    setActing("synthesize");
    setNotice(null);
    try {
      const res = await fetch(bff(learnerId, "/synthesize"), { method: "POST" });
      if (res.ok) {
        setNotice(t("noticeSynthesized"));
        await load();
      } else if (res.status === 409) {
        setNotice(t("noticeNoEvidence"));
      } else {
        setNotice(t("noticeSynthesizeFailed"));
      }
    } catch {
      setNotice(t("noticeSynthesizeFailed"));
    } finally {
      setActing(null);
    }
  };

  const approve = async (revisionId: string) => {
    setActing("approve");
    setNotice(null);
    try {
      const res = await fetch(bff(learnerId, `/revisions/${encodeURIComponent(revisionId)}/review`), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      if (res.ok) {
        setNotice(t("noticeApproved"));
        await load();
      } else if (res.status === 403) {
        setNotice(t("noticeApproveForbidden"));
      } else {
        setNotice(t("noticeApproveFailed"));
      }
    } catch {
      setNotice(t("noticeApproveFailed"));
    } finally {
      setActing(null);
    }
  };

  const openDrawer = async (title: string, provKey: string, constructIds: string[]) => {
    setDrawer({ title, provKey, evidence: null });
    try {
      const rows: EvidenceRow[] = [];
      for (const cid of constructIds.slice(0, 4)) {
        const res = await fetch(bff(learnerId, `/evidence?constructId=${encodeURIComponent(cid)}`), {
          headers: readHeaders(),
        });
        if (res.ok) {
          const json = (await res.json()) as { evidence: EvidenceRow[] };
          rows.push(...json.evidence);
        }
      }
      setDrawer((d) => (d && d.provKey === provKey ? { ...d, evidence: rows } : d));
    } catch {
      setDrawer((d) => (d && d.provKey === provKey ? { ...d, evidence: [] } : d));
    }
  };

  if (state.phase === "loading") {
    return (
      <div className="grid min-h-[60vh] place-items-center bg-canvas [--focus-ring-color:var(--action-bg)]">
        <Loader2 className="size-8 animate-spin text-action" aria-label="Loading" />
      </div>
    );
  }

  if (state.phase === "reason_required") {
    const draft = reasonDraft.trim();
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4 py-8 text-ink [--focus-ring-color:var(--action-bg)]">
        <form
          className="w-full max-w-[720px] rounded-md border border-subtle bg-card p-5 text-start sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.length === 0) return;
            setState({ phase: "loading" });
            setSupportReason(draft.slice(0, SUPPORT_REASON_MAX));
          }}
        >
          <Scale className="mb-3 size-8 text-action" aria-hidden />
          <h1 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{t("supportReasonTitle")}</h1>
          <p className="mt-2 max-w-prose text-base leading-relaxed text-muted-strong">
            {t("supportReasonBody", { name: learnerName })}
          </p>
          <label className="mt-5 block text-left text-sm font-bold text-ink" htmlFor="support-reason">
            {t("supportReasonLabel")}
          </label>
          <textarea
            id="support-reason"
            value={reasonDraft}
            maxLength={SUPPORT_REASON_MAX}
            onChange={(e) => setReasonDraft(e.target.value)}
            rows={3}
            className="mt-1.5 w-full rounded-md border border-default bg-surface px-3.5 py-2.5 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
          />
          <button
            type="submit"
            disabled={draft.length === 0}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {t("supportReasonCta")}
          </button>
        </form>
      </div>
    );
  }

  if (state.phase === "unavailable" || state.phase === "empty") {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4 py-8 text-ink [--focus-ring-color:var(--action-bg)]">
        <div className="w-full max-w-[720px] rounded-md border border-subtle bg-card p-5 sm:p-6">
          <Scale className="mb-3 size-8 text-action" aria-hidden />
          <h1 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">
            {state.phase === "empty" ? t("emptyTitle") : t("unavailableTitle")}
          </h1>
          <p className="mt-2 max-w-prose text-base leading-relaxed text-muted-strong">
            {state.phase === "empty"
              ? t("emptyBody", { name: learnerName })
              : t("unavailableBody")}
          </p>
          {state.phase === "empty" && (
            <button
              type="button"
              onClick={synthesize}
              disabled={acting === "synthesize"}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {acting === "synthesize" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCcw className="size-4" aria-hidden />}
              {t("synthesizeCta")}
            </button>
          )}
          {notice && <p className="mt-4 text-sm font-semibold text-muted">{notice}</p>}
        </div>
      </div>
    );
  }

  const { revision } = state;
  const sp = revision.synthesisProfile ?? {};
  const canApprove = REVIEWER_ROLES.has(viewerRole) && revision.reviewStatus === "pending_review";
  const badge = (role: string, key: React.Key) => {
    const b = BADGES[role] ?? BADGES.system;
    return (
        <span key={key} className="rounded-sm px-2 py-1 text-xs font-semibold" style={{ background: b.bg, color: b.fg }}>
        {b.label}
      </span>
    );
  };

  const assertionCard = (opts: {
    title: string;
    provKey: string;
    constructIds: string[];
    items: string[];
    flag?: "conflict" | "hypothesis";
  }) => {
    const prov = revision.fieldProvenance[opts.provKey];
    if (!opts.items.length) return null;
    return (
      <div
        key={opts.provKey}
        className={cn(
        "mb-4 rounded-md border bg-card p-5",
          "border-subtle",
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="font-heading text-lg font-semibold text-ink">{opts.title}</h3>
          {prov && (
            <span className="shrink-0 text-sm font-semibold text-muted">
              {t("confidence", { percent: (prov.confidence * 100).toFixed(0) })}
            </span>
          )}
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(prov?.sourceRoles ?? []).map((r, i) => badge(r, i))}
          {prov?.contradiction === "range_published" && (
            <span className="rounded-sm bg-warning/10 px-2 py-1 text-xs font-semibold text-warning">
              {t("rangePublished")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {opts.items.map((item) => (
            <span key={item} className="rounded-sm bg-canvas-cool px-3 py-1.5 text-sm font-semibold text-ink">
              {item}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openDrawer(opts.title, opts.provKey, opts.constructIds)}
          className="mt-3 flex min-h-[44px] items-center gap-1 text-sm font-semibold text-action underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
        >
          {t("sources")} <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-canvas text-ink [--focus-ring-color:var(--action-bg)]">
      {/* ── header ── */}
      <header className="border-b border-subtle bg-card">
        <div className="mx-auto flex w-full max-w-[1080px] flex-wrap items-end justify-between gap-4 px-4 py-6 sm:px-6 lg:px-8">
          <div>
            <p className="font-mono text-xs font-semibold text-muted">{learnerId}</p>
            <h1 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">
              {t("headerTitle", { name: learnerName })}
            </h1>
            <p className="mt-1 text-sm font-semibold text-muted-strong">
              <span className="font-mono text-xs">{t("revision", { version: revision.profileVersion })}</span> · {new Date(revision.createdAt).toLocaleDateString()} · {revision.revisionReason} ·{" "}
              {revision.synthesisVersion ?? "baseline writer"} ·{" "}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-bold",
                  revision.reviewStatus === "approved" ? "bg-emerald-50 text-emerald-700" : revision.reviewStatus === "pending_review" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600",
                )}
              >
                {revision.reviewStatus.replaceAll("_", " ")}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={synthesize}
              disabled={acting !== null}
              className="flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool"
            >
              {acting === "synthesize" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCcw className="size-4" aria-hidden />}
              {t("resynthesize")}
            </button>
            {canApprove && (
              <button
                type="button"
                onClick={() => approve(revision.id)}
                disabled={acting !== null}
                className="flex min-h-[44px] items-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {acting === "approve" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
                {t("approve", { version: revision.profileVersion })}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1080px] px-4 py-6 sm:px-6 lg:px-8">
        {/* legal banner */}
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <p className="text-sm leading-relaxed text-amber-900">
            {t("legalBanner")}
          </p>
        </div>
        {notice && <p className="mb-4 text-sm font-bold text-action">{notice}</p>}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* ── assertion column ── */}
          <div className="space-y-4 lg:col-span-8">
            {assertionCard({ title: "Strengths", provKey: "synthesisProfile.strengths", constructIds: ["STR-01"], items: sp.strengths ?? [] })}
            {assertionCard({ title: "Interests & motivators", provKey: "synthesisProfile.interestsAndMotivators", constructIds: ["INT-01"], items: sp.interestsAndMotivators ?? [] })}
            {sp.communicationProfile && (
              <div className="mb-4 rounded-lg border-[1.5px] border-subtle bg-card p-5">
                <h3 className="mb-2 font-heading text-lg font-semibold">{t("communication")}</h3>
                <div className="mb-3 flex flex-wrap gap-2">
                  {sp.communicationProfile.expressiveForms.map((f) => (
                    <span key={f} className="rounded-full bg-canvas-cool px-3.5 py-1.5 text-sm font-semibold text-ink">{f}</span>
                  ))}
                  {sp.communicationProfile.aacAvailable && (
                    <span className="rounded-sm bg-surface px-2 py-1 text-xs font-semibold text-muted-strong">{t("aacAvailable")}</span>
                  )}
                </div>
                {sp.communicationProfile.bySetting.length > 1 && (
                  <div className="rounded-lg bg-surface p-3.5">
                    <p className="mb-2 text-sm font-bold text-muted">{t("bySetting")}</p>
                    {sp.communicationProfile.bySetting.map((s, i) => (
                      <div key={i} className="flex items-center gap-2 py-1 text-sm">
                        {badge(s.sourceRole, i)}
                        <span className="font-bold text-muted">{s.setting}:</span>
                        <span className="text-ink">{(Array.isArray(s.forms) ? s.forms : [s.forms]).join(", ")}</span>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => openDrawer("Communication & access", "synthesisProfile.communicationProfile", ["COM-01", "COM-MODE", "ACC-RESPONSE"])}
                  className="mt-3 flex items-center gap-1 text-sm font-bold text-action"
                >
                  {t("sources")} <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
            {assertionCard({ title: "Regulation & effective supports", provKey: "synthesisProfile.regulationSupports", constructIds: ["REG-01", "REG-02", "REG-03", "REG-04"], items: sp.regulationSupports ?? [] })}
            {assertionCard({ title: "Sensory access needs", provKey: "synthesisProfile.sensoryAccessNeeds", constructIds: ["SEN-01", "SEN-NOTES"], items: sp.sensoryAccessNeeds ?? [] })}

            {(revision.accommodations ?? []).length > 0 && (
              <div className="mb-4 rounded-lg border-[1.5px] border-subtle bg-card p-5">
                <h3 className="mb-3 font-heading text-lg font-semibold">{t("accommodations")}</h3>
                {revision.accommodations.map((a) => (
                  <div key={a.accommodation} className="flex items-center justify-between gap-3 border-t border-subtle py-2 first:border-t-0">
                    <span className="text-sm font-semibold text-ink">{a.accommodation}</span>
                    <span className="flex items-center gap-1.5">
                      {badge(a.source === "iep" ? "official" : a.source, a.accommodation)}
                      {a.required && (
                        <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-bold text-white">{t("requiredNeverFaded")}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(sp.contradictions ?? []).map((c, i) => {
              const statusNorm = (c.status ?? "pending").toLowerCase();
              const isResolved = statusNorm === "resolved";
              const cardDateRaw = c.createdAt ?? c.detectedAt ?? revision.createdAt;
              const cardDate = cardDateRaw && !Number.isNaN(new Date(cardDateRaw).getTime())
                ? new Date(cardDateRaw).toLocaleDateString()
                : null;
              return (
                <div
                  key={i}
                  data-testid={`profile-review-conflict-${c.constructId}`}
                  data-conflict-status={statusNorm}
                  className="mb-4 rounded-lg border-[1.5px] border-[#FED7AA] bg-card p-5"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700">{t("conflictBadge")}</span>
                      <span
                        data-testid={`profile-review-conflict-status-${c.constructId}`}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-xs font-bold",
                          isResolved ? "bg-emerald-50 text-emerald-700" : "bg-amber-100 text-amber-900",
                        )}
                      >
                        {isResolved ? "Resolved" : "Pending"}
                      </span>
                      <span className="font-mono text-xs font-bold text-muted">{c.constructId}</span>
                    </div>
                    {cardDate && (
                      <span className="text-xs font-semibold text-muted">{cardDate}</span>
                    )}
                  </div>
                  <p className="mb-3 text-base leading-relaxed text-ink">{c.summary}</p>
                  {c.positions.map((p, j) => {
                    const posDateRaw = p.createdAt ?? p.observedAt;
                    const posDate = posDateRaw && !Number.isNaN(new Date(posDateRaw).getTime())
                      ? new Date(posDateRaw).toLocaleDateString()
                      : null;
                    return (
                      <div key={j} className="flex flex-wrap items-center gap-2 py-1 text-sm">
                        {badge(p.sourceRole, j)}
                        {p.setting && <span className="font-bold text-muted">{p.setting}:</span>}
                        <span className="text-ink">{String(p.value)}</span>
                        {posDate && <span className="text-xs font-semibold text-muted">· {posDate}</span>}
                      </div>
                    );
                  })}
                  <p className="mt-2 text-sm font-semibold italic text-muted">
                    {t("conflictNote")}
                  </p>
                  <button
                    type="button"
                    data-testid={`conflict-sources-${c.constructId}`}
                    onClick={() => openDrawer(`Conflict: ${c.constructId}`, `synthesisProfile.contradictions.${c.constructId}`, [c.constructId])}
                    className="mt-3 flex min-h-[44px] items-center gap-1 text-sm font-semibold text-action underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
                  >
                    View sources <ChevronRight className="size-4" aria-hidden />
                  </button>
                </div>
              );
            })}

            {(sp.hypotheses ?? []).map((h, i) => (
              <div key={i} className="mb-4 rounded-md border border-subtle bg-card p-5">
                <span className="mb-2 inline-block rounded-sm bg-surface px-2 py-1 text-xs font-semibold text-muted-strong">{t("hypothesisBadge")}</span>
                <p className="text-base leading-relaxed text-ink">{h.text}</p>
                <p className="mt-1.5 text-sm font-semibold text-muted">{t("hypothesisTest", { method: h.testVia })}</p>
              </div>
            ))}
          </div>

          {/* ── right rail ── */}
          <aside className="flex flex-col gap-4 lg:col-span-4">
            <div className="rounded-lg bg-card p-5 ">
              <h4 className="mb-3 font-heading text-base font-semibold">{t("coverage")}</h4>
              {(sp.evidenceSufficiency ?? []).map((s2) => (
                <div key={s2.domain} className="mb-2.5">
                  <div className="mb-1 flex items-center justify-between text-sm font-bold">
                    <span className="capitalize text-muted">{s2.domain.replaceAll("_", " ")}</span>
                    <span
                      className={cn(
                        s2.level === "sufficient" ? "text-emerald-800" : s2.level === "provisional" ? "text-warning" : "text-muted",
                      )}
                    >
                      {s2.level.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="h-[6px] overflow-hidden rounded-full bg-subtle">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        s2.level === "sufficient" ? "w-full bg-emerald-400" : s2.level === "provisional" ? "w-1/2 bg-amber-400" : "w-[8%] bg-slate-300",
                      )}
                    />
                  </div>
                </div>
              ))}
            </div>

            {(sp.missingEvidence ?? []).length > 0 && (
              <div className="rounded-lg border-[1.5px] border-dashed border-slate-300 bg-card p-5">
                <h4 className="mb-2 font-heading text-base font-semibold text-muted">{t("needsMore")}</h4>
                {(sp.missingEvidence ?? []).slice(0, 8).map((m, i) => (
                  <p key={i} className="py-1 text-sm font-semibold text-muted">
                    <span className="font-mono text-xs text-muted">{m.constructId}</span>{" "}
                    <span className="capitalize">{m.domain.replaceAll("_", " ")}</span> — {m.reason.replaceAll("_", " ")}
                  </p>
                ))}
              </div>
            )}

            {(sp.reportedContext ?? []).length > 0 && (
              <div className="rounded-lg bg-card p-5 ">
                <h4 className="mb-2 font-heading text-base font-semibold">{t("reportedContext")}</h4>
                {(sp.reportedContext ?? []).map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-sm font-semibold text-ink">{r.label}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-xs font-bold",
                        r.verificationStatus === "verified_official" ? "bg-slate-100 text-slate-700" : "bg-pink-50 text-pink-700",
                      )}
                    >
                      {r.verificationStatus === "verified_official" ? t("verifiedRecord") : t("unverifiedReport")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-card p-5 ">
              <h4 className="mb-2 font-heading text-base font-semibold">{t("badgeLegend")}</h4>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(BADGES).map(([k, b]) => (
                  <span key={k} className="rounded-sm px-2 py-1 text-xs font-semibold" style={{ background: b.bg, color: b.fg }}>
                    {b.label}
                  </span>
                ))}
                <span className="rounded-sm border border-dashed border-slate-300 bg-card px-2 py-1 text-xs font-semibold text-muted">
                  {t("needsMore")}
                </span>
              </div>
            </div>

            {(sp.limitations ?? []).length > 0 && (
              <div className="rounded-lg bg-card p-5 ">
                <h4 className="mb-2 font-heading text-base font-semibold">{t("limitations")}</h4>
                {(sp.limitations ?? []).map((l, i) => (
                  <p key={i} className="py-1 text-sm leading-relaxed text-muted">{l}</p>
                ))}
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* ── evidence drawer ── */}
      {drawer && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/25" onClick={() => setDrawer(null)}>
          <div
            role="dialog"
            aria-label={`Evidence for ${drawer.title}`}
            className="h-full w-full max-w-[520px] overflow-y-auto rounded-l-md border-l border-subtle bg-card p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold">{drawer.title}</h3>
              <button type="button" onClick={() => setDrawer(null)} aria-label={t("close")} className="rounded-full p-2 hover:bg-canvas-cool">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            {state.phase === "ready" && state.revision.fieldProvenance[drawer.provKey] && (
              <div className="mb-4 rounded-lg bg-surface p-4 text-sm leading-relaxed text-ink">
                {state.revision.fieldProvenance[drawer.provKey].contradiction === "range_published"
                  ? t("drawerRuleRange")
                  : t("drawerRuleConvergent")}{" "}
                {t("drawerVerification", { status: state.revision.fieldProvenance[drawer.provKey].verification })}
              </div>
            )}
            {drawer.evidence === null ? (
              <Loader2 className="mx-auto my-8 size-6 animate-spin text-action" aria-label="Loading evidence" />
            ) : drawer.evidence.length === 0 ? (
              <p className="text-sm font-semibold text-muted">{t("drawerNoRows")}</p>
            ) : (
              drawer.evidence.map((e) => {
                const b = BADGES[e.contributorRole] ?? BADGES.system;
                return (
                  <div key={e.id} className="mb-3 rounded-lg border-[1.5px] border-subtle p-4">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="rounded-sm px-2 py-1 text-xs font-semibold" style={{ background: b.bg, color: b.fg }}>
                        {b.label}
                      </span>
                      {e.discipline && <span className="text-xs font-bold text-muted">{e.discipline}</span>}
                      {e.setting && <span className="text-xs font-bold text-muted">· {e.setting}</span>}
                      <span className="text-xs font-semibold text-muted">· {new Date(e.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-sm font-semibold text-ink">
                      {e.knowledgeState
                        ? t("drawerDeclared", { state: e.knowledgeState.replaceAll("_", " ") })
                        : Array.isArray(e.value)
                          ? (e.value as string[]).join(", ")
                          : typeof e.value === "object"
                            ? JSON.stringify(e.value)
                            : String(e.value ?? "—")}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-muted">
                      {e.evidenceKind.replaceAll("_", " ")}
                      {e.independenceLevel ? ` · support: ${e.independenceLevel}` : ""}
                      {e.instrumentVersion ? ` · ${e.instrumentVersion}` : ""} · id {e.id.slice(0, 8)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
