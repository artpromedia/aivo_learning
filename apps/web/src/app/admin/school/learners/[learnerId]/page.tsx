import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { readReturnParam } from "@aivo/admin-contracts";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { CUSTOMER_RETURN_PREFIXES } from "@/lib/admin-dashboard/navigation";
import { getSchoolLearner, type SchoolLearnerSection } from "@/lib/admin-dashboard/sources/school-learner";
import { SectionRetry } from "@/components/admin/SectionRetry";
import { DistrictSchoolProctoringCard } from "@/components/admin/school-proctoring/DistrictSchoolProctoringCard";
import { StaffDiscoveryEntryCard } from "@/components/discovery/StaffDiscoveryEntryCard";
import { DistrictBrainReview } from "@/components/brain/DistrictBrainReview";

/**
 * School learner detail — /admin/school/learners/[learnerId].
 *
 * Authorized drilldown: six sections, each separately authorized and each
 * reporting its own state. Three rules the page exists to enforce:
 *
 *   1. Permission is evaluated BEFORE any read is attempted. A principal
 *      asking for the IEP section is told the section needs the SPED Lead role
 *      — not that an endpoint is missing, which would disclose whether
 *      special-education data exists for this learner.
 *   2. A section with no data distinguishes a FAILED READ (transport class +
 *      support reference + retry when retryable) from a CONTRACT GAP (a named
 *      endpoint nobody has built). Retrying the second is pointless and the
 *      page does not pretend otherwise.
 *   3. A learner outside the caller's campus scope is not found, not
 *      forbidden. A 403 would confirm the learner exists in another school.
 *
 * Campus comes from the canonical school-scope resolution
 * (resolveSchoolPageScope); reads go through readService
 * (lib/admin-dashboard/sources/*), not @/lib/api — this is a server
 * component, and @/lib/api is the browser transport.
 */
export default async function SchoolLearnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ learnerId }, scope, query] = await Promise.all([
    params,
    resolveSchoolPageScope(searchParams),
    searchParams,
  ]);
  const returnHref = readReturnParam(query, CUSTOMER_RETURN_PREFIXES);
  const { session, schoolId } = scope;
  const t = await getTranslations("admin.schoolLearner");
  const tc = await getTranslations("common");

  // The layout gates the console by role; an absent session here means the
  // cookie expired between the layout and this read.
  if (!session) redirect("/signin");

  const read = await getSchoolLearner(session, schoolId, learnerId, session.role ?? "school_admin");

  if (read.status === "notFound") notFound();

  if (read.status === "failed") {
    // permission_limited from the read means the caller lost LearnerRead
    // mid-session; everything else is an outage the operator can report.
    const isPermission = read.state === "permission_limited";
    const failedStateId: import("@aivo/state-contract").AdminStateId = isPermission ? "perm.narrowed" : "data.unavailable";
    return (
      <div data-state-id={failedStateId} className="mx-auto max-w-lg py-10 text-center">
        {returnHref ? (
          <Link href={returnHref} className="mb-4 inline-block text-sm font-bold text-primary hover:underline">
            {tc("actions.backToDashboard")}
          </Link>
        ) : null}
        <p className="text-base font-extrabold text-ink">
          {isPermission ? t("permissionTitle") : t("unavailableTitle")}
        </p>
        <p className="mt-2 text-sm text-muted">
          {isPermission ? t("permissionBody") : t("unavailableBody")}
        </p>
        <p className="mt-2 font-mono text-xs text-muted">{read.reasonCode}</p>
        {read.supportReference ? (
          <p data-support-reference={read.supportReference} className="mt-1 text-xs font-bold text-muted">
            {t("supportReference", { reference: read.supportReference })}
          </p>
        ) : null}
        {read.retryable ? <SectionRetry className="mt-4" /> : null}
      </div>
    );
  }

  const learner = read.data;
  // Campus-aware back link: the selected campus survives the round trip.
  const backHref = schoolId
    ? `/admin/school/learners?school=${encodeURIComponent(schoolId)}`
    : "/admin/school/learners";
  const currentLearnerHref = schoolId
    ? `/admin/school/learners/${encodeURIComponent(learner.id)}?school=${encodeURIComponent(schoolId)}`
    : `/admin/school/learners/${encodeURIComponent(learner.id)}`;

  return (
    <>
      <AdminPageHeader
        crumbs={[
          ...(returnHref ? [{ label: tc("actions.backToDashboard"), href: returnHref }] : []),
          { label: t("backToDirectory"), href: backHref },
          { label: learner.name },
        ]}
        crumbsLabel={t("breadcrumb")}
        title={learner.name}
        lede={
          <span className="font-mono text-sm">
            {learner.id}
            {learner.gradeLevel ? ` · ${learner.gradeLevel}` : ""}
          </span>
        }
      />

      <div className="mb-4 space-y-3">
        <StaffDiscoveryEntryCard
          learnerId={learner.id}
          learnerName={learner.name}
          returnTo={currentLearnerHref}
        />
        <DistrictSchoolProctoringCard
          learnerId={learner.id}
          learnerName={learner.name}
          mode="readonly"
        />
        <DistrictBrainReview key={learner.id} learnerId={learner.id} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {learner.sections.map((section) => (
          <LearnerSection key={section.key} section={section} title={t(`sections.${section.key}`)} />
        ))}
      </div>
    </>
  );
}

async function LearnerSection({ section, title }: { section: SchoolLearnerSection; title: string }) {
  const t = await getTranslations("admin.schoolLearner");
  const { availability } = section;

  // Registered state ids only (@aivo/state-contract): a role-gated section
  // is narrowed permission; an unserved one is unavailable data.
  const stateId: import("@aivo/state-contract").AdminStateId | undefined =
    availability.kind === "restricted"
      ? "perm.narrowed"
      : availability.kind === "unavailable" || availability.kind === "notContracted"
        ? "data.unavailable"
        : undefined;

  return (
    <section
      aria-labelledby={`section-${section.key}`}
      data-state-id={stateId}
      className="overflow-hidden rounded-card border border-default bg-card"
    >
      <header className="flex items-center justify-between gap-2 border-b border-subtle bg-surface px-4 py-2.5">
        <h2 id={`section-${section.key}`} className="text-sm font-extrabold text-ink">{title}</h2>
        {availability.kind === "restricted" ? (
          <span className="rounded-pill bg-primary/10 px-2 py-0.5 text-xs font-extrabold uppercase tracking-[0.06em] text-primary">
            {t("roleNeeded")}
          </span>
        ) : availability.kind === "unavailable" || availability.kind === "notContracted" ? (
          <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-xs font-extrabold uppercase tracking-[0.06em] text-amber-800">
            {t("noData")}
          </span>
        ) : null}
      </header>

      {availability.kind === "ready" ? (
        <dl className="px-4 py-3">
          {section.rows.map((row) => (
            <div key={row.key} className="flex gap-3 border-b border-subtle py-2 last:border-b-0">
              <dt className="w-28 shrink-0 text-xs font-extrabold uppercase tracking-[0.07em] leading-[1.5] text-muted">
                {t(`fields.${row.key}`)}
              </dt>
              <dd className="min-w-0 flex-1 text-sm font-bold text-ink-2">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : availability.kind === "restricted" ? (
        <div className="px-4 py-4">
          <p className="text-xs font-bold leading-relaxed text-ink-2">
            {t("restrictedBody", { role: t(`roles.${availability.requiredRole}`) })}
          </p>
        </div>
      ) : availability.kind === "notContracted" ? (
        <div className="px-4 py-4">
          {/* A contract gap, not an incident: retry would be theatre. */}
          <p className="text-xs font-bold leading-relaxed text-ink-2">{t("notContractedBody")}</p>
          <p className="mt-2 font-mono text-xs leading-relaxed text-muted">
            {availability.contractId} · {availability.endpoint}
          </p>
        </div>
      ) : (
        <div className="px-4 py-4">
          <p className="text-xs font-bold leading-relaxed text-ink-2">{t("unavailableSection")}</p>
          <p className="mt-2 font-mono text-xs leading-relaxed text-muted">{availability.reasonCode}</p>
          {availability.supportReference ? (
            <p className="mt-1 text-xs font-bold text-muted">
              {t("supportReference", { reference: availability.supportReference })}
            </p>
          ) : null}
          {availability.retryable ? <SectionRetry className="mt-3" /> : null}
        </div>
      )}
    </section>
  );
}
