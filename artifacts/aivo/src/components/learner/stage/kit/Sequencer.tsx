"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSelectThenPlace } from "@aivo/learner-ui";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { sequencerReducer } from "@aivo/lesson-shell/client";
import { controlStyle, registerTarget, targetStyle } from "./kitStyles";

export interface SequenceItem {
  id: string;
  label: string;
}

export interface SequencerProps {
  register: AgeBand;
  items: readonly SequenceItem[];
  order: readonly string[];
  onOrderChange: (order: string[]) => void;
}

/** Reports order only; the owning surface submits it and the server scores it. */

export function Sequencer({
  register,
  items,
  order,
  onOrderChange,
}: SequencerProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const interaction = useSelectThenPlace((itemId, targetId) => {
    const targetIndex = order.indexOf(targetId);
    if (targetIndex < 0) return;
    const next = sequencerReducer({ order, selectedId: itemId }, { type: "place", index: targetIndex });
    onOrderChange([...next.order]);
  });
  const itemById = React.useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const move = (type: "move-up" | "move-down") => {
    const next = sequencerReducer(
      { order, selectedId: interaction.selectedId },
      { type },
    );
    onOrderChange([...next.order]);
  };

  return (
    <section aria-label={t("sequence")} data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <p>{t("tapPlace")}</p>
      <ol style={{ display: "grid", gap: `var(--register-${register}-gap)`, paddingInlineStart: "var(--space-6)" }}>
        {order.map((id, index) => {
          const item = itemById.get(id);
          if (!item) return null;
          const selected = interaction.selectedId === id;
          return (
            <li key={id} onKeyDown={(event) => {
              if (!selected) return;
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                move(event.key === "ArrowUp" ? "move-up" : "move-down");
              }
            }}>
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`${item.label}, ${index + 1}`}
                data-register-target={register}
                style={{
                  ...targetStyle(register),
                  ...controlStyle,
                  width: "100%",
                  textAlign: "start",
                  backgroundColor: selected ? "var(--brand-wash)" : "var(--card)",
                }}
                onClick={() => {
                  if (interaction.isSelecting && interaction.selectedId !== id) {
                    interaction.place(id);
                  } else {
                    interaction.select(id);
                  }
                }}
              >
                {item.label}
              </button>
            </li>
          );
        })}
      </ol>
      <div style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
        <button type="button" style={{ ...controlStyle, minHeight: registerTarget(register) }} disabled={!interaction.selectedId} onClick={() => move("move-up")}>
          {t("moveUp")}
        </button>
        <button type="button" style={{ ...controlStyle, minHeight: registerTarget(register) }} disabled={!interaction.selectedId} onClick={() => move("move-down")}>
          {t("moveDown")}
        </button>
      </div>
    </section>
  );
}
