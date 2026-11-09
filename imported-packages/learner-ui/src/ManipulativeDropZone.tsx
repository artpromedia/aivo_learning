"use client";

/**
 * ManipulativeDropZone — draggable/tappable objects with snap targets and
 * counting badges.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 2 (manipulative + drop zone):
 * - FULL tap-tap alternative: select an object, then select a target — built
 *   on the shared useSelectThenPlace core. Native drag funnels into the SAME
 *   place() path, so drag is a convenience, never the only way.
 * - While an object is grabbed, every target that accepts it becomes
 *   ELIGIBLE: accent ring + gentle scale (skipped under reduced motion) and a
 *   polite SR announcement of how many spots can take it.
 * - A wrong drop is a soft wiggle + a coach message — NEVER red, never a
 *   failure sound, and the object stays exactly where it was.
 * - Counting badges are number + words (visible count + sr text), never
 *   color-coded quantity.
 * - Placements are CONTROLLED (`placements` in, `onPlacementsChange` out).
 * - Object states: resting → grabbed → settled → returned (data-object-state);
 *   target states: idle → eligible → counted (data-target-state).
 * - `unavailable` composes UnavailableCard instead of a zone that would not
 *   respond.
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
  BG_SOFT,
  BORDER,
  FG1,
  FG2,
  HIT_TARGET,
  bodyText,
  hintText,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export interface ManipulativeItem {
  id: string;
  label: string;
  /** Emoji/pictogram rendered aria-hidden next to the label. */
  icon?: string;
}

export interface ManipulativeTarget {
  id: string;
  label: string;
  /** Which objects this target takes; omitted = takes everything. */
  accepts?: (itemId: string) => boolean;
}

export interface ManipulativeDropZoneLabels {
  surface: string;
  tray: string;
  trayHint: string;
  coachWrongDrop: string;
  countBadge: (count: number) => string;
  announceGrabbed: (itemLabel: string, eligibleCount: number) => string;
  announcePlaced: (itemLabel: string, targetLabel: string) => string;
  announceReturned: (itemLabel: string) => string;
  announceReleased: (itemLabel: string) => string;
}

const DEFAULT_LABELS: ManipulativeDropZoneLabels = {
  surface: "Counting space",
  tray: "Tray",
  trayHint: "Tap a piece, then tap where it goes. Tap the tray to bring one back.",
  coachWrongDrop: "Not quite that spot — try another one!",
  countBadge: (n) => `${n} inside`,
  announceGrabbed: (item, n) =>
    `${item} picked up. ${n === 1 ? "1 spot can take it." : `${n} spots can take it.`}`,
  announcePlaced: (item, target) => `${item} placed on ${target}.`,
  announceReturned: (item) => `${item} is back in the tray.`,
  announceReleased: (item) => `${item} put down.`,
};

export interface ManipulativeDropZoneProps {
  items: ManipulativeItem[];
  targets: ManipulativeTarget[];
  /** Controlled placement map: itemId → targetId (or null = in the tray). */
  placements: Record<string, string | null>;
  onPlacementsChange: (next: Record<string, string | null>) => void;
  /** Called on a rejected drop — for coach/telemetry; UI already handles it. */
  onWrongDrop?: (itemId: string, targetId: string) => void;
  labels?: Partial<ManipulativeDropZoneLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  unavailable?: UnavailableCardProps;
  className?: string;
  style?: React.CSSProperties;
}

const TRAY_ID = "__tray__";

export function ManipulativeDropZone({
  items,
  targets,
  placements,
  onPlacementsChange,
  onWrongDrop,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: ManipulativeDropZoneProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  const [wiggling, setWiggling] = React.useState<string | null>(null);
  const [coachMessage, setCoachMessage] = React.useState<string | null>(null);
  const [lastReturned, setLastReturned] = React.useState<string | null>(null);
  const wiggleTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (wiggleTimer.current) clearTimeout(wiggleTimer.current);
    },
    [],
  );

  const placementsRef = React.useRef(placements);
  placementsRef.current = placements;

  const itemById = React.useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const targetById = React.useMemo(() => new Map(targets.map((t) => [t.id, t])), [targets]);

  const stp = useSelectThenPlace((itemId, targetId) => {
    const item = itemById.get(itemId);
    if (!item) return;
    if (targetId === TRAY_ID) {
      onPlacementsChange({ ...placementsRef.current, [itemId]: null });
      setLastReturned(itemId);
      announce(labels.announceReturned(item.label));
      setCoachMessage(null);
      return;
    }
    const target = targetById.get(targetId);
    if (!target) return;
    if (target.accepts && !target.accepts(itemId)) {
      // Soft no: wiggle + coach words. The object does not move. Never red.
      setWiggling(targetId);
      if (wiggleTimer.current) clearTimeout(wiggleTimer.current);
      wiggleTimer.current = setTimeout(() => setWiggling(null), 400);
      setCoachMessage(labels.coachWrongDrop);
      announce(labels.coachWrongDrop);
      onWrongDrop?.(itemId, targetId);
      return;
    }
    onPlacementsChange({ ...placementsRef.current, [itemId]: targetId });
    setLastReturned(null);
    setCoachMessage(null);
    announce(labels.announcePlaced(item.label, target.label));
  });

  const eligibleCount = (itemId: string): number =>
    targets.filter((t) => !t.accepts || t.accepts(itemId)).length;

  const grab = (itemId: string) => {
    const item = itemById.get(itemId);
    if (!item) return;
    const wasSelected = stp.selectedId === itemId;
    stp.select(itemId);
    announce(
      wasSelected ? labels.announceReleased(item.label) : labels.announceGrabbed(item.label, eligibleCount(itemId)),
    );
  };

  const isEligible = (t: ManipulativeTarget): boolean =>
    stp.isSelecting && (!t.accepts || t.accepts(stp.selectedId as string));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && stp.isSelecting) {
      const item = itemById.get(stp.selectedId as string);
      stp.cancel();
      if (item) announce(labels.announceReleased(item.label));
      e.preventDefault();
    }
  };

  if (unavailable) {
    return <UnavailableCard {...unavailable} />;
  }

  const trayItems = items.filter((i) => !placements[i.id]);
  const surfaceState = stp.isSelecting ? "grabbed" : "resting";

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={surfaceState}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
      onKeyDown={onKeyDown}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      {/* Targets */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {targets.map((t) => {
          const inside = items.filter((i) => placements[i.id] === t.id);
          const eligible = isEligible(t);
          return (
            <TargetZone
              key={t.id}
              target={t}
              inside={inside}
              eligible={eligible}
              wiggling={wiggling === t.id}
              reducedMotion={reducedMotion}
              focusRing={focusRing}
              countBadge={labels.countBadge}
              registerScanTarget={registerScanTarget}
              onDrop={() => stp.place(t.id)}
              onGrabItem={grab}
              selectedId={stp.selectedId}
            />
          );
        })}
      </div>

      {/* Coach message — visible words, calm colors, never red. */}
      {coachMessage && (
        <p data-coach-message style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>💬</span> {coachMessage}
        </p>
      )}

      {/* Tray — also a drop target so settled objects can come back. */}
      <TrayZone
        label={labels.tray}
        hint={labels.trayHint}
        items={trayItems}
        selectedId={stp.selectedId}
        lastReturned={lastReturned}
        focusRing={focusRing}
        reducedMotion={reducedMotion}
        registerScanTarget={registerScanTarget}
        onGrabItem={grab}
        onDropBack={() => stp.place(TRAY_ID)}
      />
    </div>
  );
}

function ObjectChip({
  item,
  state,
  focusRing,
  reducedMotion,
  registerScanTarget,
  onGrab,
}: {
  item: ManipulativeItem;
  state: "resting" | "grabbed" | "settled" | "returned";
  focusRing: string;
  reducedMotion: boolean;
  registerScanTarget?: RegisterScanTarget;
  onGrab: (id: string) => void;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: `manipulative:item:${item.id}`,
    label: item.label,
    activate: () => onGrab(item.id),
  });
  const grabbed = state === "grabbed";
  return (
    <button
      ref={scanRef as (n: HTMLButtonElement | null) => void}
      type="button"
      className={focusRing}
      aria-pressed={grabbed}
      data-object-state={state}
      onClick={() => onGrab(item.id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer?.setData("text/plain", item.id);
        if (!grabbed) onGrab(item.id);
      }}
      style={{
        minHeight: HIT_TARGET,
        minWidth: HIT_TARGET,
        borderRadius: 14,
        border: `2px solid ${grabbed ? ACCENT : BORDER}`,
        background: grabbed ? "var(--aivo-primary-soft, #F3EEFD)" : "var(--aivo-bg, #FFFFFF)",
        color: FG1,
        fontWeight: 700,
        fontSize: 14.5,
        padding: "6px 12px",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        cursor: "pointer",
        transition: reducedMotion ? "none" : "transform 120ms ease, border-color 120ms ease",
        transform: grabbed && !reducedMotion ? "scale(1.05)" : "none",
      }}
    >
      {item.icon && <span aria-hidden>{item.icon}</span>}
      <span>{item.label}</span>
      {grabbed && (
        <span aria-hidden style={{ fontSize: 12 }}>
          ✊
        </span>
      )}
    </button>
  );
}

function TargetZone({
  target,
  inside,
  eligible,
  wiggling,
  reducedMotion,
  focusRing,
  countBadge,
  registerScanTarget,
  onDrop,
  onGrabItem,
  selectedId,
}: {
  target: ManipulativeTarget;
  inside: ManipulativeItem[];
  eligible: boolean;
  wiggling: boolean;
  reducedMotion: boolean;
  focusRing: string;
  countBadge: (n: number) => string;
  registerScanTarget?: RegisterScanTarget;
  onDrop: () => void;
  onGrabItem: (id: string) => void;
  selectedId: string | null;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: `manipulative:target:${target.id}`,
    label: target.label,
    activate: onDrop,
  });
  const count = inside.length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button
        ref={scanRef as (n: HTMLButtonElement | null) => void}
        type="button"
        className={focusRing}
        data-target-state={count > 0 ? "counted" : eligible ? "eligible" : "idle"}
        data-eligible={eligible || undefined}
        aria-label={`${target.label}. ${countBadge(count)}${eligible ? ". Can take the piece you picked up." : ""}`}
        onClick={onDrop}
        onDragOver={(e) => {
          if (eligible) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          onDrop();
        }}
        style={{
          minHeight: HIT_TARGET,
          minWidth: 112,
          borderRadius: 16,
          border: eligible ? `3px solid ${ACCENT}` : `2px dashed ${BORDER}`,
          background: BG_SOFT,
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          cursor: "pointer",
          transition: reducedMotion ? "none" : "transform 120ms ease, border-color 120ms ease",
          transform: eligible && !reducedMotion ? "scale(1.03)" : "none",
          animation: wiggling && !reducedMotion ? "aivo-lui-wiggle 300ms ease" : "none",
        }}
      >
        <span style={{ fontWeight: 800, fontSize: 14.5, color: FG1 }}>{target.label}</span>
        {/* Counting badge: number + words, never color-coded quantity. */}
        <span
          data-count-badge
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontWeight: 800,
            fontSize: 13,
            color: FG2,
            border: `2px solid ${BORDER}`,
            borderRadius: 999,
            padding: "2px 10px",
            background: "var(--aivo-bg, #FFFFFF)",
          }}
        >
          {countBadge(count)}
        </span>
        {eligible && (
          <span data-eligible-hint style={{ fontWeight: 700, fontSize: 12, color: FG2 }}>
            <span aria-hidden>⭕</span> Fits here
          </span>
        )}
      </button>
      {/* Settled objects remain tappable so they can be grabbed back. */}
      {count > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {inside.map((i) => (
            <ObjectChip
              key={i.id}
              item={i}
              state={selectedId === i.id ? "grabbed" : "settled"}
              focusRing={focusRing}
              reducedMotion={reducedMotion}
              registerScanTarget={registerScanTarget}
              onGrab={onGrabItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TrayZone({
  label,
  hint,
  items,
  selectedId,
  lastReturned,
  focusRing,
  reducedMotion,
  registerScanTarget,
  onGrabItem,
  onDropBack,
}: {
  label: string;
  hint: string;
  items: ManipulativeItem[];
  selectedId: string | null;
  lastReturned: string | null;
  focusRing: string;
  reducedMotion: boolean;
  registerScanTarget?: RegisterScanTarget;
  onGrabItem: (id: string) => void;
  onDropBack: () => void;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: "manipulative:tray",
    label,
    activate: onDropBack,
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button
        ref={scanRef as (n: HTMLButtonElement | null) => void}
        type="button"
        className={focusRing}
        data-tray
        aria-label={label}
        onClick={onDropBack}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onDropBack();
        }}
        style={{
          minHeight: HIT_TARGET,
          borderRadius: 16,
          border: `2px solid ${BORDER}`,
          background: "var(--aivo-bg, #FFFFFF)",
          padding: "10px 12px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span style={{ fontWeight: 800, fontSize: 13.5, color: FG1 }}>{label}</span>
      </button>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {items.map((i) => (
          <ObjectChip
            key={i.id}
            item={i}
            state={selectedId === i.id ? "grabbed" : lastReturned === i.id ? "returned" : "resting"}
            focusRing={focusRing}
            reducedMotion={reducedMotion}
            registerScanTarget={registerScanTarget}
            onGrab={onGrabItem}
          />
        ))}
      </div>
      <p style={hintText}>{hint}</p>
    </div>
  );
}
