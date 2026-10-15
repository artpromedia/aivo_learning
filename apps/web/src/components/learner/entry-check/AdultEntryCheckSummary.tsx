"use client";
/**
 * D01 — AdultEntryCheckSummary: the adult (parent/teacher) read of a
 * completed or in-progress entry check. Renders ONLY server facts: session
 * status, position/bound, per-construct evidence class. never a score,
 * never a level — provisional evidence is labelled provisional.
 */
import { useTranslations } from "next-intl";
import type { EntryCheckEvidenceRow, EntryCheckSession } from "@/lib/api/entry-check";

export function AdultEntryCheckSummary({
  session,
  evidence,
}: {
  session: EntryCheckSession;
  evidence: EntryCheckEvidenceRow[];
}) {
  const t = useTranslations("entryCheck.adult");
  return (
    <section data-testid="adult-entry-check" aria-label={t("title", { domain: session.domain })}>
      <h3>{t("title", { domain: session.domain })}</h3>
      <p>{t(`status.${session.status}`)} · {t("progress", { n: session.position, bound: session.bound })}</p>
      <p className="text-xs opacity-70">{t("policy", { version: session.policyVersion })}</p>
      <ul>
        {evidence.map((e) => (
          <li key={e.id}>
            {t(`construct.${e.constructId}`)}: {t(`class.${e.evidenceClass}`)}
            {e.evidenceClass === "provisional" ? ` · ${t("validCount", { n: e.validCount })}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
