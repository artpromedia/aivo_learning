"use client";

import * as React from "react";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { useAACTarget } from "@aivo/aac-bridge";
import type { PressIntent, StageActionProps } from "../../../../../../packages/stage-ui/src/learner-stage-types";
import styles from "./LearnerStageFrame.module.css";

export function StageAction({ actionId, children, label, primary, disabled, busy: operationBusy, minimumTarget, onPress, onFocus, expanded, selected, controls, aacSymbolId }: StageActionProps<React.ReactNode> & { aacSymbolId?: string }) {
  const pending = React.useRef(false);
  const source = React.useRef<PressIntent["source"]>("unknown");
  const [busy, setBusy] = React.useState(false);
  const button = React.useRef<HTMLButtonElement | null>(null);
  const aac = useAACTarget(actionId, label, () => { source.current = "assistive"; button.current?.click(); }, !disabled && !operationBusy);
  return <button type="button" id={`stage-action-${actionId}`} data-testid={actionId} data-aac-symbol-id={aacSymbolId} ref={(element) => { button.current = element; aac.ref(element); }} data-aac-highlighted={aac.isHighlighted || undefined} className={styles.action} aria-label={label} data-primary={primary}
    disabled={disabled} aria-disabled={disabled || operationBusy || undefined} aria-busy={busy || !!operationBusy} aria-expanded={expanded} aria-pressed={selected} aria-controls={controls} onFocus={onFocus} style={{ "--stage-action-minimum": `${minimumTarget ?? 0}px`, "--stage-action-base": `${T.geometry.target}px` } as React.CSSProperties}
    onPointerDown={(event) => { source.current = ["touch", "pen", "mouse"].includes(event.pointerType) ? event.pointerType as PressIntent["source"] : "unknown"; }}
    onKeyDown={() => { source.current = "keyboard"; }}
    onClick={async (event) => {
      if (pending.current || disabled || operationBusy) return;
      pending.current = true;
      setBusy(true);
      try { await onPress({ actionId, source: event.detail === 0 && source.current === "unknown" ? "assistive" : source.current }); }
      finally { pending.current = false; source.current = "unknown"; setBusy(false); }
    }}>{children}</button>;
}
