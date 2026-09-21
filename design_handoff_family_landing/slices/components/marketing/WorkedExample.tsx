"use client";
import { useTranslations } from "next-intl";
import { Eyebrow, SyntheticBadge, ProfileMark, Button } from "../_primitives";

export function WorkedExample({ onWalkthrough }: { onWalkthrough: () => void }) {
  const t = useTranslations("home");
  const c = useTranslations("common");
  return (
    <section className="border-t border-slate-200/70 bg-slate-50 px-6 py-14 sm:px-10">
      <div className="mb-2 flex items-center gap-2.5"><Eyebrow>{t("exEyebrow")}</Eyebrow><SyntheticBadge label={c("syntheticData")} /></div>
      <h2 className="mb-1.5 font-heading text-[clamp(1.5rem,3vw,2rem)] font-bold tracking-tight text-ink">{t("exTitle")}</h2>
      <p className="mb-7 max-w-[60ch] text-[15px] leading-relaxed text-muted">{t("exBody")}</p>
      <div className="grid items-stretch gap-4 sm:grid-cols-3">
        <article className="relative rounded-card border border-slate-200/70 bg-white p-5.5 shadow-card">
          <span className="absolute right-3.5 top-3.5 rounded-pill bg-slate-100 px-1.5 py-[3px] text-[9.5px] font-extrabold text-muted">{c("syntheticData")}</span>
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-muted">{t("exResultStep")}</p>
          <h3 className="mb-3 font-heading text-lg font-semibold text-ink">{t("exResultTitle")}</h3>
          <ul className="flex flex-col gap-2.5 text-[13.5px] leading-snug text-ink-2">
            <li className="flex gap-2.5"><ProfileMark kind="ok" /><span>{t("exDemonstrated")}</span></li>
            <li className="flex gap-2.5"><ProfileMark kind="info" /><span>{t("exReported")}</span></li>
            <li className="flex gap-2.5"><ProfileMark kind="muted" /><span>{t("exNotAssessed")}</span></li>
          </ul>
        </article>
        <article className="rounded-card border border-violet-100 bg-violet-50 p-5.5">
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-primary-dark">{t("exReasonStep")}</p>
          <h3 className="mb-3 font-heading text-lg font-semibold text-ink">{t("exReasonTitle")}</h3>
          <p className="mb-3 text-sm leading-relaxed text-ink-2">{t("exReasonBody")}</p>
          <p className="text-xs font-bold text-muted">{t("exReasonNote")}</p>
        </article>
        <article className="relative rounded-card border border-slate-200/70 bg-white p-5.5 shadow-card">
          <span className="absolute right-3.5 top-3.5 rounded-pill bg-slate-100 px-1.5 py-[3px] text-[9.5px] font-extrabold text-muted">{c("syntheticData")}</span>
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-muted">{t("exLessonStep")}</p>
          <div className="mb-3.5 flex items-center gap-3 rounded-input border border-violet-100 bg-violet-50 p-3">
            <div className="flex h-10.5 w-10.5 items-center justify-center rounded-input bg-tutor-nova text-xl text-white">🔢</div>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-extrabold text-ink">{t("exLessonTitle")}</div>
              <div className="text-xs font-bold text-muted">{t("exLessonMeta")}</div>
            </div>
          </div>
          <p className="text-[13px] leading-snug text-muted">{t("exSupportsTitle")}</p>
        </article>
      </div>
      <div className="mt-5"><Button variant="outline" onClick={onWalkthrough} className="px-5 py-2.5 text-sm">{t("exWalk")} →</Button></div>
    </section>
  );
}
