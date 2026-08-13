"use client";

/**
 * EvidenceBoard — claim / evidence / reasoning slots with source cards.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 4 (evidence board):
 * - Every slot says WHAT IT ACCEPTS in visible words (kind label + hint).
 * - Every card cites its source + version visibly, always — citation is not
 *   an on-hover nicety.
 * - Cards go into slots by select-then-place (shared core): pick a card,
 *   pick a slot. A kind mismatch is a soft coach message, never red.
 * - Comparison renders as a real <table> with a caption and headers — never
 *   color-alone encoding.
 * - Slotting is CONTROLLED (`slotted` in, `onSlottedChange` out).
 * - States: empty → collecting → slotted (all filled); `data-compared` when
 *   the comparison table is up, `data-cited` when the sources recap is open.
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
  BG_SOFT,
  BORDER,
  FG1,
  FG2,
  FG3,
  HIT_TARGET,
  bodyText,
  hintText,
  quietButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export interface EvidenceCardDef {
  id: string;
  text: string;
  /** Visible citation: where this came from. */
  source: string;
  /** Visible citation: which version/edition/date. */
  sourceVersion: string;
  /** What kind of thing this card is; "any" fits every slot. */
  kind: string;
}

export interface EvidenceSlotDef {
  id: string;
  /** The kind this slot takes (matched against card.kind). */
  kind: string;
  /** Visible slot title, e.g. "My claim". */
  label: string;
  /** Visible words for what it accepts, e.g. "Takes: one claim card". */
  acceptsHint: string;
}

export interface EvidenceComparison {
  caption: string;
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
}

export interface EvidenceBoardLabels {
  surface: string;
  cardsTray: string;
  hint: string;
  sourcePrefix: string;
  showSources: string;
  hideSources: string;
  sourcesTitle: string;
  emptySlot: string;
  removeFromSlot: string;
  coachKindMismatch: string;
  announceGrabbed: (cardText: string) => string;
  announceSlotted: (cardText: string, slotLabel: string) => string;
  announceRemoved: (cardText: string) => string;
}

const DEFAULT_LABELS: EvidenceBoardLabels = {
  surface: "Evidence board",
  cardsTray: "Cards to use",
  hint: "Tap a card, then tap the slot where it belongs.",
  sourcePrefix: "Source:",
  showSources: "Show my sources",
  hideSources: "Hide my sources",
  sourcesTitle: "My sources",
  emptySlot: "Empty",
  removeFromSlot: "Take it out",
  coachKindMismatch: "That slot takes a different kind of card — check its label.",
  announceGrabbed: (t) => `Card picked up: ${t}`,
  announceSlotted: (t, s) => `${t} placed in ${s}.`,
  announceRemoved: (t) => `${t} is back with the cards.`,
};

export interface EvidenceBoardProps {
  cards: EvidenceCardDef[];
  slots: EvidenceSlotDef[];
  /** Controlled slotting: slotId → cardId (or null = empty). */
  slotted: Record<string, string | null>;
  onSlottedChange: (next: Record<string, string | null>) => void;
  /** Rendered as a real table when present (the "compared" state). */
  comparison?: EvidenceComparison;
  labels?: Partial<EvidenceBoardLabels>;
  registerScanTarget?: RegisterScanTarget;
  reducedMotion?: boolean;
  unavailable?: UnavailableCardProps;
  className?: string;
  style?: React.CSSProperties;
}

export function EvidenceBoard({
  cards,
  slots,
  slotted,
  onSlottedChange,
  comparison,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  className,
  style,
}: EvidenceBoardProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();
  const [coachMessage, setCoachMessage] = React.useState<string | null>(null);
  const [showSources, setShowSources] = React.useState(false);

  const cardById = React.useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const slotById = React.useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots]);
  const slottedRef = React.useRef(slotted);
  slottedRef.current = slotted;

  const stp = useSelectThenPlace((cardId, slotId) => {
    const card = cardById.get(cardId);
    const slot = slotById.get(slotId);
    if (!card || !slot) return;
    if (card.kind !== "any" && card.kind !== slot.kind) {
      setCoachMessage(labels.coachKindMismatch);
      announce(labels.coachKindMismatch);
      return;
    }
    // Displace: the slot's previous card returns to the tray; the placed
    // card leaves any slot it was in.
    const next: Record<string, string | null> = { ...slottedRef.current };
    for (const sId of Object.keys(next)) {
      if (next[sId] === cardId) next[sId] = null;
    }
    next[slotId] = cardId;
    onSlottedChange(next);
    setCoachMessage(null);
    announce(labels.announceSlotted(card.text, slot.label));
  });

  const grab = (cardId: string) => {
    const card = cardById.get(cardId);
    if (!card) return;
    const wasSelected = stp.selectedId === cardId;
    stp.select(cardId);
    if (!wasSelected) announce(labels.announceGrabbed(card.text));
  };

  const removeFromSlot = (slotId: string) => {
    const cardId = slottedRef.current[slotId];
    const card = cardId ? cardById.get(cardId) : null;
    onSlottedChange({ ...slottedRef.current, [slotId]: null });
    if (card) announce(labels.announceRemoved(card.text));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && stp.isSelecting) {
      stp.cancel();
      e.preventDefault();
    }
  };

  if (unavailable) {
    return <UnavailableCard {...unavailable} />;
  }

  const filledCount = slots.filter((s) => slotted[s.id]).length;
  const state =
    filledCount === 0 && !stp.isSelecting
      ? "empty"
      : filledCount < slots.length
        ? "collecting"
        : "slotted";
  const trayCards = cards.filter((c) => !Object.values(slotted).includes(c.id));

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={state}
      data-compared={comparison ? "true" : undefined}
      data-cited={showSources ? "true" : undefined}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
      onKeyDown={onKeyDown}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      {/* Slots */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {slots.map((slot) => {
          const cardId = slotted[slot.id];
          const card = cardId ? cardById.get(cardId) : null;
          const eligible =
            stp.isSelecting &&
            (() => {
              const sel = cardById.get(stp.selectedId as string);
              return !!sel && (sel.kind === "any" || sel.kind === slot.kind);
            })();
          return (
            <SlotBox
              key={slot.id}
              slot={slot}
              card={card ?? null}
              eligible={eligible}
              labels={labels}
              focusRing={focusRing}
              reducedMotion={reducedMotion}
              registerScanTarget={registerScanTarget}
              onPlace={() => stp.place(slot.id)}
              onRemove={() => removeFromSlot(slot.id)}
            />
          );
        })}
      </div>

      {coachMessage && (
        <p data-coach-message style={{ ...bodyText, color: FG2 }}>
          <span aria-hidden>💬</span> {coachMessage}
        </p>
      )}

      {/* Card tray */}
      <div>
        <p style={{ ...bodyText, marginBottom: 6 }}>{labels.cardsTray}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {trayCards.map((card) => (
            <SourceCard
              key={card.id}
              card={card}
              grabbed={stp.selectedId === card.id}
              labels={labels}
              focusRing={focusRing}
              reducedMotion={reducedMotion}
              registerScanTarget={registerScanTarget}
              onGrab={grab}
            />
          ))}
        </div>
        <p style={hintText}>{labels.hint}</p>
      </div>

      {/* Comparison — a real table, never color-alone. */}
      {comparison && (
        <div style={{ overflowX: "auto" }}>
          <table
            data-comparison
            style={{ borderCollapse: "collapse", width: "100%", fontSize: 14, color: FG1 }}
          >
            <caption style={{ ...bodyText, textAlign: "left", paddingBottom: 6 }}>
              {comparison.caption}
            </caption>
            <thead>
              <tr>
                <th scope="col" style={thTd}>
                  {""}
                </th>
                {comparison.columns.map((c) => (
                  <th key={c} scope="col" style={{ ...thTd, fontWeight: 800 }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" style={{ ...thTd, fontWeight: 800, textAlign: "left" }}>
                    {row.label}
                  </th>
                  {row.cells.map((cell, i) => (
                    <td key={i} style={thTd}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Cited state: explicit sources recap. */}
      <SourcesToggle
        show={showSources}
        onToggle={() => setShowSources((s) => !s)}
        labels={labels}
        focusRing={focusRing}
        registerScanTarget={registerScanTarget}
      />
      {showSources && (
        <div data-sources-recap>
          <p style={{ ...bodyText, marginBottom: 4 }}>{labels.sourcesTitle}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {slots.map((slot) => {
              const card = slotted[slot.id] ? cardById.get(slotted[slot.id] as string) : null;
              if (!card) return null;
              return (
                <li key={slot.id} style={{ ...hintText, color: FG2 }}>
                  {slot.label}: {card.source} · {card.sourceVersion}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

const thTd: React.CSSProperties = {
  border: `1px solid ${BORDER}`,
  padding: "8px 10px",
  textAlign: "center",
};

function SourceCard({
  card,
  grabbed,
  labels,
  focusRing,
  reducedMotion,
  registerScanTarget,
  onGrab,
}: {
  card: EvidenceCardDef;
  grabbed: boolean;
  labels: EvidenceBoardLabels;
  focusRing: string;
  reducedMotion: boolean;
  registerScanTarget?: RegisterScanTarget;
  onGrab: (id: string) => void;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: `evidence:card:${card.id}`,
    label: card.text,
    activate: () => onGrab(card.id),
  });
  return (
    <button
      ref={scanRef as (n: HTMLButtonElement | null) => void}
      type="button"
      className={focusRing}
      aria-pressed={grabbed}
      data-evidence-card={card.id}
      onClick={() => onGrab(card.id)}
      style={{
        minHeight: HIT_TARGET,
        maxWidth: 260,
        borderRadius: 14,
        border: `2px solid ${grabbed ? ACCENT : BORDER}`,
        background: grabbed ? "var(--aivo-primary-soft, #F3EEFD)" : "var(--aivo-bg, #FFFFFF)",
        padding: "10px 12px",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 4,
        cursor: "pointer",
        textAlign: "left",
        transition: reducedMotion ? "none" : "transform 120ms ease, border-color 120ms ease",
        transform: grabbed && !reducedMotion ? "scale(1.03)" : "none",
      }}
    >
      <span style={{ fontWeight: 700, fontSize: 14, color: FG1 }}>{card.text}</span>
      {/* Citation is ALWAYS visible: source + version. */}
      <span data-citation style={{ fontWeight: 600, fontSize: 12, color: FG3 }}>
        {labels.sourcePrefix} {card.source} · {card.sourceVersion}
      </span>
      <span style={{ fontWeight: 700, fontSize: 11.5, color: FG3, textTransform: "uppercase" }}>
        {card.kind}
      </span>
    </button>
  );
}

function SlotBox({
  slot,
  card,
  eligible,
  labels,
  focusRing,
  reducedMotion,
  registerScanTarget,
  onPlace,
  onRemove,
}: {
  slot: EvidenceSlotDef;
  card: EvidenceCardDef | null;
  eligible: boolean;
  labels: EvidenceBoardLabels;
  focusRing: string;
  reducedMotion: boolean;
  registerScanTarget?: RegisterScanTarget;
  onPlace: () => void;
  onRemove: () => void;
}) {
  const scanSlot = useScanTarget(registerScanTarget, {
    id: `evidence:slot:${slot.id}`,
    label: `${slot.label}. ${slot.acceptsHint}`,
    activate: onPlace,
  });
  const scanRemove = useScanTarget(
    registerScanTarget,
    {
      id: `evidence:slot:${slot.id}:remove`,
      label: `${labels.removeFromSlot} — ${slot.label}`,
      activate: onRemove,
    },
    card != null,
  );
  return (
    <div
      data-evidence-slot={slot.id}
      data-slot-state={card ? "filled" : eligible ? "eligible" : "empty"}
      style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 180 }}
    >
      <button
        ref={scanSlot as (n: HTMLButtonElement | null) => void}
        type="button"
        className={focusRing}
        onClick={onPlace}
        aria-label={`${slot.label}. ${slot.acceptsHint}${card ? `. Holding: ${card.text}` : `. ${labels.emptySlot}`}`}
        style={{
          minHeight: HIT_TARGET,
          borderRadius: 16,
          border: eligible ? `3px solid ${ACCENT}` : `2px dashed ${BORDER}`,
          background: BG_SOFT,
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 4,
          cursor: "pointer",
          textAlign: "left",
          transition: reducedMotion ? "none" : "border-color 120ms ease, transform 120ms ease",
          transform: eligible && !reducedMotion ? "scale(1.02)" : "none",
        }}
      >
        <span style={{ fontWeight: 800, fontSize: 14, color: FG1 }}>{slot.label}</span>
        {/* What the slot accepts — visible words, always. */}
        <span data-accepts-hint style={{ fontWeight: 600, fontSize: 12, color: FG3 }}>
          {slot.acceptsHint}
        </span>
        {card ? (
          <span style={{ fontWeight: 700, fontSize: 13, color: FG2 }}>
            {card.text}
            <span data-citation style={{ display: "block", fontWeight: 600, fontSize: 11.5, color: FG3 }}>
              {labels.sourcePrefix} {card.source} · {card.sourceVersion}
            </span>
          </span>
        ) : (
          <span style={{ fontWeight: 600, fontSize: 12.5, color: FG3 }}>
            {labels.emptySlot}
            {eligible && (
              <span data-eligible-hint>
                {" "}
                · <span aria-hidden>⭕</span> Fits here
              </span>
            )}
          </span>
        )}
      </button>
      {card && (
        <button
          ref={scanRemove as (n: HTMLButtonElement | null) => void}
          type="button"
          className={focusRing}
          onClick={onRemove}
          style={{ ...quietButton(), fontSize: 13, alignSelf: "flex-start" }}
        >
          {labels.removeFromSlot}
        </button>
      )}
    </div>
  );
}

function SourcesToggle({
  show,
  onToggle,
  labels,
  focusRing,
  registerScanTarget,
}: {
  show: boolean;
  onToggle: () => void;
  labels: EvidenceBoardLabels;
  focusRing: string;
  registerScanTarget?: RegisterScanTarget;
}) {
  const scanRef = useScanTarget(registerScanTarget, {
    id: "evidence:sources-toggle",
    label: show ? labels.hideSources : labels.showSources,
    activate: onToggle,
  });
  return (
    <button
      ref={scanRef as (n: HTMLButtonElement | null) => void}
      type="button"
      className={focusRing}
      aria-expanded={show}
      onClick={onToggle}
      style={{ ...quietButton(), alignSelf: "flex-start" }}
    >
      {show ? labels.hideSources : labels.showSources}
    </button>
  );
}
