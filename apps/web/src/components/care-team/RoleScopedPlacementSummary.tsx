"use client";

/**
 * RoleScopedPlacementSummary — the care-team read of the governing learning
 * profile (D01 16 / 1h–1j; four-area contract §2.4, §7).
 *
 * The SERVER decides what each role sees: the wire is built by allowlist from
 * the governing revision, never the parent payload with fields hidden, and
 * `omitted[]` names every withheld group. This component renders exactly that —
 * it NEVER client-filters a wider payload, and every omitted group becomes a
 * visible locked row (the UI hides nothing the server sent, and invents
 * nothing it did not).
 *
 * Read-only by construction: there is no input; the caller contributes through
 * the existing assessment instrument (`inputHref`). Fetch states degrade
 * honestly — a policy denial clears to an access state, a 503 to a retry, a
 * missing revision (404 → null) renders nothing.
 *
 * Accessibility (24): the areas are a real table with column headers; the
 * evidence state is a visible-text coverage chip; locked rows are visible text.
 */
import { useTranslations, useFormatter } from "next-intl";
import { Lock, ShieldCheck } from "lucide-react";
import type {
  CareTeamRole,
  DiscoveryAreaKey,
  OmittedGroup,
  RoleScopedPlacementSummary as Summary,
} from "@aivo/aivo-intelligence-contracts";
import { useResult } from "@/lib/api/useResult";
import {
  careTeamProfileFailure,
  getCareTeamLearningProfile,
} from "@/lib/api/care-team-learning-profile";
import { Card } from "@/components/primitives/Card";
import { AccessRevoked, PermissionRestricted } from "@/components/states/AccessStates";
import { ErrorState } from "@/components/states/ErrorState";
import { CoverageChip } from "@/components/parent/learning-profile/CoverageChip";

const ACADEMIC_AREAS = new Set<DiscoveryAreaKey>(["math", "ela"]);

function ApprovedLine({ summary }: { summary: Summary }) {
  const t = useTranslations("careTeam.placementSummary");
  const format = useFormatter();
  if (!summary.approvedAt) return <span>{t("pending")}</span>;
  return (
    <span>
      {t("approved", {
        version: summary.profileVersion,
        date: format.dateTime(new Date(summary.approvedAt), { dateStyle: "medium" }),
      })}
    </span>
  );
}

/** The academic area table (teacher / therapist — hidden entirely for a role
 *  whose grant omits academic levels). */
function AreaTable({ summary }: { summary: Summary }) {
  const t = useTranslations("careTeam.placementSummary");
  const ts = useTranslations("parent.learningProfile");
  return (
    <table className="mt-3 w-full border-collapse text-left text-[13px]">
      <thead>
        <tr className="border-b border-subtle text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          <th scope="col" className="py-1.5 pr-2">{t("columns.area")}</th>
          <th scope="col" className="px-2 py-1.5">{t("columns.classTarget")}</th>
          <th scope="col" className="px-2 py-1.5">{t("columns.startAt")}</th>
          <th scope="col" className="px-2 py-1.5">{t("columns.supports")}</th>
          <th scope="col" className="pl-2 py-1.5">{t("columns.evidence")}</th>
        </tr>
      </thead>
      <tbody>
        {summary.areas.map((area) => {
          const academic = ACADEMIC_AREAS.has(area.key);
          const nonAcademicNote = area.key === "speech" ? t("communicationProfile") : area.key === "sel" ? t("skillsSupports") : t("noGrade");
          return (
            <tr key={area.key} data-summary-area={area.key} className="border-b border-subtle/60 align-top">
              <th scope="row" className="py-2 pr-2 font-extrabold text-ink">{ts(`subjects.${area.key}`)}</th>
              {academic ? (
                <>
                  <td className="px-2 py-2 text-ink-2">{area.classTarget ?? "—"}</td>
                  <td className="px-2 py-2 text-ink-2">{area.instructionalStart ?? "—"}</td>
                </>
              ) : (
                <td className="px-2 py-2 text-muted-faint" colSpan={2}>{nonAcademicNote}</td>
              )}
              <td className="px-2 py-2 text-ink-2">
                {area.supports.length > 0 ? area.supports.join(", ") : "—"}
              </td>
              <td className="pl-2 py-2">
                <CoverageChip state={area.evidence.state} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The supports-only body (caregiver — academic levels omitted). */
function SupportsBody({ summary }: { summary: Summary }) {
  const t = useTranslations("careTeam.placementSummary");
  const ts = useTranslations("parent.learningProfile");
  return (
    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
      {summary.areas.map((area) => (
        <div key={area.key} data-summary-area={area.key} className="rounded-[12px] bg-surface px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-extrabold text-ink">{ts(`subjects.${area.key}`)}</span>
            <CoverageChip state={area.evidence.state} />
          </div>
          <p className="mt-1 text-[12px] text-ink-2">{area.supports.length > 0 ? area.supports.join(", ") : "—"}</p>
        </div>
      ))}
    </div>
  );
}

function LockedRows({ omitted }: { omitted: readonly OmittedGroup[] }) {
  const t = useTranslations("careTeam.placementSummary");
  if (omitted.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("lockedTitle")}</div>
      <ul className="mt-1.5 flex flex-col gap-1">
        {omitted.map((group) => (
          <li key={group} data-locked={group} className="flex items-center gap-2 text-[12.5px] text-muted">
            <Lock className="size-[13px] shrink-0 text-muted-faint" aria-hidden />
            <span className="font-bold text-ink-2">{t(`omitted.${group}`)}</span>
            <span className="text-muted-faint">· {t("notInGrant")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pure presentation over an already-fetched summary (exported for tests). */
export function RoleScopedPlacementSummaryCard({
  summary,
  inputHref,
}: {
  summary: Summary;
  inputHref?: string;
}) {
  const t = useTranslations("careTeam.placementSummary");
  const ts = useTranslations("parent.learningProfile");
  const academicOmitted = summary.omitted.includes("academic_levels");
  const footerKey =
    summary.role === "teacher" ? "teacherFooter" : summary.role === "therapist" ? "therapistFooter" : "caregiverFooter";
  const addLabel = summary.role === "teacher" ? t("addInput") : t("addNotice");

  return (
    <Card padding="md" data-care-summary={summary.role}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-[15px] font-bold text-ink">{t("title")}</h2>
        <span className="inline-flex items-center gap-1.5 rounded-pill bg-surface px-2.5 py-1 text-[11px] font-extrabold text-muted-strong">
          <ShieldCheck className="size-[13px]" aria-hidden />
          {t("readOnly")}
        </span>
      </div>
      <p className="mt-0.5 text-[12px] text-muted-faint">
        <ApprovedLine summary={summary} />
      </p>

      {academicOmitted ? <SupportsBody summary={summary} /> : <AreaTable summary={summary} />}

      {summary.communication && (
        <section className="mt-3">
          <div className="text-[12px] font-extrabold text-ink-2">{t("communicationTitle")}</div>
          <dl className="mt-1 flex flex-col gap-1">
            {summary.communication.dimensions.map((d) => (
              <div key={d.key} className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <dt className="text-muted">{ts(`speech.dimensions.${d.key}`)}</dt>
                <dd className="font-extrabold text-ink">{d.level}</dd>
              </div>
            ))}
            {summary.communication.accessMode && (
              <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <dt className="text-muted">{t("accessMode")}</dt>
                <dd className="font-extrabold text-ink">{summary.communication.accessMode}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {summary.sel && (
        <section className="mt-3">
          <div className="text-[12px] font-extrabold text-ink-2">{t("selTitle")}</div>
          {summary.sel.strengths && summary.sel.strengths.length > 0 && (
            <p className="mt-1 text-[12.5px] text-ink-2">
              <span className="font-extrabold">{t("strengths")}: </span>
              {summary.sel.strengths.join(", ")}
            </p>
          )}
          {summary.sel.supports.length > 0 && (
            <p className="mt-0.5 text-[12.5px] text-ink-2">
              <span className="font-extrabold">{t("supports")}: </span>
              {summary.sel.supports.join(", ")}
            </p>
          )}
        </section>
      )}

      <LockedRows omitted={summary.omitted} />

      <p className="mt-3 border-t border-subtle pt-2.5 text-[11.5px] leading-relaxed text-muted-faint">{t(footerKey)}</p>

      {inputHref && (
        <a
          href={inputHref}
          className="mt-2 inline-flex min-h-11 items-center text-[12.5px] font-extrabold text-primary-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {addLabel}
        </a>
      )}
    </Card>
  );
}

/** The mounted, self-fetching summary. */
export function RoleScopedPlacementSummary({
  learnerId,
  role,
  inputHref,
}: {
  learnerId: string;
  role: CareTeamRole;
  inputHref?: string;
}) {
  const t = useTranslations("careTeam.placementSummary");
  const result = useResult(() => getCareTeamLearningProfile(learnerId, role), [learnerId, role]);

  if (result.status === "loading") {
    return <div className="h-40 animate-pulse rounded-card bg-surface" aria-hidden />;
  }
  if (result.status === "error") {
    const failure = careTeamProfileFailure(result);
    if (failure?.kind === "policy_denied") return <AccessRevoked />;
    if (failure?.kind === "forbidden") return <PermissionRestricted title={t("notInGrant")} />;
    return <ErrorState onRetry={() => result.reload()} refText={result.error?.ref} />;
  }
  if (!result.data) return null;
  return <RoleScopedPlacementSummaryCard summary={result.data} inputHref={inputHref} />;
}
