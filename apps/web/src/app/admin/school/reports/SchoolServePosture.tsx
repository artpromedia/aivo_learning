/**
 * School serve posture (design "School admin" lens): the per-tutor readiness
 * grid and the personalization-consent roll-up.
 *
 * Server component. Both cards render a PURE view model built from real
 * school-scoped reads (lib/admin-dashboard/sources/school-serve): the
 * honest-serve provenance stamped on lesson sessions, and the brain-state
 * approval gate. Nothing here derives a number of its own; a tutor without
 * recent sessions renders the "no recent sessions" state and a small
 * population suppresses its consent subgroups.
 */
import { getTranslations, getFormatter } from "next-intl/server";
import { isReadable } from "@aivo/admin-contracts";
import { listTutorShells } from "@aivo/lesson-shell";
import { buildConsentRollup, buildTutorReadinessGrid } from "@/lib/admin-dashboard/school-builders";
import { readSchoolServeSources } from "@/lib/admin-dashboard/sources/school-serve";
import { smallCellThreshold } from "@/lib/admin-dashboard/sources/serve-provenance";
import type {
  ConsentRollupView,
  PanelTone,
  TutorReadinessGridView,
  TutorReadinessRowView,
} from "@/lib/admin-dashboard/types";
import { AdminProvenance } from "@/components/admin/dashboard/AdminProvenance";
import { ft } from "@/components/admin/dashboard/intl";

const TONE_PILL: Record<PanelTone, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
  warn: "border-amber-200 bg-amber-50 text-amber-700",
  danger: "border-red-200 bg-red-50 text-red-700",
  neutral: "border-default bg-surface text-muted-strong",
};

const TONE_VALUE: Record<PanelTone, string> = {
  ok: "text-emerald-700",
  warn: "text-amber-700",
  danger: "text-red-700",
  neutral: "text-ink",
};

export async function SchoolServePosture({
  tenantId,
  schoolId,
}: {
  /** The verified ORGANIZATION (session tenant) — keys the serve reads. */
  tenantId: string | null;
  /** The resolved campus — envelope attribution only. */
  schoolId: string | null;
}) {
  if (!tenantId) return null;
  const bag = await readSchoolServeSources({ tenantId, schoolId });
  const tutors = listTutorShells().map((shell) => ({
    slug: shell.slug,
    name: shell.name,
    emoji: shell.emoji,
    subject: shell.subject,
  }));
  const grid = buildTutorReadinessGrid(bag.tutorReadiness, tutors);
  const consent = buildConsentRollup(bag.personalizationConsent, smallCellThreshold());
  if (!grid && !consent) return null;

  return (
    <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[1.7fr_1fr]">
      {grid ? <TutorReadinessCard grid={grid} /> : null}
      {consent ? <ConsentRollupCard rollup={consent} /> : null}
    </div>
  );
}

async function TutorReadinessCard({ grid }: { grid: TutorReadinessGridView }) {
  const t = await getTranslations();
  const readable = isReadable(grid.state);
  return (
    <section
      aria-label={ft(t, grid.title)}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-base font-bold text-ink">{ft(t, grid.title)}</h2>
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          {ft(t, grid.scope)} · {ft(t, grid.period)}
        </span>
      </div>
      {readable ? (
        <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          {grid.rows.map((row) => (
            <TutorReadinessRow key={row.tutorSlug} row={row} />
          ))}
        </ul>
      ) : (
        <div className="mt-3 rounded-input border border-dashed border-default bg-surface px-4 py-8 text-center text-sm text-muted">
          {grid.state === "permission_limited"
            ? t("admin.dashboard.panelState.permissionLimited")
            : grid.state === "not_configured"
              ? t("admin.dashboard.panelState.notConfigured")
              : t("admin.dashboard.panelState.unavailable")}
        </div>
      )}
      <p className="mt-3 text-[11.5px] text-muted-faint">{ft(t, grid.footnote)}</p>
      <AdminProvenance
        className="mt-2"
        state={grid.state}
        sourceCategory={grid.sourceCategory}
        readAt={grid.readAt}
        sourceAsOf={grid.sourceAsOf}
      />
    </section>
  );
}

async function TutorReadinessRow({ row }: { row: TutorReadinessRowView }) {
  const t = await getTranslations();
  const format = await getFormatter();
  return (
    <li className="flex items-center gap-2.5 rounded-[14px] border border-subtle px-3 py-2.5">
      <span className="shrink-0 text-[17px]" aria-hidden="true">
        {row.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-extrabold text-ink">
          {row.name} <span className="font-bold text-muted-faint">· {row.subject}</span>
        </div>
        <div className="truncate text-[11px] font-bold text-muted-strong" title={ft(t, row.detail)}>
          {ft(t, row.detail)}
        </div>
        {row.fallbackReason ? (
          <div className="truncate text-[11px] font-bold text-amber-700">
            {t("admin.school.serve.fallbackReason", { reason: row.fallbackReason })}
          </div>
        ) : null}
        {row.lastServedAt ? (
          <div className="text-[11px] text-muted-faint">
            {t("admin.school.serve.lastServed", {
              time: format.dateTime(new Date(row.lastServedAt), {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
          </div>
        ) : null}
      </div>
      <span
        className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${TONE_PILL[row.tone]}`}
      >
        {ft(t, row.statusLabel)}
      </span>
    </li>
  );
}

async function ConsentRollupCard({ rollup }: { rollup: ConsentRollupView }) {
  const t = await getTranslations();
  const readable = isReadable(rollup.state);
  const suppressed = rollup.suppressedCells.length > 0;
  return (
    <section
      aria-label={ft(t, rollup.title)}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
    >
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-base font-bold text-ink">{ft(t, rollup.title)}</h2>
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
          {ft(t, rollup.scope)} · {ft(t, rollup.period)}
        </span>
      </div>
      {readable ? (
        <>
          <dl className="mt-3 space-y-2.5">
            {rollup.rows.map((row) => (
              <div key={row.id} className="flex items-baseline justify-between gap-3">
                <dt className="text-[13px] font-bold text-muted-strong">{ft(t, row.label)}</dt>
                <dd
                  className={`text-[15px] font-extrabold tabular-nums ${row.value === null ? "text-muted-faint" : TONE_VALUE[row.tone]}`}
                >
                  {row.value === null
                    ? row.suppressed
                      ? t("admin.school.consent.withheld")
                      : t("admin.dashboard.state.unavailable")
                    : row.value}
                </dd>
              </div>
            ))}
          </dl>
          {rollup.learnersTotal !== null ? (
            <p className="mt-3 text-[11.5px] text-muted-faint">
              {t("admin.school.consent.population", { count: rollup.learnersTotal })}
            </p>
          ) : null}
          {rollup.unclassified !== null && rollup.unclassified > 0 ? (
            <p className="mt-1 text-[11.5px] text-muted-faint">
              {t("admin.school.consent.unclassified", { count: rollup.unclassified })}
            </p>
          ) : null}
          {suppressed ? (
            <p className="mt-1 text-[11.5px] font-bold text-muted-strong">
              {t("admin.school.consent.suppressionNote", { threshold: rollup.smallCellThreshold })}
            </p>
          ) : null}
        </>
      ) : (
        <div className="mt-3 rounded-input border border-dashed border-default bg-surface px-4 py-8 text-center text-sm text-muted">
          {rollup.state === "permission_limited"
            ? t("admin.dashboard.panelState.permissionLimited")
            : rollup.state === "not_configured"
              ? t("admin.dashboard.panelState.notConfigured")
              : t("admin.dashboard.panelState.unavailable")}
        </div>
      )}
      <p className="mt-3 text-[11.5px] text-muted-faint">{ft(t, rollup.note)}</p>
      <AdminProvenance
        className="mt-2"
        state={rollup.state}
        sourceCategory={rollup.sourceCategory}
        readAt={rollup.readAt}
        sourceAsOf={rollup.sourceAsOf}
      />
    </section>
  );
}
