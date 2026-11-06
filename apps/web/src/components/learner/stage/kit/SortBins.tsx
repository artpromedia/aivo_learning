"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSelectThenPlace } from "@aivo/learner-ui";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { sortBinsAnswerCorrect, type SortAssignments } from "@aivo/lesson-shell/client";
import { controlStyle, registerTarget, targetStyle } from "./kitStyles";

export interface SortItem {
  id: string;
  label: string;
  glyph?: string;
}

export interface SortBin {
  id: string;
  label: string;
}

export interface SortBinsProps {
  register: AgeBand;
  items: readonly SortItem[];
  bins: readonly SortBin[];
  acceptedAssignments: readonly SortAssignments[];
  singleSwitch?: boolean;
  showCheck?: boolean;
  onAssignmentsChange?: (assignments: SortAssignments) => void;
  onCheck?: (correct: boolean, assignments: SortAssignments) => void;
}

export function SortBins({
  register,
  items,
  bins,
  acceptedAssignments,
  singleSwitch = false,
  showCheck = true,
  onAssignmentsChange,
  onCheck,
}: SortBinsProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const [assignments, setAssignments] = React.useState<SortAssignments>({});
  const [status, setStatus] = React.useState("");
  const [scanIndex, setScanIndex] = React.useState(0);
  const place = React.useCallback((itemId: string, binId: string) => {
    setAssignments((current) => ({ ...current, [itemId]: binId }));
    setStatus("");
  }, []);
  React.useEffect(() => {
    onAssignmentsChange?.(assignments);
  }, [assignments, onAssignmentsChange]);
  const interaction = useSelectThenPlace(place);
  const pick = (itemId: string) => interaction.select(itemId);
  const check = () => {
    const correct = sortBinsAnswerCorrect(assignments, acceptedAssignments);
    setStatus(correct ? "" : t("tryAgain"));
    onCheck?.(correct, assignments);
  };
  const scanTargets = [
    ...items.map((item) => ({ id: item.id, label: item.label, item: true })),
    ...bins.map((bin) => ({ id: bin.id, label: bin.label, item: false })),
  ];
  const currentScanTarget = scanTargets[scanIndex % Math.max(scanTargets.length, 1)];
  const activateScanTarget = () => {
    const target = currentScanTarget;
    if (!target) return;
    if (target.item) interaction.select(target.id);
    else interaction.place(target.id);
  };

  return (
    <section aria-label={t("sortBins")} data-register={register} style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <p>{t("tapPlace")}</p>
      <div role="group" aria-label={t("sortBins")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={interaction.selectedId === item.id}
            aria-current={singleSwitch && currentScanTarget?.id === item.id ? "true" : undefined}
            data-register-target={register}
            style={{
              ...targetStyle(register),
              ...controlStyle,
              backgroundColor: interaction.selectedId === item.id || (singleSwitch && currentScanTarget?.id === item.id) ? "var(--brand-wash)" : "var(--card)",
              boxShadow: singleSwitch && currentScanTarget?.id === item.id ? "0 0 0 3px var(--brand-600)" : undefined,
            }}
            onClick={() => pick(item.id)}
          >
            {item.glyph && <span aria-hidden="true">{item.glyph}</span>}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      {singleSwitch && (
        <div role="group" aria-label={t("sortBins")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
          <button
            type="button"
            data-register-target={register}
            style={{ ...controlStyle, minHeight: registerTarget(register), minWidth: registerTarget(register) }}
            onClick={() => setScanIndex((current) => (current + 1) % Math.max(scanTargets.length, 1))}
          >
            {t("scan.nextChoice")}
          </button>
          <button
            type="button"
            data-register-target={register}
            style={{ ...controlStyle, minHeight: registerTarget(register), minWidth: registerTarget(register) }}
            onClick={activateScanTarget}
          >
            {t("scan.select")}
          </button>
          <p aria-live="polite" role="status">
            {t("scan.choiceHighlighted", { label: currentScanTarget?.label ?? "" })}
          </p>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, bins.length)}, minmax(0, 1fr))`, gap: `var(--register-${register}-gap)` }}>
        {bins.map((bin) => (
          <button
            key={bin.id}
            type="button"
            aria-label={bin.label}
            aria-current={singleSwitch && currentScanTarget?.id === bin.id ? "true" : undefined}
            data-register-target={register}
            style={{
              ...targetStyle(register),
              ...controlStyle,
              minWidth: registerTarget(register),
              borderStyle: "dashed",
              boxShadow: singleSwitch && currentScanTarget?.id === bin.id ? "0 0 0 3px var(--brand-600)" : undefined,
            }}
            onClick={() => {
              if (interaction.selectedId !== null) interaction.place(bin.id);
            }}
          >
            <span>{bin.label}</span>
            <span aria-hidden="true">
              {items
                .filter((item) => assignments[item.id] === bin.id)
                .map((item) => item.label)
                .join(", ")}
            </span>
          </button>
        ))}
      </div>
      {showCheck && (
        <>
          <button type="button" style={{ ...controlStyle, minHeight: registerTarget(register) }} onClick={check}>
            {t("check")}
          </button>
          <p aria-live="polite" role="status">{status}</p>
        </>
      )}
    </section>
  );
}
