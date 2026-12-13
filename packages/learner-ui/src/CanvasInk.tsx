"use client";

/**
 * CanvasInk — the freeform work area domain surface.
 *
 * Design: AIVO Design Program Spec 3 §1, pattern 1 (canvas + ink):
 * - Tools: pen in 2 colors, eraser, answer-box tool, undo, optional save.
 * - NEVER drag-only: a tap places a dot; the keyboard moves a visible cursor
 *   (arrow keys) and Enter/Space places / erases / boxes at the cursor — full
 *   parity with dragging a stroke.
 * - Undo is always reachable (always rendered; disabled only when the canvas
 *   is truly empty, because a control that affects nothing must not exist).
 * - Canvas contents survive external re-renders: the strokes model is fully
 *   CONTROLLED (`value` in, `onChange` out) — the component owns no ink.
 * - "Saved" is parent-confirmed only: the chip renders when the caller says
 *   the work actually persisted, never because the button was pressed.
 * - States: empty → drawing → answer-boxed → saved (data-state on the root).
 * - Every control registers with the switch-scan seam (`registerScanTarget`),
 *   including the canvas itself (scan-activate places at the cursor).
 * - Reduced motion (OS ∪ profile flag) turns off tool transitions and the
 *   cursor pulse.
 * - `unavailable` composes the truthful UnavailableCard instead of a canvas
 *   that would not work.
 */
import * as React from "react";
import { AnnounceOnce } from "./AnnounceOnce.js";
import { UnavailableCard, type UnavailableCardProps } from "./UnavailableCard.js";
import { useReducedMotion } from "./useReducedMotion.js";
import { useScanTarget, type RegisterScanTarget } from "./scanTarget.js";
import { useAnnouncer } from "./internal/useAnnouncer.js";
import {
  ACCENT,
  BG_SOFT,
  BORDER,
  FG2,
  FG3,
  HIT_TARGET,
  hintText,
  quietButton,
  surfaceCard,
  useLearnerUiBaseStyle,
} from "./internal/styles.js";

export type InkColor = "primary" | "secondary";
export type InkPointerType = "touch" | "pen" | "mouse";

export interface InkPoint {
  x: number;
  y: number;
  /** Milliseconds since stroke start (matches ScratchPadPoint.t). */
  t?: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  pointerType?: InkPointerType;
}

export interface InkStroke {
  id: string;
  color: InkColor;
  points: InkPoint[];
}

export interface CanvasInkValue {
  strokes: InkStroke[];
  /** Center of the placed answer box, or null when none is placed. */
  answerBox: InkPoint | null;
}

export type CanvasInkState = "empty" | "drawing" | "answer-boxed" | "saved";

export type CanvasInkTool = "pen-primary" | "pen-secondary" | "eraser" | "answer-box";

export interface CanvasInkLabels {
  surface: string;
  penPrimary: string;
  penSecondary: string;
  eraser: string;
  answerBoxTool: string;
  undo: string;
  save: string;
  savedChip: string;
  emptyHint: string;
  keyboardHint: string;
  answerBoxCaption: string;
  announceMarkPlaced: string;
  announceErased: string;
  announceNothingToErase: string;
  announceAnswerBoxPlaced: string;
  announceUndo: string;
  announceSaved: string;
}

const DEFAULT_LABELS: CanvasInkLabels = {
  surface: "Drawing space",
  penPrimary: "Purple pen",
  penSecondary: "Teal pen",
  eraser: "Eraser",
  answerBoxTool: "Answer box",
  undo: "Undo",
  save: "Save my work",
  savedChip: "Saved",
  emptyHint: "Tap the space or press Enter to make your first mark.",
  keyboardHint: "Arrow keys move the cursor. Enter makes a mark with the tool you picked.",
  answerBoxCaption: "My answer",
  announceMarkPlaced: "Mark placed.",
  announceErased: "Mark erased.",
  announceNothingToErase: "Nothing to erase there.",
  announceAnswerBoxPlaced: "Answer box placed.",
  announceUndo: "Undid the last change.",
  announceSaved: "Your work is saved.",
};

export interface CanvasInkProps {
  /** Controlled ink model — contents survive any external re-render. */
  value: CanvasInkValue;
  onChange: (next: CanvasInkValue) => void;
  /** True only when the caller actually persisted the work. */
  saved?: boolean;
  /** Renders a save button that asks the caller to persist. Omit for none. */
  onSaveRequest?: () => void;
  /** Drawing-space logical size (viewBox units = CSS px). */
  width?: number;
  height?: number;
  /** Real colors for the two pens. */
  penColors?: { primary?: string; secondary?: string };
  labels?: Partial<CanvasInkLabels>;
  /** Switch-scan seam — the app's AAC provider hooks every control here. */
  registerScanTarget?: RegisterScanTarget;
  /** Learner render-profile reduced-motion flag (unioned with the OS). */
  reducedMotion?: boolean;
  /** Truthful unavailable state — composes UnavailableCard, no fake canvas. */
  unavailable?: UnavailableCardProps;
  /** Optional data-testid placed on the SVG drawing canvas (e.g. "turnin-canvas"). */
  canvasTestId?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const MAX_INK_POINTS_PER_STROKE = 4000;
export const MAX_INK_STROKES_PER_PAGE = 2000;
export const INK_THIN_MIN_DISTANCE = 1.5;

const ERASE_RADIUS = 24;
const CURSOR_STEP = 10;
const ANSWER_BOX_W = 96;
const ANSWER_BOX_H = 64;

let inkIdCounter = 0;
function nextStrokeId(): string {
  inkIdCounter += 1;
  return `ink-${inkIdCounter}`;
}

function nearestStrokeId(strokes: InkStroke[], p: InkPoint): string | null {
  let best: { id: string; d: number } | null = null;
  for (const s of strokes) {
    for (const q of s.points) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= ERASE_RADIUS && (!best || d < best.d)) best = { id: s.id, d };
    }
  }
  return best?.id ?? null;
}

function normalizePointerType(raw: unknown): InkPointerType {
  return raw === "pen" || raw === "touch" || raw === "mouse" ? raw : "mouse";
}

/**
 * Drop consecutive interior points closer than `minDistance` canvas units while
 * always preserving the stroke's first and last points and capping at
 * `MAX_INK_POINTS_PER_STROKE`.
 */
export function thinInkPoints(points: InkPoint[], minDistance = INK_THIN_MIN_DISTANCE): InkPoint[] {
  if (points.length <= 2) return points;
  const minD2 = minDistance * minDistance;
  const kept: InkPoint[] = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    if (dx * dx + dy * dy >= minD2) {
      kept.push(p);
      last = p;
      if (kept.length >= MAX_INK_POINTS_PER_STROKE - 1) break;
    }
  }
  const tail = points[points.length - 1];
  if (tail !== last) kept.push(tail);
  return kept.slice(0, MAX_INK_POINTS_PER_STROKE);
}

/**
 * Map a client-space pointer coordinate into an SVG's viewBox coordinates.
 * Prefers `svg.getScreenCTM().inverse()` (which accounts for preserveAspectRatio
 * letterboxing, CSS transforms, and scroll offsets), with an exact
 * `xMidYMid meet` fallback when `getScreenCTM()` is unavailable.
 */
export function mapSvgClientPoint(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
  viewWidth: number,
  viewHeight: number,
): InkPoint {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  if (!svg) {
    return {
      x: round2(Math.max(0, Math.min(viewWidth, clientX))),
      y: round2(Math.max(0, Math.min(viewHeight, clientY))),
    };
  }
  const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
  if (ctm && typeof ctm.inverse === "function") {
    try {
      const inv = ctm.inverse();
      const x = inv.a * clientX + inv.c * clientY + inv.e;
      const y = inv.b * clientX + inv.d * clientY + inv.f;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        return {
          x: round2(Math.max(0, Math.min(viewWidth, x))),
          y: round2(Math.max(0, Math.min(viewHeight, y))),
        };
      }
    } catch {
      // Non-invertible CTM: fall through to bounding-rect meet math.
    }
  }
  const rect = svg.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return {
      x: round2(Math.max(0, Math.min(viewWidth, clientX - (rect?.left ?? 0)))),
      y: round2(Math.max(0, Math.min(viewHeight, clientY - (rect?.top ?? 0)))),
    };
  }
  const scale = Math.min(rect.width / viewWidth, rect.height / viewHeight);
  const offsetX = rect.left + (rect.width - viewWidth * scale) / 2;
  const offsetY = rect.top + (rect.height - viewHeight * scale) / 2;
  const x = (clientX - offsetX) / scale;
  const y = (clientY - offsetY) / scale;
  return {
    x: round2(Math.max(0, Math.min(viewWidth, x))),
    y: round2(Math.max(0, Math.min(viewHeight, y))),
  };
}

function nowMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export function CanvasInk({
  value,
  onChange,
  saved,
  onSaveRequest,
  width = 320,
  height = 220,
  penColors,
  labels: labelOverrides,
  registerScanTarget,
  reducedMotion: reducedMotionFlag,
  unavailable,
  canvasTestId,
  className,
  style,
}: CanvasInkProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const reducedMotion = useReducedMotion(reducedMotionFlag);
  const focusRing = useLearnerUiBaseStyle();
  const { announcement, announce } = useAnnouncer();

  const [measuredWidth, setMeasuredWidth] = React.useState<number | null>(null);
  const viewWidth = measuredWidth && measuredWidth > 0 ? measuredWidth : width;

  const [tool, setTool] = React.useState<CanvasInkTool>("pen-primary");
  const [cursor, setCursor] = React.useState<InkPoint>({
    x: Math.round(width / 2),
    y: Math.round(height / 2),
  });
  const [draft, setDraft] = React.useState<InkStroke | null>(null);
  const [lastPointerType, setLastPointerType] = React.useState<InkPointerType | null>(null);
  const draftRef = React.useRef<InkStroke | null>(null);
  const drawingRef = React.useRef(false);
  const penSeenRef = React.useRef(false);
  const erasingWithPenEndRef = React.useRef(false);
  const activePointerIdRef = React.useRef<number | null>(null);
  const activePointerTypeRef = React.useRef<InkPointerType | null>(null);
  const strokeStartRef = React.useRef<number>(0);

  // Undo history: snapshots of the value BEFORE each change this surface
  // emitted. Controlled parents that echo the value back keep this coherent.
  const historyRef = React.useRef<CanvasInkValue[]>([]);
  const valueRef = React.useRef(value);
  valueRef.current = value;

  const commit = React.useCallback(
    (next: CanvasInkValue) => {
      historyRef.current.push(valueRef.current);
      if (historyRef.current.length > 50) historyRef.current.shift();
      onChange(next);
    },
    [onChange],
  );

  const colorOf = (c: InkColor): string =>
    c === "primary"
      ? (penColors?.primary ?? "var(--aivo-primary, #7C3AED)")
      : (penColors?.secondary ?? "var(--aivo-secondary, #0D9488)");

  const eraseNearestAt = React.useCallback(
    (p: InkPoint) => {
      const v = valueRef.current;
      const hit = nearestStrokeId(v.strokes, p);
      if (hit) {
        commit({ ...v, strokes: v.strokes.filter((s) => s.id !== hit) });
        announce(labels.announceErased);
      } else {
        announce(labels.announceNothingToErase);
      }
    },
    [commit, announce, labels.announceErased, labels.announceNothingToErase],
  );

  const applyToolAt = React.useCallback(
    (p: InkPoint) => {
      const v = valueRef.current;
      if (tool === "pen-primary" || tool === "pen-secondary") {
        if (v.strokes.length >= MAX_INK_STROKES_PER_PAGE) return;
        const color: InkColor = tool === "pen-primary" ? "primary" : "secondary";
        const pt: InkPoint = {
          ...p,
          t: p.t ?? 0,
          pointerType: p.pointerType ?? "mouse",
        };
        commit({ ...v, strokes: [...v.strokes, { id: nextStrokeId(), color, points: [pt] }] });
        announce(labels.announceMarkPlaced);
      } else if (tool === "eraser") {
        eraseNearestAt(p);
      } else {
        commit({ ...v, answerBox: p });
        announce(labels.announceAnswerBoxPlaced);
      }
    },
    [tool, commit, eraseNearestAt, announce, labels.announceMarkPlaced, labels.announceAnswerBoxPlaced],
  );

  const canUndo = historyRef.current.length > 0 || value.strokes.length > 0 || value.answerBox != null;

  const undo = React.useCallback(() => {
    const prev = historyRef.current.pop();
    if (prev) {
      onChange(prev);
      announce(labels.announceUndo);
      return;
    }
    // Seeded content with no local history: peel honestly, newest first.
    const v = valueRef.current;
    if (v.answerBox != null) {
      onChange({ ...v, answerBox: null });
      announce(labels.announceUndo);
    } else if (v.strokes.length > 0) {
      onChange({ ...v, strokes: v.strokes.slice(0, -1) });
      announce(labels.announceUndo);
    }
  }, [onChange, announce, labels.announceUndo]);

  // Pointer drawing (pen tools): drag accumulates points; a plain tap is a
  // one-point stroke rendered as a dot — tap-to-place parity by construction.
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = (w: number) => {
      const rounded = Math.round(w);
      if (rounded > 0) setMeasuredWidth(rounded);
    };
    const initial = el.getBoundingClientRect?.().width ?? 0;
    if (initial > 0) sync(initial);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) sync(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pointFromRaw = (
    raw: {
      clientX: number;
      clientY: number;
      pointerType?: string;
      pressure?: number;
      tiltX?: number;
      tiltY?: number;
    },
    fallbackPointerType: InkPointerType,
    tMs: number,
  ): InkPoint => {
    const base = mapSvgClientPoint(svgRef.current, raw.clientX, raw.clientY, viewWidth, height);
    const pointerType = raw.pointerType
      ? normalizePointerType(raw.pointerType)
      : fallbackPointerType;
    const pt: InkPoint = {
      x: base.x,
      y: base.y,
      t: Math.max(0, Math.round(tMs)),
      pointerType,
    };
    if (typeof raw.pressure === "number" && Number.isFinite(raw.pressure) && raw.pressure > 0) {
      pt.pressure = Math.min(1, Math.round(raw.pressure * 1000) / 1000);
    }
    if (typeof raw.tiltX === "number" && Number.isFinite(raw.tiltX) && raw.tiltX !== 0) {
      pt.tiltX = Math.round(raw.tiltX);
    }
    if (typeof raw.tiltY === "number" && Number.isFinite(raw.tiltY) && raw.tiltY !== 0) {
      pt.tiltY = Math.round(raw.tiltY);
    }
    return pt;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const pointerType = normalizePointerType(e.pointerType);
    const pointerId = Number.isFinite(e.pointerId) ? e.pointerId : null;

    // HW-AG1-2: Once a pen pointer is seen, ignore touch for the session; a pen
    // landing during an active touch stroke pre-empts and discards the palm.
    if (pointerType === "touch" && penSeenRef.current) return;
    if (pointerType === "pen") {
      penSeenRef.current = true;
      if (drawingRef.current && activePointerTypeRef.current === "touch") {
        drawingRef.current = false;
        draftRef.current = null;
        activePointerIdRef.current = null;
        activePointerTypeRef.current = null;
        setDraft(null);
      }
    }
    if (
      drawingRef.current &&
      activePointerIdRef.current !== null &&
      pointerId !== null &&
      pointerId !== activePointerIdRef.current
    ) {
      return;
    }

    strokeStartRef.current = nowMs();
    const p = pointFromRaw(e, pointerType, 0);
    setCursor({ x: p.x, y: p.y });
    setLastPointerType(pointerType);

    const isPenEraser = pointerType === "pen" && (e.buttons & 32) !== 0;
    if (isPenEraser) {
      erasingWithPenEndRef.current = true;
      activePointerIdRef.current = pointerId;
      activePointerTypeRef.current = "pen";
      eraseNearestAt(p);
      return;
    }

    if (tool === "eraser" || tool === "answer-box") {
      applyToolAt(p);
      return;
    }
    if (valueRef.current.strokes.length >= MAX_INK_STROKES_PER_PAGE) return;
    if (typeof e.currentTarget.setPointerCapture === "function" && Number.isFinite(e.pointerId)) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events without an active browser pointer id cannot be captured.
      }
    }
    drawingRef.current = true;
    erasingWithPenEndRef.current = false;
    activePointerIdRef.current = pointerId;
    activePointerTypeRef.current = pointerType;
    const color: InkColor = tool === "pen-primary" ? "primary" : "secondary";
    const stroke: InkStroke = { id: nextStrokeId(), color, points: [p] };
    draftRef.current = stroke;
    setDraft(stroke);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (
      activePointerIdRef.current !== null &&
      Number.isFinite(e.pointerId) &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    if (erasingWithPenEndRef.current) {
      const p = pointFromRaw(e, "pen", Math.max(0, nowMs() - strokeStartRef.current));
      eraseNearestAt(p);
      return;
    }
    if (!drawingRef.current || !draftRef.current) return;
    const fallbackType = draftRef.current.points[0]?.pointerType ?? normalizePointerType(e.pointerType);
    const native = e.nativeEvent as PointerEvent | undefined;
    const coalesced =
      native && typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : null;
    const samples = coalesced && coalesced.length > 0 ? coalesced : [e];
    const elapsed = Math.max(0, nowMs() - strokeStartRef.current);
    const nextPoints = [...draftRef.current.points];
    for (const raw of samples) {
      if (nextPoints.length >= MAX_INK_POINTS_PER_STROKE) break;
      nextPoints.push(pointFromRaw(raw, fallbackType, elapsed));
    }
    const next: InkStroke = { ...draftRef.current, points: nextPoints };
    draftRef.current = next;
    setDraft(next);
  };
  const finishStroke = (e?: React.PointerEvent) => {
    if (
      e &&
      activePointerIdRef.current !== null &&
      Number.isFinite(e.pointerId) &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    if (erasingWithPenEndRef.current) {
      erasingWithPenEndRef.current = false;
      activePointerIdRef.current = null;
      activePointerTypeRef.current = null;
      return;
    }
    if (!drawingRef.current) return;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (d) {
      const thinned: InkStroke = { ...d, points: thinInkPoints(d.points) };
      const existing = valueRef.current.strokes;
      if (existing.length < MAX_INK_STROKES_PER_PAGE) {
        commit({ ...valueRef.current, strokes: [...existing, thinned] });
        announce(labels.announceMarkPlaced);
      }
    }
  };

  const onCanvasKeyDown = (e: React.KeyboardEvent) => {
    let handled = true;
    if (e.key === "ArrowLeft") setCursor((c) => ({ ...c, x: Math.max(0, c.x - CURSOR_STEP) }));
    else if (e.key === "ArrowRight") setCursor((c) => ({ ...c, x: Math.min(width, c.x + CURSOR_STEP) }));
    else if (e.key === "ArrowUp") setCursor((c) => ({ ...c, y: Math.max(0, c.y - CURSOR_STEP) }));
    else if (e.key === "ArrowDown") setCursor((c) => ({ ...c, y: Math.min(height, c.y + CURSOR_STEP) }));
    else if (e.key === "Enter" || e.key === " ") applyToolAt(cursor);
    else handled = false;
    if (handled) e.preventDefault();
  };

  // Scan seam — every interactive control, plus the canvas itself.
  const cursorRef = React.useRef(cursor);
  cursorRef.current = cursor;
  const scanCanvas = useScanTarget(registerScanTarget, {
    id: "canvas-ink:surface",
    label: labels.surface,
    activate: () => applyToolAt(cursorRef.current),
  });
  const scanPen1 = useScanTarget(registerScanTarget, {
    id: "canvas-ink:pen-primary",
    label: labels.penPrimary,
    activate: () => setTool("pen-primary"),
  });
  const scanPen2 = useScanTarget(registerScanTarget, {
    id: "canvas-ink:pen-secondary",
    label: labels.penSecondary,
    activate: () => setTool("pen-secondary"),
  });
  const scanEraser = useScanTarget(registerScanTarget, {
    id: "canvas-ink:eraser",
    label: labels.eraser,
    activate: () => setTool("eraser"),
  });
  const scanAnswerBox = useScanTarget(registerScanTarget, {
    id: "canvas-ink:answer-box",
    label: labels.answerBoxTool,
    activate: () => setTool("answer-box"),
  });
  const scanUndo = useScanTarget(registerScanTarget, { id: "canvas-ink:undo", label: labels.undo, activate: undo }, canUndo);
  const scanSave = useScanTarget(
    registerScanTarget,
    { id: "canvas-ink:save", label: labels.save, activate: () => onSaveRequest?.() },
    Boolean(onSaveRequest),
  );

  const savedAnnouncedRef = React.useRef(false);
  React.useEffect(() => {
    if (saved && !savedAnnouncedRef.current) {
      savedAnnouncedRef.current = true;
      announce(labels.announceSaved);
    }
    if (!saved) savedAnnouncedRef.current = false;
  }, [saved, announce, labels.announceSaved]);

  if (unavailable) {
    return <UnavailableCard {...unavailable} />;
  }

  const state: CanvasInkState = saved
    ? "saved"
    : value.answerBox != null
      ? "answer-boxed"
      : value.strokes.length > 0
        ? "drawing"
        : "empty";

  const toolButton = (
    ref: (n: HTMLElement | null) => void,
    id: CanvasInkTool,
    label: string,
    swatch?: string,
  ) => {
    const active = tool === id;
    return (
      <button
        ref={ref as (n: HTMLButtonElement | null) => void}
        type="button"
        className={focusRing}
        aria-pressed={active}
        onClick={() => setTool(id)}
        style={{
          ...quietButton(),
          borderColor: active ? ACCENT : undefined,
          borderWidth: 2,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          transition: reducedMotion ? "none" : "transform 120ms ease",
          transform: active && !reducedMotion ? "scale(1.04)" : "none",
        }}
      >
        {swatch && (
          <span
            aria-hidden
            style={{ width: 14, height: 14, borderRadius: 999, background: swatch, display: "inline-block" }}
          />
        )}
        {label}
        {active && (
          <span aria-hidden style={{ fontSize: 12 }}>
            ✓
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      role="group"
      aria-label={labels.surface}
      data-state={state}
      data-reduced-motion={reducedMotion || undefined}
      className={className}
      style={{ ...surfaceCard, ...style }}
    >
      {announcement && <AnnounceOnce message={announcement.text} announceKey={announcement.key} />}

      <div role="toolbar" aria-label={labels.surface} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {toolButton(scanPen1, "pen-primary", labels.penPrimary, colorOf("primary"))}
        {toolButton(scanPen2, "pen-secondary", labels.penSecondary, colorOf("secondary"))}
        {toolButton(scanEraser, "eraser", labels.eraser)}
        {toolButton(scanAnswerBox, "answer-box", labels.answerBoxTool)}
        {/* Undo — ALWAYS rendered; disabled only when there is truly nothing. */}
        <button
          ref={scanUndo as (n: HTMLButtonElement | null) => void}
          type="button"
          className={focusRing}
          onClick={undo}
          disabled={!canUndo}
          style={{ ...quietButton(), opacity: canUndo ? 1 : 0.5 }}
        >
          ↩ {labels.undo}
        </button>
      </div>

      <div
        ref={scanCanvas}
        role="application"
        aria-label={`${labels.surface}. ${labels.keyboardHint}`}
        tabIndex={0}
        className={focusRing}
        onKeyDown={onCanvasKeyDown}
        style={{
          borderRadius: 16,
          border: `2px dashed ${BORDER}`,
          background: BG_SOFT,
          touchAction: "none",
          overflow: "hidden",
        }}
      >
        <svg
          ref={svgRef}
          data-testid={canvasTestId}
          data-stroke-count={value.strokes.length}
          data-last-pointer-type={lastPointerType ?? undefined}
          viewBox={`0 0 ${viewWidth} ${height}`}
          width="100%"
          height={height}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
          aria-hidden
        >
          {[...value.strokes, ...(draft ? [draft] : [])].map((s) =>
            s.points.length === 1 ? (
              <circle key={s.id} cx={s.points[0].x} cy={s.points[0].y} r={4} fill={colorOf(s.color)} data-ink-stroke={s.id} />
            ) : (
              <polyline
                key={s.id}
                points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke={colorOf(s.color)}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-ink-stroke={s.id}
              />
            ),
          )}
          {value.answerBox && (
            <g data-answer-box>
              <rect
                x={value.answerBox.x - ANSWER_BOX_W / 2}
                y={value.answerBox.y - ANSWER_BOX_H / 2}
                width={ANSWER_BOX_W}
                height={ANSWER_BOX_H}
                rx={10}
                fill="none"
                stroke={ACCENT}
                strokeWidth={3}
                strokeDasharray="6 4"
              />
              <text
                x={value.answerBox.x}
                y={value.answerBox.y - ANSWER_BOX_H / 2 - 6}
                textAnchor="middle"
                fontSize={12}
                fontWeight={700}
                fill={FG2}
              >
                {labels.answerBoxCaption}
              </text>
            </g>
          )}
          {/* Keyboard cursor — visible crosshair; pulses only with motion on. */}
          <g
            data-ink-cursor
            style={reducedMotion ? undefined : { animation: "aivo-lui-pulse 1.6s ease-in-out infinite" }}
          >
            <line x1={cursor.x - 7} y1={cursor.y} x2={cursor.x + 7} y2={cursor.y} stroke={FG3} strokeWidth={2} />
            <line x1={cursor.x} y1={cursor.y - 7} x2={cursor.x} y2={cursor.y + 7} stroke={FG3} strokeWidth={2} />
          </g>
        </svg>
      </div>

      {state === "empty" && <p style={hintText}>{labels.emptyHint}</p>}

      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: onSaveRequest || saved ? HIT_TARGET : undefined }}>
        {onSaveRequest && !saved && (
          <button
            ref={scanSave as (n: HTMLButtonElement | null) => void}
            type="button"
            className={focusRing}
            onClick={onSaveRequest}
            style={{ ...quietButton(), borderColor: ACCENT, color: FG2 }}
          >
            {labels.save}
          </button>
        )}
        {saved && (
          <span
            data-saved-chip
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontWeight: 700,
              fontSize: 14,
              color: FG2,
              border: `2px solid ${BORDER}`,
              borderRadius: 999,
              padding: "8px 14px",
            }}
          >
            <span aria-hidden>✓</span>
            {labels.savedChip}
          </span>
        )}
      </div>
    </div>
  );
}
