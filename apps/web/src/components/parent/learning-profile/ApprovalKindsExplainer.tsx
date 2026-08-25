"use client";

/**
 * ApprovalKindsExplainer — the three-concept governance model of the
 * canonical learning profile, kept visibly SEPARATE (WS5 product rule):
 *
 *   1. Measured placement — produced only by the learner's own scored
 *      responses; immutable here (no guardian edit exists anywhere on this
 *      surface, by construction).
 *   2. Guardian acknowledgement — pinned to THIS exact revision; a receipt,
 *      never an override of the measurement.
 *   3. Professional review — a separate, independent status with its own
 *      reviewers; neither implies the other.
 */
import { useTranslations } from "next-intl";
import { Lock, ShieldCheck, Stethoscope } from "lucide-react";

export function ApprovalKindsExplainer({ profileVersion }: { profileVersion: number }) {
  const t = useTranslations("parent.learningProfile.approvalKinds");
  const rows = [
    { icon: Lock, title: t("measuredTitle"), body: t("measuredBody") },
    {
      icon: ShieldCheck,
      title: t("guardianTitle"),
      body: t("guardianBody", { version: profileVersion }),
    },
    { icon: Stethoscope, title: t("professionalTitle"), body: t("professionalBody") },
  ];
  return (
    <section
      aria-label={t("title")}
      className="rounded-[18px] border border-default bg-card p-5 shadow-card"
    >
      <h2 className="font-heading text-[15px] font-bold text-ink">{t("title")}</h2>
      <ol className="mt-3 flex flex-col gap-3">
        {rows.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary">
              <Icon className="size-[16px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-ink">{title}</div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
