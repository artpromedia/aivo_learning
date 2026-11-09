"use client";

/**
 * Workstream 8 F — adult progress panels for the latest (or a chosen)
 * completed lesson session, read verbatim from the learning-svc session
 * summary:
 *
 *   EvidenceTriad   did independently · with support (accommodation vs
 *                   scaffold named) · still uncertain (why)
 *   NextChangeList  keep / fade (reversible) / restore / check / unchanged
 *   LastingVsDone   completion vs retention/transfer — tracked apart, and
 *                   honestly "not tracked yet" where the counters do not exist
 *   RecentChanges   the decision ledger incl. a credible regression and why
 *   PermissionLanes curriculum (role-gated) · preferences (now) · measured
 *                   (read-only; correction = review request)
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ASSISTANCE_KINDS, COMPOSITION_METHODS, EVIDENCE_DIMENSIONS, TASK_DEMANDS } from "@aivo/lesson-shell/client";
import { getLearnerTaskEvidence } from "@/lib/api/adaptive-learning";
import { useResult } from "@/lib/api/useResult";
import type { SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { SixStateChip } from "@/components/brain/state-kit";
import { Card } from "@/components/primitives/Card";
import { ContentSourceChip, EvidenceClassChip, LessonRoleChip, TargetStatusChip } from "./chips";
import { tutorLabel } from "./DomainPanels";
import { BridgeCopy } from "./BridgeCopy";

export function SessionHeader({ s, learnerId }: { s: SessionAdaptiveSummary; learnerId: string }) {
  const t = useTranslations("adaptive.progress");
  return (
    <Card padding="md">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-heading text-lg font-bold text-ink">
          {t("sessionTitle", { subject: s.subject, tutor: tutorLabel(s.tutorSlug) })}
        </h2>
        <ContentSourceChip source={s.contentSource} fallbackReason={s.fallbackReason} />
        {s.conformance ? <LessonRoleChip role={s.conformance.servedRole} /> : null}
      </div>
      <p className="mt-1 text-xs text-muted">
        {[
          s.completedAt ? new Date(s.completedAt).toLocaleString() : null,
          s.durationMinutes != null ? t("minutes", { n: s.durationMinutes }) : null,
          t("sessionId", { id: s.sessionId.slice(0, 8) }),
          s.contract?.standardCodes[0] ? t("target", { code: s.contract.standardCodes[0] }) : null,
          s.contract?.bridgeSkills.length ? t("bridge", { list: s.contract.bridgeSkills.map((b) => b.title).join(", ") }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {/* D08: the server's bridge naming, in parent words (§19). */}
      {s.bridge ? (
        <div className="mt-2">
          <BridgeCopy kind={s.bridge.kind} audience="parent" plannedSessions={s.bridge.plannedSessions} target={s.contract?.objectiveText ?? null} />
        </div>
      ) : null}
      {s.contract ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <TargetStatusChip status={s.contract.targetStatus} />
          <span>{s.contract.objectiveText ?? t("noObjectiveText")}</span>
          <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/brain-profile/${s.tutorSlug}`} className="font-bold text-violet-700 hover:underline">
            {t("whyThisLesson")}
          </Link>
        </p>
      ) : null}
    </Card>
  );
}

export function EvidenceTriad({ s }: { s: SessionAdaptiveSummary }) {
  const t = useTranslations("adaptive.progress.triad");
  const requiredAcc = new Set(s.contract?.requiredAccommodations ?? []);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card padding="md">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("independent")}</h3>
          <EvidenceClassChip cls={s.independent.length ? "measured" : "not_assessed"} />
        </div>
        <p className="mt-1 font-heading text-2xl font-bold text-emerald-600">{s.independent.length}</p>
        <p className="text-xs text-muted">{t("independentSub")}</p>
        <ul className="mt-2 space-y-1 text-xs">
          {s.independent.map((r) => (
            <li key={r.skillId} className="flex items-center gap-2">
              <span className="text-emerald-600">✓</span>
              <span className="font-mono">{r.standardCode ?? r.skillId}</span>
              {r.isBridge ? <LessonRoleChip role="bridge" /> : null}
              <span className="text-muted">{r.correct}/{r.attempted}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card padding="md">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("supported")}</h3>
          <EvidenceClassChip cls={s.supported.length ? "measured" : "not_assessed"} />
        </div>
        <p className="mt-1 font-heading text-2xl font-bold text-sky-600">{s.supported.reduce((n, r) => n + r.attempted, 0)}</p>
        <p className="text-xs text-muted">{t("supportedSub")}</p>
        <ul className="mt-2 space-y-1 text-xs">
          {s.supported.map((r) => (
            <li key={r.skillId} className="flex flex-wrap items-center gap-2">
              <SixStateChip state={r.outcome} />
              <span className="font-mono">{r.standardCode ?? r.skillId}</span>
              <span className="text-muted">{t(`reason.${r.reason}`, { hints: r.hintsUsed ?? 0 })}</span>
            </li>
          ))}
        </ul>
        {requiredAcc.size ? <p className="mt-2 text-xs text-muted">{t("accommodationNote", { list: [...requiredAcc].join(", ") })}</p> : null}
        <p className="mt-1 text-xs text-muted">{t("supportedNote")}</p>
      </Card>
      <Card padding="md">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("uncertain")}</h3>
          <EvidenceClassChip cls="provisional" />
        </div>
        {s.uncertain.length ? (
          <ul className="mt-2 space-y-2 text-xs">
            {s.uncertain.map((u) => (
              <li key={u.skillId}>
                <span className="font-mono font-bold text-ink">{u.skillId}</span>
                <span className="block text-muted">
                  {u.status === "regressed"
                    ? t("uncertainReason.regressed")
                    : u.observations < u.required
                      ? t("uncertainReason.fewObservations")
                      : t("uncertainReason.mixed")}{" "}
                  ({u.observations}/{u.required})
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted">{t("noneUncertain")}</p>
        )}
      </Card>
    </div>
  );
}

const KIND_TONE: Record<SessionAdaptiveSummary["nextChanges"][number]["kind"], string> = {
  keep: "bg-emerald-50 text-emerald-700",
  fade_reversible: "bg-amber-50 text-amber-700",
  restore: "bg-sky-50 text-sky-700",
  check: "bg-violet-50 text-violet-700",
  unchanged: "bg-slate-100 text-slate-600",
};

export function NextChangeList({ s }: { s: SessionAdaptiveSummary }) {
  const t = useTranslations("adaptive.progress.next");
  return (
    <Card padding="md">
      <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      {s.nextChanges.length ? (
        <ul className="mt-2 space-y-2">
          {s.nextChanges.map((c, i) => (
            <li key={`${c.kind}-${i}`} className="flex flex-wrap items-start gap-2 text-xs">
              <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${KIND_TONE[c.kind]}`}>{t(c.kind)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{c.what}</span>
                <span className="block text-muted">{c.why}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted">{t("none")}</p>
      )}
    </Card>
  );
}

export function LastingVsDone({ s }: { s: SessionAdaptiveSummary }) {
  const t = useTranslations("adaptive.progress.lasting");
  return (
    <Card padding="md">
      <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      <dl className="mt-2 grid grid-cols-3 gap-3 text-xs">
        <div>
          <dt className="text-muted">{t("completed")}</dt>
          <dd className="font-heading text-xl font-bold text-ink">{s.lastingVsDone.sessionsCompleted}</dd>
        </div>
        <div>
          <dt className="text-muted">{t("retention")}</dt>
          <dd className="font-heading text-xl font-bold text-slate-400">—</dd>
          <dd className="text-xs text-muted">{t("notTracked")}</dd>
        </div>
        <div>
          <dt className="text-muted">{t("transfer")}</dt>
          <dd className="font-heading text-xl font-bold text-slate-400">—</dd>
          <dd className="text-xs text-muted">{t("notTracked")}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-muted">{t("note")}</p>
    </Card>
  );
}

export function RecentChanges({ s }: { s: SessionAdaptiveSummary }) {
  const t = useTranslations("adaptive.progress.recent");
  if (!s.recentChanges.length) return null;
  return (
    <Card padding="md">
      <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      <ul className="mt-2 space-y-1.5 text-xs">
        {s.recentChanges.slice(0, 8).map((c, i) => (
          <li key={i} className="flex gap-3">
            <span className="shrink-0 font-mono text-xs text-muted">{c.at ? new Date(c.at).toLocaleDateString() : "—"}</span>
            <span className={c.kind === "regression" ? "font-bold text-amber-800" : "text-ink"}>{c.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function PermissionLanes({ learnerId, s }: { learnerId: string; s: SessionAdaptiveSummary }) {
  const t = useTranslations("adaptive.progress.lanes");
  const base = `/parent/learners/${encodeURIComponent(learnerId)}`;
  return (
    <Card padding="md">
      <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      <div className="mt-2 grid gap-3 md:grid-cols-3 text-xs">
        <div className="rounded-2xl border border-subtle p-3">
          <div className="font-extrabold text-ink">{t("curriculum")}</div>
          <p className="mt-1 text-muted">{s.contract?.standardCodes[0] ? t("curriculumBody", { code: s.contract.standardCodes[0] }) : t("curriculumNone")}</p>
          <Link href={`${base}/curriculum`} className="mt-2 inline-block font-bold text-violet-700 hover:underline">{t("curriculumCta")}</Link>
        </div>
        <div className="rounded-2xl border border-subtle p-3">
          <div className="font-extrabold text-ink">{t("preferences")}</div>
          <p className="mt-1 text-muted">{t("preferencesBody")}</p>
          <Link href={`${base}/learning-profile`} className="mt-2 inline-block font-bold text-violet-700 hover:underline">{t("preferencesCta")}</Link>
        </div>
        <div className="rounded-2xl border border-subtle p-3">
          <div className="font-extrabold text-ink">🔒 {t("measured")}</div>
          <p className="mt-1 text-muted">{t("measuredBody")}</p>
          <Link href={`${base}/brain-profile#corrections`} className="mt-2 inline-block font-bold text-violet-700 hover:underline">{t("measuredCta")}</Link>
        </div>
      </div>
    </Card>
  );
}

const ADULT_DEMANDS = new Set<string>(TASK_DEMANDS);
const ADULT_ASSISTS = new Set<string>(ASSISTANCE_KINDS);
const ADULT_METHODS = new Set<string>(COMPOSITION_METHODS);
const ADULT_STATUSES = new Set(["demonstrated", "not_demonstrated", "uncertain"]);
const ADULT_DIMENSIONS = new Set<string>(EVIDENCE_DIMENSIONS);

/**
 * task-support@v1 evidence from the server's receipts (authorized adults):
 * keeps "chose the form" apart from "made their own sentence", names the
 * help used without treating access (read-aloud, AAC) as lower
 * independence, and shows each item's review status. Uncertainty stays
 * visible. No diagnosis, no plan changes. Renders nothing when the route
 * is unavailable or refuses (learner token, other tenant).
 */
export function TaskSupportEvidence({ learnerId }: { learnerId: string }) {
  const t = useTranslations("adaptive.progress.components");
  const td = useTranslations("domain.cl.ts.dimension");
  const r = useResult(() => getLearnerTaskEvidence(learnerId), [learnerId]);
  if (r.status !== "success" || !r.data) return null;
  const rows = r.data.receipts.flatMap((rc) =>
    rc.evidence.dimensions.filter((d) => d.status !== "not_assessed").map((d) => ({ rc, d })),
  );
  if (rows.length === 0) return null;
  return (
    <Card padding="md">
      <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={t("heading")}>
        <table className="w-full min-w-[640px] text-left text-xs" data-testid="component-evidence">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.target")}</th>
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.component")}</th>
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.demand")}</th>
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.assistance")}</th>
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.method")}</th>
              <th scope="col" className="py-1 pe-3 font-bold">{t("col.status")}</th>
              <th scope="col" className="py-1 font-bold">{t("col.review")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ rc, d }) => {
              const kinds = [...new Set(rc.evidence.assistance.map((a) => a.kind).filter((k) => k !== "accommodation"))];
              const access = d.accessConditions.length > 0 || rc.evidence.assistance.some((a) => a.kind === "accommodation");
              const help = [
                ...(access ? [t("assist.access")] : []),
                ...kinds.map((k) => (ADULT_ASSISTS.has(k) ? t(`assist.${k}`) : k)),
              ];
              const clar = rc.evidence.clarification?.reason;
              return (
                <tr key={`${rc.responseId}-${d.dimension}`} className="border-t border-slate-100 align-top text-ink" data-demand={d.demand}>
                  <td className="py-1.5 pe-3">{rc.construct}</td>
                  <td className="py-1.5 pe-3">{ADULT_DIMENSIONS.has(d.dimension) ? td(d.dimension) : d.dimension}</td>
                  <td className="py-1.5 pe-3 font-bold">{ADULT_DEMANDS.has(d.demand) ? t(`demand.${d.demand}`) : t("unknown")}</td>
                  <td className="py-1.5 pe-3">{help.length ? help.join(", ") : t("assist.none")}</td>
                  <td className="py-1.5 pe-3">{ADULT_METHODS.has(rc.evidence.method) ? t(`method.${rc.evidence.method}`) : t("unknown")}</td>
                  <td className="py-1.5 pe-3">
                    {ADULT_STATUSES.has(d.status) ? t(`status.${d.status}`) : t("unknown")}
                    {d.independence !== "independent" ? <span className="block text-xs text-muted">{t(`independence.${d.independence}`)}</span> : null}
                    {!d.countsTowardMastery ? <span className="block text-xs text-muted">{t("notMastery")}</span> : null}
                    {clar ? <span className="block text-xs text-muted">{t(`clarification.${clar}`)}</span> : null}
                  </td>
                  <td className="py-1.5">{rc.itemReviewStatus === "approved" ? t("review.approved") : t("review.notApproved", { status: rc.itemReviewStatus })}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">{t("note")}</p>
    </Card>
  );
}
