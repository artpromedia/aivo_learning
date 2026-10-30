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
  learner: { bg: "#F3E8FF", fg: "#6D28D9", label: "Learner demonstrated" },
  parent: { bg: "#FCE7F3", fg: "#BE185D", label: "Parent reported" },
  caregiver: { bg: "#FEF3C7", fg: "#B45309", label: "Caregiver reported" },
  teacher: { bg: "#CFFAFE", fg: "#0E7490", label: "Teacher observed" },
  therapist: { bg: "#D1FAE5", fg: "#047857", label: "Therapist observed" },
  official: { bg: "#E2E8F0", fg: "#334155", label: "Official record" },
  system: { bg: "#E0E7FF", fg: "#4338CA", label: "System-derived" },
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
      positions: Array<{ sourceRole: string; setting?: string; value: unknown; evidenceIds: string[] }>;
      status: string;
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
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-label="Loading" />
      </div>
    );
  }

  if (state.phase === "reason_required") {
    const draft = reasonDraft.trim();
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-[#F8F7FC] px-6 text-ink">
        <form
          className="w-full max-w-[520px] rounded-[26px] bg-white p-8 text-center shadow-[0_24px_60px_-28px_rgb(var(--brand-600-rgb)/0.2)]"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.length === 0) return;
            setState({ phase: "loading" });
            setSupportReason(draft.slice(0, SUPPORT_REASON_MAX));
          }}
        >
          <Scale className="mx-auto mb-3 size-10 text-primary" aria-hidden />
          <h1 className="font-heading text-[24px] font-bold">{t("supportReasonTitle")}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
            {t("supportReasonBody", { name: learnerName })}
          </p>
          <label className="mt-5 block text-left text-[14px] font-bold text-ink" htmlFor="support-reason">
            {t("supportReasonLabel")}
          </label>
          <textarea
            id="support-reason"
            value={reasonDraft}
            maxLength={SUPPORT_REASON_MAX}
            onChange={(e) => setReasonDraft(e.target.value)}
            rows={3}
            className="mt-1.5 w-full rounded-[14px] border-[1.5px] border-subtle px-3.5 py-2.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button
            type="submit"
            disabled={draft.length === 0}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-[15px] font-bold text-white shadow-purple disabled:opacity-50"
          >
            {t("supportReasonCta")}
          </button>
        </form>
      </div>
    );
  }

  if (state.phase === "unavailable" || state.phase === "empty") {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-[#F8F7FC] px-6 text-ink">
        <div className="w-full max-w-[520px] rounded-[26px] bg-white p-8 text-center shadow-[0_24px_60px_-28px_rgb(var(--brand-600-rgb)/0.2)]">
          <Scale className="mx-auto mb-3 size-10 text-primary" aria-hidden />
          <h1 className="font-heading text-[24px] font-bold">
            {state.phase === "empty" ? t("emptyTitle") : t("unavailableTitle")}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
            {state.phase === "empty"
              ? t("emptyBody", { name: learnerName })
              : t("unavailableBody")}
          </p>
          {state.phase === "empty" && (
            <button
              type="button"
              onClick={synthesize}
              disabled={acting === "synthesize"}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-[15px] font-bold text-white shadow-purple"
            >
              {acting === "synthesize" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCcw className="size-4" aria-hidden />}
              {t("synthesizeCta")}
            </button>
          )}
          {notice && <p className="mt-4 text-[14px] font-semibold text-muted">{notice}</p>}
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
      <span key={key} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: b.bg, color: b.fg }}>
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
          "mb-4 rounded-[20px] border-[1.5px] bg-white p-5",
          opts.flag === "conflict" ? "border-[#FED7AA]" : opts.flag === "hypothesis" ? "border-[#C7D2FE]" : "border-subtle",
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="font-heading text-[18px] font-semibold text-ink">{opts.title}</h3>
          {prov && (
            <span className="shrink-0 text-[13px] font-bold text-muted-faint">
              {t("confidence", { percent: (prov.confidence * 100).toFixed(0) })}
            </span>
          )}
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(prov?.sourceRoles ?? []).map((r, i) => badge(r, i))}
          {prov?.contradiction === "range_published" && (
            <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[12px] font-bold text-orange-700">
              {t("rangePublished")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {opts.items.map((item) => (
            <span key={item} className="rounded-full bg-[#F4F1FB] px-3.5 py-1.5 text-[14px] font-semibold text-[#4B4364]">
              {item}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openDrawer(opts.title, opts.provKey, opts.constructIds)}
          className="mt-3 flex items-center gap-1 text-[14px] font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("sources")} <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <div className="theme-cool font-rounded min-h-screen bg-[#F8F7FC] text-ink">
      {/* ── header ── */}
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 py-4 sm:px-9">
          <div>
            <h1 className="font-heading text-[24px] font-bold">
              {t("headerTitle", { name: learnerName })}{" "}
              <span className="text-muted-faint">· {t("revision", { version: revision.profileVersion })}</span>
            </h1>
            <p className="text-[13.5px] font-semibold text-muted">
              {new Date(revision.createdAt).toLocaleDateString()} · {revision.revisionReason} ·{" "}
              {revision.synthesisVersion ?? "baseline writer"} ·{" "}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[12px] font-bold",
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
              className="flex items-center gap-2 rounded-full border-[1.5px] border-subtle bg-white px-4 py-2.5 text-[14px] font-bold text-muted"
            >
              {acting === "synthesize" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCcw className="size-4" aria-hidden />}
              {t("resynthesize")}
            </button>
            {canApprove && (
              <button
                type="button"
                onClick={() => approve(revision.id)}
                disabled={acting !== null}
                className="flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-[15px] font-bold text-white shadow-purple"
              >
                {acting === "approve" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
                {t("approve", { version: revision.profileVersion })}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-6 py-7 sm:px-9">
        {/* legal banner */}
        <div className="mb-6 flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
          <p className="text-[14px] leading-relaxed text-amber-900">
            {t("legalBanner")}
          </p>
        </div>
        {notice && <p className="mb-4 text-[14px] font-bold text-primary">{notice}</p>}

        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* ── assertion column ── */}
          <div>
            {assertionCard({ title: "Strengths", provKey: "synthesisProfile.strengths", constructIds: ["STR-01"], items: sp.strengths ?? [] })}
            {assertionCard({ title: "Interests & motivators", provKey: "synthesisProfile.interestsAndMotivators", constructIds: ["INT-01"], items: sp.interestsAndMotivators ?? [] })}
            {sp.communicationProfile && (
              <div className="mb-4 rounded-[20px] border-[1.5px] border-subtle bg-white p-5">
                <h3 className="mb-2 font-heading text-[18px] font-semibold">{t("communication")}</h3>
                <div className="mb-3 flex flex-wrap gap-2">
                  {sp.communicationProfile.expressiveForms.map((f) => (
                    <span key={f} className="rounded-full bg-[#F4F1FB] px-3.5 py-1.5 text-[14px] font-semibold text-[#4B4364]">{f}</span>
                  ))}
                  {sp.communicationProfile.aacAvailable && (
                    <span className="rounded-full bg-violet-50 px-3.5 py-1.5 text-[14px] font-bold text-violet-700">{t("aacAvailable")}</span>
                  )}
                </div>
                {sp.communicationProfile.bySetting.length > 1 && (
                  <div className="rounded-[14px] bg-[#FBFAFE] p-3.5">
                    <p className="mb-2 text-[13px] font-bold text-muted">{t("bySetting")}</p>
                    {sp.communicationProfile.bySetting.map((s, i) => (
                      <div key={i} className="flex items-center gap-2 py-1 text-[14px]">
                        {badge(s.sourceRole, i)}
                        <span className="font-bold text-muted">{s.setting}:</span>
                        <span className="text-[#4B4364]">{(Array.isArray(s.forms) ? s.forms : [s.forms]).join(", ")}</span>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => openDrawer("Communication & access", "synthesisProfile.communicationProfile", ["COM-01", "COM-MODE", "ACC-RESPONSE"])}
                  className="mt-3 flex items-center gap-1 text-[14px] font-bold text-primary"
                >
                  {t("sources")} <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
            {assertionCard({ title: "Regulation & effective supports", provKey: "synthesisProfile.regulationSupports", constructIds: ["REG-01", "REG-02", "REG-03"], items: sp.regulationSupports ?? [] })}
            {assertionCard({ title: "Sensory access needs", provKey: "synthesisProfile.sensoryAccessNeeds", constructIds: ["SEN-01", "SEN-NOTES"], items: sp.sensoryAccessNeeds ?? [] })}

            {(revision.accommodations ?? []).length > 0 && (
              <div className="mb-4 rounded-[20px] border-[1.5px] border-subtle bg-white p-5">
                <h3 className="mb-3 font-heading text-[18px] font-semibold">{t("accommodations")}</h3>
                {revision.accommodations.map((a) => (
                  <div key={a.accommodation} className="flex items-center justify-between gap-3 border-t border-subtle py-2 first:border-t-0">
                    <span className="text-[14.5px] font-semibold text-[#4B4364]">{a.accommodation}</span>
                    <span className="flex items-center gap-1.5">
                      {badge(a.source === "iep" ? "official" : a.source, a.accommodation)}
                      {a.required && (
                        <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white">{t("requiredNeverFaded")}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(sp.contradictions ?? []).map((c, i) => (
              <div key={i} className="mb-4 rounded-[20px] border-[1.5px] border-[#FED7AA] bg-white p-5">
                <div className="mb-2 flex items-center gap-2">
                  <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[12px] font-bold text-orange-700">{t("conflictBadge")}</span>
                  <span className="font-mono text-[12px] font-bold text-muted-faint">{c.constructId}</span>
                </div>
                <p className="mb-3 text-[15px] leading-relaxed text-[#4B4364]">{c.summary}</p>
                {c.positions.map((p, j) => (
                  <div key={j} className="flex items-center gap-2 py-1 text-[14px]">
                    {badge(p.sourceRole, j)}
                    {p.setting && <span className="font-bold text-muted">{p.setting}:</span>}
                    <span className="text-[#4B4364]">{String(p.value)}</span>
                  </div>
                ))}
                <p className="mt-2 text-[13px] font-semibold italic text-muted-faint">
                  {t("conflictNote")}
                </p>
              </div>
            ))}

            {(sp.hypotheses ?? []).map((h, i) => (
              <div key={i} className="mb-4 rounded-[20px] border-[1.5px] border-[#C7D2FE] bg-white p-5">
                <span className="mb-2 inline-block rounded-full bg-indigo-50 px-2.5 py-1 text-[12px] font-bold text-indigo-700">{t("hypothesisBadge")}</span>
                <p className="text-[15px] leading-relaxed text-[#4B4364]">{h.text}</p>
                <p className="mt-1.5 text-[13px] font-semibold text-muted-faint">{t("hypothesisTest", { method: h.testVia })}</p>
              </div>
            ))}
          </div>

          {/* ── right rail ── */}
          <aside className="flex flex-col gap-4">
            <div className="rounded-[20px] bg-white p-5 shadow-[0_10px_28px_rgba(60,40,110,0.06)]">
              <h4 className="mb-3 font-heading text-[16px] font-semibold">{t("coverage")}</h4>
              {(sp.evidenceSufficiency ?? []).map((s2) => (
                <div key={s2.domain} className="mb-2.5">
                  <div className="mb-1 flex items-center justify-between text-[13px] font-bold">
                    <span className="capitalize text-muted">{s2.domain.replaceAll("_", " ")}</span>
                    <span
                      className={cn(
                        s2.level === "sufficient" ? "text-emerald-600" : s2.level === "provisional" ? "text-amber-600" : "text-slate-400",
                      )}
                    >
                      {s2.level.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="h-[6px] overflow-hidden rounded-full bg-[#EFEAF8]">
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
              <div className="rounded-[20px] border-[1.5px] border-dashed border-slate-300 bg-white p-5">
                <h4 className="mb-2 font-heading text-[16px] font-semibold text-slate-400">{t("needsMore")}</h4>
                {(sp.missingEvidence ?? []).slice(0, 8).map((m, i) => (
                  <p key={i} className="py-1 text-[13.5px] font-semibold text-muted">
                    <span className="font-mono text-[12px] text-muted-faint">{m.constructId}</span>{" "}
                    <span className="capitalize">{m.domain.replaceAll("_", " ")}</span> — {m.reason.replaceAll("_", " ")}
                  </p>
                ))}
              </div>
            )}

            {(sp.reportedContext ?? []).length > 0 && (
              <div className="rounded-[20px] bg-white p-5 shadow-[0_10px_28px_rgba(60,40,110,0.06)]">
                <h4 className="mb-2 font-heading text-[16px] font-semibold">{t("reportedContext")}</h4>
                {(sp.reportedContext ?? []).map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-[13.5px] font-semibold text-[#4B4364]">{r.label}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold",
                        r.verificationStatus === "verified_official" ? "bg-slate-100 text-slate-700" : "bg-pink-50 text-pink-700",
                      )}
                    >
                      {r.verificationStatus === "verified_official" ? t("verifiedRecord") : t("unverifiedReport")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-[20px] bg-white p-5 shadow-[0_10px_28px_rgba(60,40,110,0.06)]">
              <h4 className="mb-2 font-heading text-[16px] font-semibold">{t("badgeLegend")}</h4>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(BADGES).map(([k, b]) => (
                  <span key={k} className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: b.bg, color: b.fg }}>
                    {b.label}
                  </span>
                ))}
                <span className="rounded-full border-[1.5px] border-dashed border-slate-300 bg-white px-2.5 py-1 text-[12px] font-bold text-slate-400">
                  {t("needsMore")}
                </span>
              </div>
            </div>

            {(sp.limitations ?? []).length > 0 && (
              <div className="rounded-[20px] bg-white p-5 shadow-[0_10px_28px_rgba(60,40,110,0.06)]">
                <h4 className="mb-2 font-heading text-[16px] font-semibold">{t("limitations")}</h4>
                {(sp.limitations ?? []).map((l, i) => (
                  <p key={i} className="py-1 text-[13px] leading-relaxed text-muted">{l}</p>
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
            className="h-full w-full max-w-[520px] overflow-y-auto bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-[20px] font-bold">{drawer.title}</h3>
              <button type="button" onClick={() => setDrawer(null)} aria-label={t("close")} className="rounded-full p-2 hover:bg-[#F4F1FB]">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            {state.phase === "ready" && state.revision.fieldProvenance[drawer.provKey] && (
              <div className="mb-4 rounded-[14px] bg-[#FBFAFE] p-4 text-[14px] leading-relaxed text-[#4B4364]">
                {state.revision.fieldProvenance[drawer.provKey].contradiction === "range_published"
                  ? t("drawerRuleRange")
                  : t("drawerRuleConvergent")}{" "}
                {t("drawerVerification", { status: state.revision.fieldProvenance[drawer.provKey].verification })}
              </div>
            )}
            {drawer.evidence === null ? (
              <Loader2 className="mx-auto my-8 size-6 animate-spin text-primary" aria-label="Loading evidence" />
            ) : drawer.evidence.length === 0 ? (
              <p className="text-[14px] font-semibold text-muted">{t("drawerNoRows")}</p>
            ) : (
              drawer.evidence.map((e) => {
                const b = BADGES[e.contributorRole] ?? BADGES.system;
                return (
                  <div key={e.id} className="mb-3 rounded-[14px] border-[1.5px] border-subtle p-4">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: b.bg, color: b.fg }}>
                        {b.label}
                      </span>
                      {e.discipline && <span className="text-[12px] font-bold text-muted-faint">{e.discipline}</span>}
                      {e.setting && <span className="text-[12px] font-bold text-muted-faint">· {e.setting}</span>}
                      <span className="text-[12px] font-semibold text-muted-faint">· {new Date(e.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-[14.5px] font-semibold text-[#4B4364]">
                      {e.knowledgeState
                        ? t("drawerDeclared", { state: e.knowledgeState.replaceAll("_", " ") })
                        : Array.isArray(e.value)
                          ? (e.value as string[]).join(", ")
                          : typeof e.value === "object"
                            ? JSON.stringify(e.value)
                            : String(e.value ?? "—")}
                    </p>
                    <p className="mt-1 text-[12.5px] font-semibold text-muted-faint">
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
