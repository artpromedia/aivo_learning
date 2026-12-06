"use client";

/**
 * TeamBrainSection — R1 (teacher) / R2 (therapist, caregiver) Learning Brain summary
 * (design doc 04 §1–2).
 *
 * Simplified and instructional: NO decorative two-brain hero — a compact brain glyph chip anchors
 * identity; the content is the profile's effects. Data is the BC-08 role-scoped projection,
 * filtered SERVER-side per the access table. Until that wire is served, this renders an honest
 * "not available for your role yet" note — parent data is never client-filtered as a substitute.
 * "Suggest an update" routes to the existing recommendation flow; nothing here edits the profile.
 */

import * as React from "react";
import { BrainCircuit, Lock } from "lucide-react";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { TeamRole } from "@/lib/brain-clone";
import { CATEGORY_COLOR } from "./brain-visual";
import { CONFIDENCE_LABEL } from "./BrainInsightChip";

export interface TeamBrainSectionProps {
  learnerId: string;
  role: TeamRole;
  /** Existing recommendation/input flow for this role (never a direct profile edit). */
  onSuggestUpdate?: () => void;
  /** Route to the role's existing input flow (e.g. /assessment/{learnerId}). */
  suggestHref?: string;
  suggestLabel?: string;
}

export function TeamBrainSection({
  learnerId,
  role,
  onSuggestUpdate,
  suggestHref,
  suggestLabel,
}: TeamBrainSectionProps) {
  const summary = useResult(() => api.getTeamBrainSummary(learnerId, role), [learnerId, role]);

  if (summary.status === "loading") return null;

  // Honest degraded mode while BC-08 is pending: say so, show nothing else.
  if (summary.status === "error" || !summary.data) {
    return (
      <Card padding="md">
        <div className="flex items-center gap-2">
          <BrainCircuit className="size-4.5 text-action" aria-hidden />
          <h2 className="font-heading text-sm font-bold text-ink">Learning Brain</h2>
          <span className="ml-auto flex items-center gap-1 rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
            <Lock className="size-3" aria-hidden /> Read-only
          </span>
        </div>
        <p className="mt-1.5 text-xs text-muted">
          The role-scoped Learning Brain summary isn&apos;t available for this learner. It shows the
          profile&apos;s classroom effects, never raw assessment answers.
        </p>
      </Card>
    );
  }

  const s = summary.data;
  const isTeacher = s.role === "teacher";
  // Nothing governs: waiting for the family's review, or not in use (the
  // family declined the newest update) — never "awaiting the family" for a
  // clone the family already reviewed.
  const awaitingFamily = s.status === "review_required" && s.reviewState === "awaiting_family_review";

  return (
    <Card padding="md">
      <div className="flex flex-wrap items-center gap-2">
        <BrainCircuit className="size-4.5 text-action" aria-hidden />
        <h2 className="font-heading text-sm font-bold text-ink">
          {s.learnerLabel} — {isTeacher ? "classroom summary" : "access & regulation summary"}
        </h2>
        <span className="flex items-center gap-1 rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
          <Lock className="size-3" aria-hidden /> Read-only
        </span>
        <span className="ml-auto rounded-sm bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
          {s.status === "approved" || s.status === "amended"
            ? `Approved${s.revision != null ? ` v${s.revision}` : ""}${
                s.approvedAt
                  ? ` · ${new Date(s.approvedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                  : ""
              }`
            : awaitingFamily
              ? "In review"
              : "Not in use"}
        </span>
      </div>

      {awaitingFamily && (
        <p className="mt-1.5 text-xs text-muted">
          An updated profile is waiting for the family&apos;s review. Its classroom effects appear here
          once it&apos;s approved — nothing from it is used before then.
        </p>
      )}
      {s.status === "review_required" && !awaitingFamily && (
        <p className="mt-1.5 text-xs text-muted">
          No approved profile is in use right now. Its classroom effects appear here once the family
          approves an update — nothing unapproved is used.
        </p>
      )}
      {s.readingMasteryRecheck?.status === "pending" && (
        <div
          role="status"
          data-testid="team-reading-mastery-recheck-notice"
          className="mt-2.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
        >
          <div className="font-bold">Reading mastery needs a fresh check</div>
          <p className="mt-0.5 leading-relaxed text-amber-900">
            Earlier self-reported reading practice was previously added to reading mastery. Nothing
            has been removed; the next measured reading activity will clear this automatically.
          </p>
        </div>
      )}

      {/* R2 stat cards */}
      {s.stats && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {(
            [
              ["Communication mode", s.stats.communicationMode],
              ["Response mode", s.stats.responseMode],
              ["Regulation supports", s.stats.regulationSupports],
              ["Sensory pattern", s.stats.sensoryPattern],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="rounded-md border border-subtle bg-surface px-2.5 py-2">
                <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{k}</div>
                <div className="mt-0.5 text-sm font-bold text-ink">{v}</div>
              </div>
            ))}
        </div>
      )}

      <div className={`mt-3 grid grid-cols-1 gap-3 ${isTeacher ? "lg:grid-cols-3" : ""}`}>
        {isTeacher && s.strengths.length > 0 && (
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">
              Strengths to build on
            </h3>
            <ul className="mt-1.5 flex flex-col gap-1.5 text-xs text-muted-strong">
              {s.strengths.map((row) => (
                <li key={row.id} className="flex items-start gap-1.5">
                  <span aria-hidden className="mt-1 inline-block size-2 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[row.category] }} />
                  <span>
                    <b className="text-ink">{row.title}</b> — {row.note}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {s.supports.length > 0 && (
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">
              {isTeacher ? "Supports in class today" : "Supports today"}
            </h3>
            <ul className="mt-1.5 flex flex-col gap-1.5 text-xs text-muted-strong">
              {s.supports.map((row, i) => (
                <li key={i} className="flex flex-wrap items-center gap-1.5">
                  {row.label}
                  {row.fromIep && (
                    <span className="rounded-sm bg-action/10 px-1.5 py-0.5 text-xs font-bold text-action">IEP</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {s.focus.length > 0 && (
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">
              {isTeacher ? "Next instructional focus" : "Insights relevant to your discipline"}
            </h3>
            <ul className="mt-1.5 flex flex-col gap-1.5 text-xs text-muted-strong">
              {s.focus.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-1.5">
                  <span aria-hidden className="inline-block size-2 rounded-full" style={{ background: CATEGORY_COLOR[row.category] }} />
                  <b className="text-ink">{row.title}</b>
                  <span>— {row.note}</span>
                  <span className="text-xs text-muted">{CONFIDENCE_LABEL[row.confidence]}</span>
                  {row.open && (
                    <span className="rounded-sm bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-700">open</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {onSuggestUpdate ? (
          <Button size="sm" shape="rounded" variant="ghost" onClick={onSuggestUpdate}>
            {suggestLabel ?? (isTeacher ? "Suggest an update →" : "Add your input →")}
          </Button>
        ) : suggestHref ? (
          <Button size="sm" shape="rounded" variant="ghost" href={suggestHref}>
            {suggestLabel ?? (isTeacher ? "Suggest an update →" : "Add your input →")}
          </Button>
        ) : null}
        <p className="text-xs text-muted">
          Suggestions become reviewed recommendations — nothing here edits the profile directly.
        </p>
      </div>
    </Card>
  );
}

export default TeamBrainSection;
