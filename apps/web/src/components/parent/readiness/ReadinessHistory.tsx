"use client";

/**
 * Requirement & evidence history (board 1d): the persisted readiness-snapshot
 * timeline — when each gate decision/recompute happened, whether the baseline
 * could start/finalize at that moment, and the humanized blocker codes.
 * Snapshots are immutable server records; nothing here is derived locally.
 */
import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { CheckCircle2, CircleSlash, History } from "lucide-react";
import * as api from "@/lib/api";
import type { BaselineReadinessSnapshot } from "@/lib/api";
import { blockerKeyFor } from "@/lib/readiness/model";
import { Loading } from "@/components/states/Loading";
import { cn } from "@/lib/cn";

export function ReadinessHistory({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.readiness.history");
  const tb = useTranslations("parent.readiness.blockers");
  const tc = useTranslations("common");
  const format = useFormatter();
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<
    { kind: "idle" } | { kind: "loading" } | { kind: "error" } | { kind: "ready"; snapshots: BaselineReadinessSnapshot[] }
  >({ kind: "idle" });

  const load = React.useCallback(async () => {
    setState({ kind: "loading" });
    const res = await api.getBaselineReadinessHistory(learnerId);
    if (res.status === "success" && res.data) {
      setState({ kind: "ready", snapshots: res.data.snapshots });
    } else {
      setState({ kind: "error" });
    }
  }, [learnerId]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && state.kind === "idle") void load();
  };

  return (
    <section className="mt-8" aria-label={t("title")}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-[12px] border border-default bg-card px-4 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <History className="size-4" aria-hidden />
        {open ? t("hide") : t("show")}
      </button>

      {open && (
        <div className="mt-3.5">
          <h2 className="font-heading text-[17px] font-bold text-ink">{t("title")}</h2>
          {state.kind === "loading" && <Loading label={tc("states.loading")} />}
          {state.kind === "error" && (
            <div className="mt-2 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3">
              <p className="text-[13px] font-bold text-red-700">{t("error")}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-1.5 text-[12.5px] font-extrabold text-red-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tc("actions.tryAgain")}
              </button>
            </div>
          )}
          {state.kind === "ready" && state.snapshots.length === 0 && (
            <p className="mt-2 text-[13.5px] text-muted">{t("empty")}</p>
          )}
          {state.kind === "ready" && state.snapshots.length > 0 && (
            <ol className="mt-3 space-y-2.5">
              {state.snapshots.map((s) => (
                <li key={s.id} className="rounded-[14px] border border-default bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[12.5px] font-extrabold text-ink">
                      {format.dateTime(new Date(s.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                    <span className="rounded-pill bg-surface px-2 py-0.5 text-[11px] font-bold text-muted">
                      {t("policyVersion", { version: s.requirementSetVersion })}
                    </span>
                    <Verdict ok={s.canStart} yes={t("canStartYes")} no={t("canStartNo")} />
                    <Verdict ok={s.canFinalize} yes={t("canFinalizeYes")} no={t("canFinalizeNo")} />
                  </div>
                  {Array.isArray(s.blockers) && s.blockers.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {s.blockers.map((b, i) => (
                        <li key={`${b.code}-${i}`} className="text-[12.5px] font-semibold text-muted-strong">
                          · {tb(blockerKeyFor(b.code))}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}

function Verdict({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-extrabold",
        ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700",
      )}
    >
      {ok ? <CheckCircle2 className="size-3" aria-hidden /> : <CircleSlash className="size-3" aria-hidden />}
      {ok ? yes : no}
    </span>
  );
}
