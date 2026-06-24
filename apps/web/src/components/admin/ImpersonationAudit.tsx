"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const shortId = (id: string) => (id.length > 10 ? `${id.slice(0, 8)}…` : id);

function fmtDateTime(s: string): string {
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function duration(startedAt: string, endedAt: string | null): string {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : Date.now();
  if (isNaN(start) || isNaN(end) || end < start) return "—";
  const mins = Math.round((end - start) / 60000);
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

/**
 * Impersonation audit — read-only view of the real impersonation history
 * (GET /api/impersonation/history). A platform admin sees every session; the
 * backend scopes other roles to their own. IDs are shown verbatim (full value
 * on hover) — this is the compliance record of who acted as whom, why, with
 * what access (read-only vs read-write), and for how long.
 */
export function ImpersonationAudit() {
  const t = useTranslations("admin.impersonation");
  const tc = useTranslations("common");
  const res = useResult(() => api.getImpersonationHistory(), []);
  const sessions = res.status === "success" ? res.data?.sessions ?? [] : [];

  const COLS = "grid min-w-[920px] grid-cols-[1fr_1fr_1.6fr_0.8fr_1.1fr_0.8fr_0.8fr] gap-2.5";

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("sub")}</p>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" &&
          (sessions.length === 0 ? (
            <EmptyState title={t("title")} body={t("none")} />
          ) : (
            <div className="overflow-x-auto">
              <div
                className={cn(
                  COLS,
                  "border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint",
                )}
              >
                <span>{t("actor")}</span>
                <span>{t("subject")}</span>
                <span>{t("reason")}</span>
                <span>{t("access")}</span>
                <span>{t("startedCol")}</span>
                <span>{t("duration")}</span>
                <span>{t("statusCol")}</span>
              </div>
              {sessions.map((s) => {
                const active = s.endedAt === null;
                return (
                  <div key={s.id} className={cn(COLS, "items-center border-b border-subtle py-3 last:border-0")}>
                    <span className="truncate font-mono text-[12px] text-muted-strong" title={s.actorId}>
                      {shortId(s.actorId)}
                    </span>
                    <span className="truncate font-mono text-[12px] text-muted-strong" title={s.subjectId}>
                      {shortId(s.subjectId)}
                    </span>
                    <span className="truncate text-[13px] text-ink" title={s.reason}>
                      {s.reason || "—"}
                      {s.justificationTicketId && (
                        <span className="ml-1.5 text-[11px] text-muted-faint">({s.justificationTicketId})</span>
                      )}
                    </span>
                    <span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-extrabold",
                          s.allowWrites ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700",
                        )}
                      >
                        {s.allowWrites ? t("readWrite") : t("readOnly")}
                      </span>
                    </span>
                    <span className="text-[12.5px] text-muted-strong">{fmtDateTime(s.startedAt)}</span>
                    <span className="text-[12.5px] text-muted-strong">{duration(s.startedAt, s.endedAt)}</span>
                    <span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-extrabold",
                          active ? "bg-sky-50 text-sky-700" : "bg-[#F1ECE2] text-muted-strong",
                        )}
                      >
                        {active ? t("activeBadge") : t("endedBadge")}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
}
