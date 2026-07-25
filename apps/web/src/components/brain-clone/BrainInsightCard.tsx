"use client";

/**
 * BrainInsightCard — §3 XAI insight card (doc 06 §6, board H2).
 *
 * Anatomy: category dot + UPPERCASE group label / confidence chip → title → summary →
 * "AIVO will:" concrete effect list → source chips row → optional conflict strip.
 * Rules: no card without ≥1 source chip (provenance is mandatory); inference-only cards show the
 * slate "AIVO inference" chip + "Needs more evidence"; the still-learning variant (amber) carries
 * a concrete "How you can help" action and never a guessed conclusion.
 */

import * as React from "react";
import type { Decision } from "@/lib/brain-clone";
import { groupForDecision, groupLabelFor } from "@/lib/brain-clone";
import { CATEGORY_COLOR } from "./brain-visual";
import { BrainInsightChip } from "./BrainInsightChip";

export interface BrainInsightCardProps {
  decision: Decision;
  /** Override the derived group label (team variants reuse the card with role labels). */
  groupLabel?: string;
  dense?: boolean;
  /** Still-learning variant: one concrete way to add evidence (doc 03 §3). */
  helpAction?: { label: string; href?: string };
}

export function BrainInsightCard({ decision: d, groupLabel, dense = false, helpAction }: BrainInsightCardProps) {
  const stillLearning = groupForDecision(d) === "still_learning";
  const label = groupLabel ?? groupLabelFor(d);

  return (
    <article
      className={`rounded-[14px] border ${
        stillLearning ? "border-amber-200 bg-amber-50/70" : "border-subtle bg-card"
      } ${dense ? "px-3 py-2.5" : "px-4 py-3.5"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-muted-strong">
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-full"
            style={{ background: CATEGORY_COLOR[d.category] }}
          />
          {label}
        </span>
        <BrainInsightChip kind="confidence" confidence={d.provenance.confidence} />
      </div>

      <h3 className={`mt-1.5 font-bold text-ink ${dense ? "text-[13px]" : "text-[14px]"}`}>
        {stillLearning ? `${d.title} — still learning about this area` : d.title}
      </h3>
      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{d.summary}</p>

      {!stillLearning && d.whatChanges.length > 0 && (
        <div className="mt-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">AIVO will:</div>
          <ul className="mt-0.5 ml-4 list-disc text-[12.5px] text-muted-strong">
            {d.whatChanges.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Evidence sources">
        {d.provenance.sources.map((s, i) => (
          <li key={`${s.source}_${i}`} className="contents">
            <BrainInsightChip kind="source" sourceType={s.source} detail={s.detail} />
          </li>
        ))}
        {(d.conflicts?.length ?? 0) > 0 && (
          <li className="contents">
            <BrainInsightChip kind="conflict" />
          </li>
        )}
      </ul>

      {d.conflicts?.map((c) => (
        <p key={c.id} className="mt-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-800">
          {c.parentCopy}
        </p>
      ))}

      {stillLearning && helpAction && (
        <p className="mt-2 text-[12.5px] font-semibold text-amber-800">
          How you can help:{" "}
          {helpAction.href ? (
            <a href={helpAction.href} className="underline underline-offset-2">
              {helpAction.label}
            </a>
          ) : (
            helpAction.label
          )}
        </p>
      )}
    </article>
  );
}

export default BrainInsightCard;
