"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  declineCrossDomain,
  getCrossDomain,
  withdrawCrossDomainDecline,
  type CrossDomainView,
} from "@/lib/api/learning-experience/cross-domain";

/**
 * Adult view and controls for cross-domain learning support (learning-svc
 * cross-domain-controls/v1): whether this learner's other-subject evidence
 * may shape their lessons right now and why, the decisions on file (kept as
 * history), and the declines an adult can make — everything, one support or
 * one reviewed bridge. Plain wording; no source answers, no diagnosis.
 */
export function CrossDomainControlsPanel({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.crossDomain");
  const [view, setView] = React.useState<CrossDomainView | null>(null);
  const [state, setState] = React.useState<"loading" | "ready" | "unavailable">("loading");
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const r = await getCrossDomain(learnerId);
    if (r.status === "success" && r.data) {
      setView(r.data);
      setState("ready");
    } else setState("unavailable");
  }, [learnerId]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<{ status: string }>) => {
    setBusy(true);
    const r = await fn();
    setNotice(r.status === "success" ? t("saved") : t("failed"));
    await load();
    setBusy(false);
  };

  if (state === "loading") return null;
  if (state === "unavailable" || !view) return <p className="text-sm text-muted" data-testid="cross-domain-unavailable">{t("unavailable")}</p>;

  const active = view.controls.filter((c) => !c.revokedAt);
  const declinedSupports = new Set(active.filter((c) => c.scope === "support").map((c) => c.target));
  const declinedRelations = new Set(active.filter((c) => c.scope === "relation").map((c) => c.target));
  const allOff = active.some((c) => c.scope === "all");
  const label = (c: CrossDomainView["controls"][number]) =>
    c.scope === "all"
      ? t("allScope")
      : c.scope === "support"
        ? t("declineSupport", { support: t.has(`supports.${c.target}`) ? t(`supports.${c.target}`) : String(c.target) })
        : (view.offerable.relations.find((r) => r.id === c.target)?.title ?? String(c.target));
  const btn = "min-h-11 rounded-lg border border-subtle bg-white px-3 text-sm font-bold text-ink disabled:opacity-60";

  return (
    <section className="space-y-3 rounded-card border border-subtle bg-card p-5" data-testid="cross-domain-panel" aria-labelledby="cross-domain-title">
      <h2 id="cross-domain-title" className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <p className="text-sm text-muted">{t("intro")}</p>
      <p className="font-semibold text-ink" data-testid="cross-domain-state">
        {view.permitted ? t("stateOn", { learner: learnerName }) : t("stateOff", { learner: learnerName })} — {t(`reasons.${view.reason}`)}
      </p>

      <div className="flex flex-wrap gap-2">
        {!allOff && (
          <button type="button" className={btn} disabled={busy} onClick={() => void act(() => declineCrossDomain(learnerId, { scope: "all" }))}>
            {t("turnOff")}
          </button>
        )}
        {view.offerable.presentationSupports
          .filter((s) => !declinedSupports.has(s))
          .map((s) => (
            <button key={s} type="button" className={btn} disabled={busy} onClick={() => void act(() => declineCrossDomain(learnerId, { scope: "support", target: s }))}>
              {t("declineSupport", { support: t.has(`supports.${s}`) ? t(`supports.${s}`) : s })}
            </button>
          ))}
        {view.offerable.relations
          .filter((r) => !declinedRelations.has(r.id))
          .map((r) => (
            <button key={r.id} type="button" className={btn} disabled={busy} onClick={() => void act(() => declineCrossDomain(learnerId, { scope: "relation", target: r.id }))}>
              {t("declineBridge")}: {r.title ?? r.id}
            </button>
          ))}
      </div>

      <h3 className="font-heading text-base font-bold text-ink">{t("decisions")}</h3>
      {view.controls.length === 0 ? (
        <p className="text-sm text-muted">{t("none")}</p>
      ) : (
        <ul className="space-y-2" data-testid="cross-domain-decisions">
          {view.controls.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle px-3 py-2">
              <span className={c.revokedAt ? "text-muted line-through" : "text-ink"}>
                {label(c)} · {t("decidedBy", { who: c.decidedBy })}
              </span>
              {!c.revokedAt && (
                <button type="button" className={btn} disabled={busy} onClick={() => void act(() => withdrawCrossDomainDecline(learnerId, c.id))}>
                  {t("withdraw")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p aria-live="polite" className="text-sm text-muted">{notice}</p>
    </section>
  );
}
