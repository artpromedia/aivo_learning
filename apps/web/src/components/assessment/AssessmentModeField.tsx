"use client";

/**
 * AssessmentModeField — renders ONE assessment question's options in the
 * learner's derived presentation mode (E1). This is the per-mode UI branch the
 * shared AssessmentRunner can delegate option rendering to, so the single shared
 * instrument adapts to each learner's access profile:
 *
 *   • STANDARD          — chips/buttons, direct selection (default).
 *   • MODIFIED          — simplified single-column layout, plain language.
 *   • PICTURE_BASED     — large symbol/picture tiles for AAC / emergent readers.
 *   • SWITCH_SCAN       — options highlighted one at a time by the REAL
 *                         aac-bridge SwitchScanController; a switch press
 *                         (Space/Enter, or the on-screen switch button)
 *                         activates the highlighted option.
 *   • PARTNER_ASSISTED  — a partner/scribe operates the controls on the
 *                         learner's behalf (banner + same controls).
 *   • OBSERVATIONAL     — an observer records inferred responses; options are
 *                         not directly learner-pressable (aria-disabled).
 *
 * Pure presentation: all access logic lives in lib/assessment/modes (unit-
 * tested in CI). This component wires that logic to React + the controller.
 */
import * as React from "react";
import { SwitchScanController } from "@aivo/aac-bridge/switch-scan";
import { cn } from "@/lib/cn";
import {
  AssessmentMode,
  ariaForOption,
  createAssessmentScanController,
  modePresentation,
} from "@/lib/assessment/modes";

export interface AssessmentModeFieldProps {
  /** Option ids for this question (canonical enum values). */
  options: string[];
  /** Currently-selected option ids. */
  selected: string[];
  /** Whether multiple options may be selected. */
  multi: boolean;
  /** The derived presentation mode. */
  mode: AssessmentMode;
  /** Toggle an option (the runner owns answer state). */
  onToggle: (option: string) => void;
  /** Map an option id → display label. */
  labelFor: (option: string) => string;
  /** Optional icon/picture renderer for an option (used in picture-forward modes). */
  renderIcon?: (option: string) => React.ReactNode;
  /** Accessible group label. */
  groupLabel?: string;
  /** Instruction text for the mode (resolved by the caller from instructionsKey). */
  instructions?: string;
}

export function AssessmentModeField({
  options,
  selected,
  multi,
  mode,
  onToggle,
  labelFor,
  renderIcon,
  groupLabel,
  instructions,
}: AssessmentModeFieldProps) {
  const presentation = modePresentation(mode);

  // ── SWITCH_SCAN: drive the real aac-bridge controller ──────────────────────
  const controllerRef = React.useRef<SwitchScanController | null>(null);
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!presentation.scanEnabled) {
      controllerRef.current = null;
      setHighlightedId(null);
      return;
    }
    const controller = createAssessmentScanController(options, { autoStart: true }, { labelFor });
    controllerRef.current = controller;
    const unsubscribe = controller.subscribe((item) => setHighlightedId(item?.id ?? null));
    setHighlightedId(controller.getHighlightedItem()?.id ?? null);
    controller.start();
    return () => {
      unsubscribe();
      controller.stop();
    };
  }, [presentation.scanEnabled, options, labelFor]);

  // A switch press activates whatever the scanner is currently on.
  const activateScan = React.useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const event = controller.activate();
    if (event.targetId) onToggle(event.targetId);
  }, [onToggle]);

  React.useEffect(() => {
    if (!presentation.scanEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        activateScan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentation.scanEnabled, activateScan]);

  const gridCols = presentation.optionsPerRow === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2";

  return (
    <div
      role="group"
      aria-label={groupLabel}
      aria-roledescription={presentation.ariaRoleDescription}
      data-assessment-mode={mode}
    >
      {presentation.partnerControlled && (
        <p
          className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800"
          role="note"
        >
          {instructions ?? "A partner can select on the learner's behalf."}
        </p>
      )}
      {presentation.observerRecorded && (
        <p className="mb-3 rounded-lg bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-800" role="note">
          {instructions ?? "Record what you observe — the learner is not selecting directly."}
        </p>
      )}
      {!presentation.partnerControlled && !presentation.observerRecorded && instructions && (
        <p className="mb-3 text-sm text-muted">{instructions}</p>
      )}

      {presentation.scanEnabled && (
        <button
          type="button"
          onClick={activateScan}
          className="mb-4 w-full rounded-xl bg-primary px-5 py-3 text-base font-bold text-white"
          aria-label="Switch — select the highlighted option"
        >
          Select highlighted
        </button>
      )}

      <div className={cn("grid gap-3.5", gridCols)}>
        {options.map((option) => {
          const isSelected = selected.includes(option);
          const isHighlighted = presentation.scanEnabled && option === highlightedId;
          const aria = ariaForOption(mode, { selected: isSelected });
          const icon = presentation.pictureForward && renderIcon ? renderIcon(option) : null;
          return (
            <button
              key={option}
              type="button"
              // Observational options aren't learner-pressable, but the observer
              // can still record via the same control (kept enabled for the proxy).
              onClick={() => onToggle(option)}
              role={aria.role}
              aria-pressed={aria["aria-pressed"]}
              aria-selected={aria["aria-selected"]}
              aria-disabled={aria["aria-disabled"]}
              aria-roledescription={aria["aria-roledescription"]}
              data-selected={isSelected}
              data-highlighted={isHighlighted}
              className={cn(
                "flex items-center gap-3 rounded-2xl border-2 px-4 text-left transition",
                presentation.pictureForward ? "min-h-[88px] py-4" : "min-h-[56px] py-3",
                presentation.simplified ? "text-lg" : "text-base",
                isSelected ? "border-primary bg-primary/10" : "border-subtle bg-white",
                isHighlighted && "ring-4 ring-primary/60",
              )}
            >
              {icon && (
                <span className="grid size-12 shrink-0 place-items-center" aria-hidden>
                  {icon}
                </span>
              )}
              <span className="font-semibold text-ink">{labelFor(option)}</span>
              {multi && isSelected && (
                <span className="ml-auto text-primary" aria-hidden>
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
