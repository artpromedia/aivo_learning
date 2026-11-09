"use client";

/**
 * SequenceTimeline — ordered arrangement for timeline eras, procedure steps,
 * schedule chips, and rhythm patterns.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 3 (sequence / timeline):
 * - Reorder is select-then-place (shared useSelectThenPlace core): grab an
 *   item, then pick the item whose spot it should take. Arrow keys nudge a
 *   grabbed item one position — never drag-only.
 * - Every position is spoken and shown: "Step 2 of 5" lives in each item's
 *   accessible name and visible position chip; every move announces the new
 *   position politely.
 * - Order is CONTROLLED (`order` in, `onOrderChange` out) so it survives
 *   re-mounts — the component owns no arrangement.
 * - States: unordered (pristine) → selecting → placed → checking → complete
 *   (`status` prop carries checking/complete truthfully from the caller; the
 *   surface never claims its own order is correct).
 * - `unavailable` composes UnavailableCard.
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard, type UnavailableCardProps } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useSelectThenPlace } from "./useSelectThenPlace.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  ACCENT,
  BORDER,
  FG1,
  FG2,
  HIT_TARGET,
  hintText,
  solidButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export interface SequenceItem {
  id: string;
  label: string;
  icon?: string;
}

export type SequenceTimelineStatus = "arranging" | "checking" | "complete";

export interface SequenceTimelineLabels {
  surface: string;
  hint: string;
  unit: string;
  check: string;
  checking: string;
  complete: string;
  position: (n: number, total: number) => string;
  announceGrabbed: (label: string, n: number, total: number) => string;
  announceMoved: (label: string, n: number, total: number) => string;
  announceReleased: (label: string) => string;
}

const DEFAULT_LABELS: SequenceTimelineLabels = {
  surface: "Put it in order",
  hint: "Tap a card, then tap the spot where it belongs. Arrow keys nudge a picked-up card.",
  unit: "Step",
  check: "Check my order",
  checking: "Checking your order…",
  complete: "All in order — nice work!",
  position: (n, total) => `Step ${n} of ${total}`,
  announceGrabbed: (label, n, total) => `${label} picked up from step ${n} of ${total}.`,
  announceMoved: (label, n, total) => `${label} moved to step ${n} of ${total}.`,
  announceReleased: (label) => `${label} put down.`,
};

export interface SequenceTimelineProps {
  /** Item identities/labels (unordered lookup). */
  items: SequenceItem[];
  /** Controlled order of item ids — survives re-mounts by construction. */
  order: string[];
  onOrderChange: (next: string[]) => void;
  /** Truthful caller-driven status; the surface never self-declares correct. */
  status?: SequenceTimelineStatus;
  /** Renders the check CTA. Omit when the activity has no checking step. */
  onCheck?: () => void;
  labels?: Partial<SequenceTimelineLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  unavailable?: UnavailableCardProps;
  className?: string;
  style?: React.CSSProperties;
}

function moveTo(order: string[], itemId: string, index: number): string[] {
  const without = order.filter((id) => id !== itemId);
  const clamped = Math.max(0, Math.min(without.length, index));
  return [...without.slice(0, clamped), itemId, ...without.slice(clamped)];
}

export function SequenceTimeline({
  items,
  order,
  onOrderChange,
  status = "arranging",
  onCheck,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: SequenceTimelineProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();
  const [moved, setMoved] = React.useState(false);

  const itemById = React.useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const orderRef = React.useRef(order);
  orderRef.current = order;
  const total = order.length;

  const stp = useSelectThenPlace((itemId, targetSlotId) => {
    const cur = orderRef.current;
    const targetIndex = cur.indexOf(targetSlotId);
    if (targetIndex < 0) return;
    const next = moveTo(cur, itemId, targetIndex);
    onOrderChange(next);
    setMoved(true);
    const label = itemById.get(itemId)?.label ?? itemId;
    announce(labels.announceMoved(label, next.indexOf(itemId) + 1, next.length));
  });

  const grabOrPlace = (id: string) => {
    if (stp.isSelecting && stp.selectedId !== id) {
      stp.place(id);
      return;
    }
    const wasSelected = stp.selectedId === id;
    stp.select(id);
    const label = itemById.get(id)?.label ?? id;
    if (wasSelected) announce(labels.announceReleased(label));
    else announce(labels.announceGrabbed(label, orderRef.current.indexOf(id) + 1, total));
  };

  const nudge = (delta: number) => {
    const id = stp.selectedId;
    if (!id) return;
    const cur = orderRef.current;
    const from = cur.indexOf(id);
    const to = Math.max(0, Math.min(cur.length - 1, from + delta));
    if (to === from) return;
    const next = moveTo(cur, id, to);
    onOrderChange(next);
    setMoved(true);
    const label = itemById.get(id)?.label ?? id;
    announce(labels.announceMoved(label, to + 1, next.length));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!stp.isSelecting) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nudge(-1);
      e.preventDefault();
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nudge(1);
      e.preventDefault();
    } else if (e.key === "Escape") {
      const label = itemById.get(stp.selectedId as string)?.label ?? "";
      stp.cancel();
      announce(labels.announceReleased(label));
      e.preventDefault();
    }
  };

  if (unavailable) {
    return <UnavailableCard {...unavailable} />;
  }

  const state =
    status === "checking"
      ? "checking"
      : status === "complete"
        ? "complete"
        : stp.isSelecting
          ? "selecting"
          : moved
            ? "placed"
            : "unordered";
  const interactionLocked = status === "checking" || status === "complete";

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={state}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
      onKeyDown={onKeyDown}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 10 }}>
        {order.map((id, index) => {
          const item = itemById.get(id);
          if (!item) return null;
          return (
            <SequenceCard
              key={id}
              item={item}
              positionLabel={labels.position(index + 1, total)}
              grabbed={stp.selectedId === id}
              disabled={interactionLocked}
              focusRing={focusRing}
              reducedMotion={reducedMotion}
              registerScanTarget={registerScanTarget}
              onActivate={grabOrPlace}
            />
          );
        })}
      </ol>

      {status === "checking" && (
        <p data-checking style={{ ...hintText, color: FG2 }}>
          <span aria-hidden>🔍</span> {labels.checking}
        </p>
      )}
      {status === "complete" && (
        <p data-complete style={{ ...hintText, color: FG2, fontWeight: 800 }}>
          <span aria-hidden>✓</span> {labels.complete}
        </p>
      )}
      {status === "arranging" && <p style={hintText}>{labels.hint}</p>}

      {onCheck && status === "arranging" && (
        <CheckButton
          label={labels.check}
          focusRing={focusRing}
          registerScanTarget={registerScanTarget}
          onCheck={onCheck}
        />
      )}
    </div>
  );
}

function SequenceCard({
  item,
  positionLabel,
  grabbed,
  disabled,
  focusRing,
  reducedMotion,
  registerScanTarget,
  onActivate,
}: {
  item: SequenceItem;
  positionLabel: string;
  grabbed: boolean;
  disabled: boolean;
  focusRing: string;
  reducedMotion: boolean;
  registerScanTarget?: RegisterScanTarget;
  onActivate: (id: string) => void;
}) {
  const scanRef = useScanTarget(
    registerScanTarget,
    {
      id: `sequence:item:${item.id}`,
      label: `${item.label}, ${positionLabel}`,
      activate: () => onActivate(item.id),
    },
    !disabled,
  );
  return (
    <li>
      <button
        ref={scanRef as (n: HTMLButtonElement | null) => void}
        type="button"
        className={focusRing}
        disabled={disabled}
        aria-pressed={grabbed}
        aria-label={`${item.label}, ${positionLabel}`}
        data-sequence-item={item.id}
        data-item-state={grabbed ? "grabbed" : "placed"}
        onClick={() => onActivate(item.id)}
        style={{
          minHeight: HIT_TARGET,
          minWidth: HIT_TARGET,
          borderRadius: 14,
          border: `2px solid ${grabbed ? ACCENT : BORDER}`,
          background: grabbed ? "var(--aivo-primary-soft, #F3EEFD)" : "var(--aivo-bg, #FFFFFF)",
          padding: "8px 14px",
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          cursor: disabled ? "not-allowed" : "pointer",
          transition: reducedMotion ? "none" : "transform 120ms ease, border-color 120ms ease",
          transform: grabbed && !reducedMotion ? "scale(1.05)" : "none",
          opacity: disabled ? 0.7 : 1,
        }}
      >
        {/* Visible position chip — position is words + number, never layout alone. */}
        <span
          data-position-chip
          style={{
            fontWeight: 800,
            fontSize: 12.5,
            color: FG2,
            border: `2px solid ${BORDER}`,
            borderRadius: 999,
            padding: "2px 8px",
          }}
        >
          {positionLabel}
        </span>
        {item.icon && <span aria-hidden>{item.icon}</span>}
        <span style={{ fontWeight: 700, fontSize: 14.5, color: FG1 }}>{item.label}</span>
        {grabbed && (
          <span aria-hidden style={{ fontSize: 12 }}>
            ✊
          </span>
        )}
      </button>
    </li>
  );
}

function CheckButton({
  label,
  focusRing,
  registerScanTarget,
  onCheck,
}: {
  label: string;
  focusRing: string;
  registerScanTarget?: RegisterScanTarget;
  onCheck: () => void;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: "sequence:check",
    label,
    activate: onCheck,
  });
  return (
    <button
      ref={scanRef as (n: HTMLButtonElement | null) => void}
      type="button"
      className={focusRing}
      onClick={onCheck}
      style={{ ...solidButton(), alignSelf: "flex-start" }}
    >
      {label}
    </button>
  );
}
