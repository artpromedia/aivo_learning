/**
 * Content certification (design "District" lens) — READ ONLY.
 *
 * States what is serving lessons and under which sealed scorecard, using the
 * real serve-mode / certification configuration (AIVO_LESSON_SCRIPT_MODE and
 * the mounted LESSON_SCORECARD_PATH document). Identifiers render only when
 * the scorecard's own seal verifies; anything absent is labeled "not yet
 * certified" rather than filled in. The auto-rollback rule is always stated:
 * a safety/correctness SLO breach drops serving back to authored-only.
 *
 * There is no control on this card — certification is changed by re-running
 * the eval and mounting a new sealed scorecard, never by a console toggle.
 */
import { getTranslations, getFormatter } from "next-intl/server";
import { buildContentCertificationCard } from "@/lib/admin-dashboard/district-builders";
import { readLessonCertification } from "@/lib/admin-dashboard/sources/lesson-certification";
import { AdminProvenance } from "@/components/admin/dashboard/AdminProvenance";
import { ft } from "@/components/admin/dashboard/intl";

const STATUS_PILL: Record<"certified" | "not_certified" | "not_required", string> = {
  certified: "border-emerald-200 bg-emerald-50 text-emerald-700",
  not_certified: "border-amber-200 bg-amber-50 text-amber-700",
  not_required: "border-default bg-surface text-muted-strong",
};

export async function ContentCertificationCard() {
  const result = await readLessonCertification();
  const card = buildContentCertificationCard(result);
  if (!card) return null;
  const t = await getTranslations();
  const format = await getFormatter();

  return (
    <section
      aria-label={ft(t, card.title)}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-base font-bold text-ink">{ft(t, card.title)}</h2>
        <span
          className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${STATUS_PILL[card.certification]}`}
        >
          {ft(t, card.statusLabel)}
        </span>
      </div>

      <p className="text-[13px] font-bold text-muted-strong">
        {ft(t, card.serveModeLabel)}
        {card.serveModeRaw ? (
          <span className="ml-1 font-mono text-[12px] text-amber-700">{card.serveModeRaw}</span>
        ) : null}
      </p>

      <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {card.fields.map((field) => (
          <div key={field.id} className="rounded-[14px] border border-subtle px-3 py-2">
            <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              {ft(t, field.label)}
            </dt>
            <dd
              className={`truncate text-[13px] font-extrabold ${field.value === null ? "text-muted-faint" : "text-ink"}`}
              title={field.value ?? undefined}
            >
              {field.value ?? t("admin.district.certification.field.absent")}
            </dd>
          </div>
        ))}
      </dl>

      {card.sealedAt ? (
        <p className="mt-2 text-[11.5px] text-muted-faint">
          {t("admin.district.certification.sealedAt", {
            time: format.dateTime(new Date(card.sealedAt), {
              year: "numeric",
              month: "short",
              day: "numeric",
            }),
          })}
        </p>
      ) : null}
      {card.reasonLabel ? (
        <p className="mt-1 text-[11.5px] font-bold text-muted-strong">{ft(t, card.reasonLabel)}</p>
      ) : null}

      <p className="mt-3 text-[12.5px] font-bold text-ink">{ft(t, card.rollbackNote)}</p>

      <AdminProvenance
        className="mt-2"
        state={card.state}
        sourceCategory={card.sourceCategory}
        readAt={card.readAt}
        sourceAsOf={card.sourceAsOf}
      />
    </section>
  );
}
