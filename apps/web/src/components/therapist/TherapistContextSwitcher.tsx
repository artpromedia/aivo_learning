"use client";

import * as React from "react";
import { Briefcase, UserCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTherapistScope } from "./TherapistScope";

/**
 * Visible context selector. Renders a row of toggles, one per district
 * the therapist works in plus one for parent-invited learners (when
 * applicable). The active selection is mirrored in the URL via the
 * `?ctx=...` query param so deep links keep the workspace stable.
 */
export function TherapistContextSwitcher({ onContextChange }: { onContextChange?: () => void }) {
  const t = useTranslations("therapist");
  const { contexts, activeContextIdx, setActiveContextIdx, status, learners } = useTherapistScope();
  const emptyWorkspace = status === "ready" && learners.length === 0;
  if (contexts.length === 0 || (contexts.length <= 1 && !emptyWorkspace)) return null;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[14px] border border-default bg-card px-3 py-2">
        <span className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">
          Workspace
        </span>
        {contexts.map((c, i) => {
          const active = i === activeContextIdx;
          const Icon = c.kind === "district" ? Briefcase : UserCircle2;
          return (
            <button
              key={c.kind === "district" ? c.organizationId : "parent_invited"}
              type="button"
              onClick={() => {
                if (active) return;
                onContextChange?.();
                setActiveContextIdx(i);
              }}
              className={
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-extrabold transition " +
                (active
                  ? "bg-primary text-white"
                  : "border border-default bg-surface text-ink hover:bg-card")
              }
              aria-pressed={active}
            >
              <Icon className="size-3.5" aria-hidden />
              {c.label}
            </button>
          );
        })}
      </div>
      {emptyWorkspace ? (
        <div role="status" className="mb-4 rounded-[14px] border border-default bg-card p-4">
          <p className="text-[14px] font-bold text-ink">{t("emptyWorkspaceTitle")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("emptyWorkspaceBody")}</p>
        </div>
      ) : null}
    </>
  );
}
