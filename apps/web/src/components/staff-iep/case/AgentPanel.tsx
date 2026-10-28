"use client";

/**
 * W4 §5.10 agent panel — the honest composition decision, recorded:
 * `AgentWorkspace` is a full three-column screen (mode rail / response /
 * evidence drawer, `lg:grid-cols-[252px_1fr_312px]`) and cannot compress
 * into a ~320px side panel without rewriting it, which this workstream must
 * not do. The panel is therefore a LABELED ENTRY into that existing route,
 * grounded in a real read: it lists the learner's actual agent sessions
 * (`listAgentSessions`) so the panel shows real workspace state, never a
 * mocked transcript. Drafts/tasks/recommendations only — the boundary line
 * ("drafts and suggests; never signs, consents, or activates") is the
 * governed contract's own rule, restated, not decoration.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { listAgentSessions, type AgentSessionWire } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { AGENT_MODE_LABELS } from "@/components/iep-canonical/tokens";
import { fmtDateTime } from "./fmt";

export function AgentPanel({ learnerId, onClose }: { learnerId: string; onClose: () => void }) {
  const t = useTranslations("staffIep.case.agent");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const r = useResult(() => listAgentSessions(learnerId), [learnerId]);

  const sessions: AgentSessionWire[] = r.status === "success" ? (r.data ?? []).slice(0, 6) : [];

  return (
    <aside
      aria-label={t("title")}
      className="flex flex-col gap-3 rounded-card border border-default bg-card p-3.5 lg:w-[320px] lg:shrink-0"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-[30px] place-items-center rounded-input text-white"
            style={{ background: "linear-gradient(135deg,#7C3AED,#0891B2)" }}
          >
            ✦
          </span>
          <div>
            <h2 className="text-[13px] font-extrabold text-ink">{t("title")}</h2>
            <p className="text-[10.5px] font-semibold text-muted">{t("subtitle")}</p>
          </div>
        </div>
        <button
          type="button"
          aria-label={t("close")}
          className="grid size-9 place-items-center rounded-full border border-default text-[13px] font-bold text-ink-2 hover:bg-surface"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <div className="rounded-input border border-default bg-surface px-3 py-2.5">
        <h3 className="text-[10.5px] font-extrabold uppercase tracking-wide text-muted">{t("recentSessions")}</h3>
        {r.status === "loading" && <p className="mt-1 text-[12px] font-semibold text-muted">{t("sessionsLoading")}</p>}
        {r.status === "error" && (
          <p className="mt-1 text-[12px] font-semibold text-muted" role="status">
            {t("sessionsUnavailable", { reason: errorText(r.error, tCommon("states.errorBody")) ?? "" })}
          </p>
        )}
        {r.status === "success" &&
          (sessions.length === 0 ? (
            <p className="mt-1 text-[12px] font-semibold text-muted">{t("noSessions")}</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {sessions.map((s) => (
                <li key={s.id} className="text-[12px] font-semibold text-ink-2">
                  <span className="font-bold text-ink">{AGENT_MODE_LABELS[s.mode] ?? s.mode}</span>
                  <span className="ml-1 text-[11px] text-muted">{fmtDateTime(s.createdAt, locale)}</span>
                </li>
              ))}
            </ul>
          ))}
      </div>

      <Link
        href={`/learners/${encodeURIComponent(learnerId)}/iep/agent`}
        className="rounded-input px-3.5 py-2.5 text-center text-[12.5px] font-extrabold text-white"
        style={{ backgroundColor: "var(--brand-600)" }}
      >
        {t("openWorkspace")}
      </Link>
      <p className="text-[11px] font-semibold leading-relaxed text-muted">{t("boundaryNote")}</p>
    </aside>
  );
}
