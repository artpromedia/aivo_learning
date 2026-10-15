"use client";
/**
 * D01 — AdultEntryCheckSummary: the adult (parent/teacher) read of an entry
 * check's durable evidence (brief P2b). Renders ONLY server facts: what the
 * check was, what was measured (provisional, per construct, validCount,
 * date, short evidence id), what was not assessed and why, and what changes
 * next. Fetches the session itself given the sessionId on the domain read.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getEntryCheck, type EntryCheckEvidenceRow, type EntryCheckSession } from "@/lib/api/entry-check";

export function AdultEntryCheckSummary({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("entryCheck.adult");
  const [data, setData] = useState<{ session: EntryCheckSession; evidence: EntryCheckEvidenceRow[] } | null>(null);
  useEffect(() => {
    let live = true;
    void getEntryCheck(learnerId, sessionId).then((r) => {
      if (live && r.status === "success" && r.data) setData({ session: r.data.session, evidence: r.data.evidence });
    });
    return () => { live = false; };
  }, [learnerId, sessionId]);
  if (!data) return null;
  const { session, evidence } = data;
  return (
    <section data-testid="adult-entry-check" aria-label={t("title", { domain: session.domain })} className="rounded-card border p-4" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)" }}>
      <h3 className="font-heading text-base font-semibold">{t("title", { domain: session.domain })}</h3>
      <p className="mt-1 text-sm">{t("what", { version: session.policyVersion })}</p>
      <p className="text-xs" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
        {t(`status.${session.status}`)} · {t("progress", { n: session.position, bound: session.bound })}
      </p>
      {evidence.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {evidence.map((e) => (
            <li key={e.id} className="flex items-baseline gap-2 text-sm">
              <span className="font-semibold">{t(`construct.${e.constructId}`)}</span>
              <span>{t(`class.${e.evidenceClass}`)}</span>
              {e.evidenceClass === "provisional" ? <span className="text-xs opacity-70">{t("validCount", { n: e.validCount })} · {e.id.slice(0, 8)}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {evidence.some((e) => e.evidenceClass === "not_assessed") ? (
        <p className="mt-2 text-xs" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>{t("notAssessedWhy")}</p>
      ) : null}
      <p className="mt-2 text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>{t("whatChanged")}</p>
    </section>
  );
}
