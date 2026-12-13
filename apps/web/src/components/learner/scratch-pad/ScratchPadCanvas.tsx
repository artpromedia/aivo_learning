"use client";

/**
 * ScratchPadCanvas — the production learner ink surface.
 *
 * Pointer Events (finger / stylus / Apple Pencil / S Pen / mouse / trackpad)
 * with pressure + tilt capture, palm rejection, template guides, undo/redo,
 * confirmed clear, offline-tolerant idempotent autosave, and non-canvas
 * alternatives (typed text, tap-to-place labels) so learners who cannot draw
 * directly always have an equivalent path. State lives in the shared
 * @aivo/scratch-pad reducer so web and mobile behave identically; autosave
 * deltas replay safely against the server's (session,page,seq) ledger.
 *
 * Adaptation (guide size, stroke width, tool count, RTL, left-handed layout,
 * reduced motion, high contrast) comes resolved from the server — plan tier
 * is never an input.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Undo2,
  Redo2,
  Trash2,
  Keyboard,
  Send,
  Tag,
  Eraser,
  Highlighter,
  PenLine,
  Pencil,
  type LucideIcon,
} from "lucide-react";
import {
  canvasReducer,
  initialCanvasState,
  canUndo,
  canRedo,
  buildAutosavePayload,
  initialAutosaveCursor,
  describeSnapshot,
  computeStrokeStats,
  createPenPalmArbiter,
  type AutosaveCursor,
  type CanvasState,
  type ScratchPadAdaptation,
  type ScratchPadAutosavePayload,
  type ScratchPadCanvasSnapshot,
  type ScratchPadPoint,
  type ScratchPadStroke,
  type ScratchPadStrokeTool,
  type ScratchPadTemplate,
  type ScratchPadToolId,
} from "@aivo/scratch-pad";
import { cn } from "@/lib/cn";

export const CANVAS_W = 800;
export const CANVAS_H = 500;

const COLORS = ["#1f2937", "#7C3AED", "#2563EB", "#059669", "#D97706", "#DC2626"];
const TOOL_ICONS: Partial<Record<ScratchPadToolId, LucideIcon>> = {
  pen: PenLine,
  pencil: Pencil,
  marker: Highlighter,
  highlighter: Highlighter,
  eraser: Eraser,
};
const WIDTHS: Array<{ key: "s" | "m" | "l"; value: number }> = [
  { key: "s", value: 3 },
  { key: "m", value: 5 },
  { key: "l", value: 8 },
];

const STROKE_TOOL_IDS: ScratchPadToolId[] = ["pen", "pencil", "marker", "highlighter", "eraser"];

export interface ScratchPadCanvasProps {
  sessionId: string;
  pageId: string;
  template: ScratchPadTemplate;
  adaptation: Partial<ScratchPadAdaptation> & { visibleTools?: ScratchPadToolId[] };
  /** Non-canvas label bank for tap-to-place (labeling/map/diagram modes). */
  labelBank?: string[];
  /** Ghost glyph for handwriting practice (number/letter formation). */
  traceGlyph?: string;
  disabled?: boolean;
  initialSnapshot?: ScratchPadCanvasSnapshot;
  onAutosave: (payload: ScratchPadAutosavePayload) => Promise<boolean>;
  onSubmit: (snapshot: ScratchPadCanvasSnapshot, stats: { strokeCount: number; objectCount: number; durationMs: number }) => void;
  submitLabel?: string;
}

type SaveState = "idle" | "saving" | "saved" | "retrying";

export function ScratchPadCanvas(props: ScratchPadCanvasProps) {
  const t = useTranslations("learner.scratchPad");
  const adaptation = props.adaptation ?? {};
  const strokeWidth = adaptation.strokeWidth ?? 4;
  const [state, dispatch] = React.useReducer(
    canvasReducer,
    undefined,
    () => {
      const initial = initialCanvasState({ width: strokeWidth });
      if (props.initialSnapshot) {
        return canvasReducer(initial, { type: "restore", snapshot: props.initialSnapshot });
      }
      return initial;
    },
  );
  const [liveStroke, setLiveStroke] = React.useState<ScratchPadStroke | null>(null);
  const [lastPointerType, setLastPointerType] = React.useState<ScratchPadPoint["pointerType"] | null>(null);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [typeOpen, setTypeOpen] = React.useState(false);
  const [typedText, setTypedText] = React.useState("");
  const [pendingLabel, setPendingLabel] = React.useState<string | null>(null);
  const [selectedObjectId, setSelectedObjectId] = React.useState<string | null>(null);
  const [announce, setAnnounce] = React.useState("");

  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const liveStrokeRef = React.useRef<ScratchPadStroke | null>(null);
  const arbiterRef = React.useRef<ReturnType<typeof createPenPalmArbiter> | null>(null);
  if (!arbiterRef.current) arbiterRef.current = createPenPalmArbiter();
  const strokeStart = React.useRef<number>(0);
  const pointsRef = React.useRef<ScratchPadPoint[]>([]);
  const cursorRef = React.useRef<AutosaveCursor>(initialAutosaveCursor());
  const pendingPayload = React.useRef<ScratchPadAutosavePayload | null>(null);
  const stateRef = React.useRef<CanvasState>(state);
  stateRef.current = state;

  const rtl = adaptation.rtl === true;
  const reducedMotion = adaptation.reducedMotion === true;
  const highContrast = adaptation.highContrast === true;
  const leftHanded = adaptation.leftHandedLayout === true;
  const touchTarget = Math.max(44, adaptation.touchTargetPx ?? 44);
  const visibleTools: ScratchPadToolId[] =
    adaptation.visibleTools && adaptation.visibleTools.length > 0
      ? adaptation.visibleTools
      : ["pencil", "pen", "eraser", "undo", "redo", "clear"];
  const strokeTools = visibleTools.filter((tool) => STROKE_TOOL_IDS.includes(tool));
  const canPlaceLabels = Boolean(props.labelBank?.length) || visibleTools.includes("text_label");

  /* ---------------- autosave ---------------- */
  const flush = React.useCallback(async () => {
    if (pendingPayload.current) {
      setSaveState("saving");
      const ok = await props.onAutosave(pendingPayload.current);
      if (!ok) {
        setSaveState("retrying");
        return;
      }
      pendingPayload.current = null;
      setSaveState("saved");
    }
    const { payload, nextCursor, clean } = buildAutosavePayload({
      sessionId: props.sessionId,
      pageId: props.pageId,
      state: stateRef.current,
      cursor: cursorRef.current,
      clientClock: new Date().toISOString(),
    });
    if (clean || !payload) return;
    // Commit the cursor now; the payload retries with the SAME seq until the
    // server accepts it (idempotent ledger), so nothing is lost offline.
    cursorRef.current = nextCursor;
    pendingPayload.current = payload;
    dispatch({ type: "autosave_flushed" });
    setSaveState("saving");
    const ok = await props.onAutosave(payload);
    if (!ok) {
      setSaveState("retrying");
      return;
    }
    pendingPayload.current = null;
    setSaveState("saved");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.sessionId, props.pageId, props.onAutosave]);

  React.useEffect(() => {
    const interval = window.setInterval(() => {
      void flush();
    }, adaptation.autosaveIntervalMs ?? 4000);
    return () => window.clearInterval(interval);
  }, [flush, adaptation.autosaveIntervalMs]);

  /* ---------------- pointer handling ---------------- */
  function canvasPoint(event: React.PointerEvent<SVGSVGElement>): { x: number; y: number } {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  function pointerMeta(event: React.PointerEvent<SVGSVGElement>) {
    const raw = event.nativeEvent as unknown as {
      pointerId?: number;
      pointerType?: string;
      buttons?: number;
      pressure?: number;
      tiltX?: number;
      tiltY?: number;
    };
    const pointerId = Number.isFinite(event.pointerId)
      ? event.pointerId
      : Number.isFinite(raw?.pointerId)
        ? raw.pointerId!
        : 1;
    const rawType = event.pointerType || raw?.pointerType;
    const pointerType = (["touch", "pen", "mouse"].includes(String(rawType))
      ? rawType
      : "mouse") as ScratchPadPoint["pointerType"];
    const buttons = Number.isFinite(event.buttons) ? event.buttons : (raw?.buttons ?? 0);
    const pressure = Number.isFinite(event.pressure) && event.pressure > 0
      ? event.pressure
      : (raw?.pressure ?? 0);
    const tiltX = Number.isFinite(event.tiltX) && event.tiltX !== 0 ? event.tiltX : (raw?.tiltX ?? 0);
    const tiltY = Number.isFinite(event.tiltY) && event.tiltY !== 0 ? event.tiltY : (raw?.tiltY ?? 0);
    return { pointerId, pointerType, buttons, pressure, tiltX, tiltY };
  }

  function toPoint(event: React.PointerEvent<SVGSVGElement>): ScratchPadPoint {
    const { x, y } = canvasPoint(event);
    const meta = pointerMeta(event);
    return {
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      t: Math.round(performance.now() - strokeStart.current),
      pressure: meta.pressure > 0 ? Math.round(meta.pressure * 1000) / 1000 : undefined,
      tiltX: meta.tiltX || undefined,
      tiltY: meta.tiltY || undefined,
      pointerType: meta.pointerType,
    };
  }

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (props.disabled) return;
    const meta = pointerMeta(event);
    if (pendingLabel) {
      if (meta.pointerType === "touch" && arbiterRef.current!.isPenLocked()) return;
      const { x, y } = canvasPoint(event);
      placeLabel(pendingLabel, x, y);
      setPendingLabel(null);
      return;
    }

    const decision = arbiterRef.current!.begin(meta.pointerId, meta.pointerType);
    if (!decision.accept) return;
    if (decision.preemptedTouch) {
      liveStrokeRef.current = null;
      pointsRef.current = [];
      setLiveStroke(null);
    }

    const isPenEraser = meta.pointerType === "pen" && (meta.buttons & 32) !== 0;
    const activeTool: ScratchPadStrokeTool = isPenEraser ? "eraser" : stateRef.current.tool.strokeTool;
    if (!isPenEraser && !strokeTools.includes(activeTool)) {
      arbiterRef.current!.end(meta.pointerId);
      return;
    }

    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(meta.pointerId);
      } catch {
        // Synthetic events without an active browser pointer id cannot be captured.
      }
    }
    strokeStart.current = performance.now();
    const first = toPoint(event);
    setLastPointerType(first.pointerType);
    pointsRef.current = [first];
    const stroke: ScratchPadStroke = {
      id: crypto.randomUUID(),
      tool: activeTool,
      color: activeTool === "eraser" ? "#ffffff" : stateRef.current.tool.color,
      width: stateRef.current.tool.width,
      points: [first],
      createdAt: new Date().toISOString(),
    };
    liveStrokeRef.current = stroke;
    setLiveStroke(stroke);
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const active = liveStrokeRef.current;
    const meta = pointerMeta(event);
    if (!arbiterRef.current!.owns(meta.pointerId) || !active) return;
    const events =
      typeof event.nativeEvent.getCoalescedEvents === "function"
        ? event.nativeEvent.getCoalescedEvents()
        : [event.nativeEvent];
    const rect = event.currentTarget.getBoundingClientRect();
    for (const raw of events) {
      const p = (raw as unknown as { pressure?: number }).pressure ?? meta.pressure;
      const tx = (raw as unknown as { tiltX?: number }).tiltX ?? meta.tiltX;
      const ty = (raw as unknown as { tiltY?: number }).tiltY ?? meta.tiltY;
      pointsRef.current.push({
        x: Math.round(((raw.clientX - rect.left) / rect.width) * CANVAS_W * 100) / 100,
        y: Math.round(((raw.clientY - rect.top) / rect.height) * CANVAS_H * 100) / 100,
        t: Math.round(performance.now() - strokeStart.current),
        pressure: p > 0 ? Math.round(p * 1000) / 1000 : undefined,
        tiltX: tx || undefined,
        tiltY: ty || undefined,
        pointerType: active.points[0].pointerType,
      });
    }
    const updated: ScratchPadStroke = { ...active, points: [...pointsRef.current] };
    liveStrokeRef.current = updated;
    setLiveStroke(updated);
  }

  function handlePointerUp(event: React.PointerEvent<SVGSVGElement>) {
    const meta = pointerMeta(event);
    if (!arbiterRef.current!.end(meta.pointerId)) return;
    const active = liveStrokeRef.current;
    liveStrokeRef.current = null;
    setLiveStroke(null);
    const pts = [...pointsRef.current];
    pointsRef.current = [];
    if (!active || pts.length === 0) return;
    const finished: ScratchPadStroke = { ...active, points: pts };
    if (finished.tool === "eraser") {
      // Object-eraser: remove strokes the eraser path touches.
      const erased = new Set<string>();
      for (const stroke of stateRef.current.strokes) {
        if (strokeIntersects(stroke, finished.points, Math.max(12, finished.width))) {
          erased.add(stroke.id);
        }
      }
      for (const id of erased) dispatch({ type: "stroke_erased", strokeId: id });
      announceSnapshot();
      return;
    }
    dispatch({ type: "stroke_completed", stroke: finished });
    announceSnapshot();
  }

  function announceSnapshot() {
    window.setTimeout(() => {
      setAnnounce(describeSnapshot({ strokes: stateRef.current.strokes, objects: stateRef.current.objects }));
    }, 50);
  }

  /* ---------------- alternatives ---------------- */
  function placeLabel(value: string, x: number, y: number) {
    dispatch({
      type: "object_added",
      object: {
        id: crypto.randomUUID(),
        kind: "placed_label",
        x: Math.round(x),
        y: Math.round(y),
        value,
        createdAt: new Date().toISOString(),
      },
    });
    setAnnounce(t("labelPlaced", { label: value }));
  }

  function saveTypedText() {
    const value = typedText.trim();
    if (!value) return;
    const existing = state.objects.find((o) => o.kind === "typed_text_block");
    if (existing) dispatch({ type: "object_removed", objectId: existing.id });
    dispatch({
      type: "object_added",
      object: {
        id: crypto.randomUUID(),
        kind: "typed_text_block",
        x: 40,
        y: 60,
        value,
        createdAt: new Date().toISOString(),
      },
    });
    setAnnounce(t("typedSaved"));
  }

  function moveSelectedObject(dx: number, dy: number) {
    if (!selectedObjectId) return;
    const object = state.objects.find((o) => o.id === selectedObjectId);
    if (!object) return;
    dispatch({
      type: "object_moved",
      objectId: object.id,
      x: Math.max(0, Math.min(CANVAS_W, object.x + dx)),
      y: Math.max(0, Math.min(CANVAS_H, object.y + dy)),
    });
  }

  /* ---------------- keyboard shortcuts ---------------- */
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
      event.preventDefault();
      dispatch({ type: "undo" });
    } else if (
      (event.ctrlKey || event.metaKey) &&
      (event.key.toLowerCase() === "y" || (event.shiftKey && event.key.toLowerCase() === "z"))
    ) {
      event.preventDefault();
      dispatch({ type: "redo" });
    } else if (selectedObjectId && event.key.startsWith("Arrow")) {
      event.preventDefault();
      const step = event.shiftKey ? 20 : 5;
      if (event.key === "ArrowLeft") moveSelectedObject(-step, 0);
      if (event.key === "ArrowRight") moveSelectedObject(step, 0);
      if (event.key === "ArrowUp") moveSelectedObject(0, -step);
      if (event.key === "ArrowDown") moveSelectedObject(0, step);
    }
  }

  async function handleSubmit() {
    await flush();
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: stateRef.current.strokes,
      objects: stateRef.current.objects,
    };
    const stats = computeStrokeStats(snapshot.strokes);
    props.onSubmit(snapshot, {
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
      durationMs: stats.durationMs,
    });
  }

  const ink = highContrast ? "#f9fafb" : undefined;
  const toolButton = (active: boolean) =>
    cn(
      "inline-flex items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
      !reducedMotion && "transition",
      active ? "bg-primary text-white" : "bg-primary/5 text-primary-dark hover:bg-primary/10",
    );

  const toolLabel: Partial<Record<ScratchPadToolId, string>> = {
    pen: t("tools.pen"),
    pencil: t("tools.pencil"),
    marker: t("tools.marker"),
    highlighter: t("tools.highlighter"),
    eraser: t("tools.eraser"),
  };

  return (
    <div
      dir={rtl ? "rtl" : "ltr"}
      data-high-contrast={highContrast ? "true" : undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        "overflow-hidden rounded-lg shadow-sm",
        highContrast ? "bg-gray-900 text-white" : "bg-card",
      )}
    >
      {/* Toolbar — keyboard accessible, larger targets per adaptation. */}
      <div
        role="toolbar"
        aria-label={t("toolbarLabel")}
        className={cn(
          "flex flex-wrap items-center gap-2 border-b border-primary/10 p-3 px-4",
          leftHanded && "flex-row-reverse",
        )}
      >
        {strokeTools.map((tool) => {
          const ToolIcon = TOOL_ICONS[tool] ?? Pencil;
          return (
            <button
              key={tool}
              type="button"
              aria-pressed={state.tool.strokeTool === tool && state.tool.activeTool === tool}
              title={toolLabel[tool]}
              disabled={props.disabled}
              style={{ minHeight: touchTarget }}
              onClick={() => dispatch({ type: "tool_selected", tool })}
              className={toolButton(state.tool.activeTool === tool)}
            >
              <ToolIcon className="size-4" aria-hidden />
              {toolLabel[tool]}
            </button>
          );
        })}

        {strokeTools.some((tool) => tool !== "eraser") && (
          <div role="group" aria-label={t("colorLabel")} className="flex items-center gap-1.5">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-pressed={state.tool.color === color}
                aria-label={t("colorOption", { color })}
                disabled={props.disabled}
                onClick={() => dispatch({ type: "color_selected", color })}
                style={{ backgroundColor: color, minHeight: Math.max(28, touchTarget - 16), minWidth: Math.max(28, touchTarget - 16) }}
                className={cn(
                  "rounded-full border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  state.tool.color === color ? "border-ink ring-2 ring-primary" : "border-white",
                )}
              />
            ))}
          </div>
        )}

        <div role="group" aria-label={t("widthLabel")} className="flex items-center gap-1">
          {WIDTHS.map(({ key, value }) => (
            <button
              key={key}
              type="button"
              aria-pressed={state.tool.width === value}
              aria-label={t(`width.${key}`)}
              disabled={props.disabled}
              style={{ minHeight: Math.max(28, touchTarget - 16), minWidth: Math.max(28, touchTarget - 16) }}
              onClick={() => dispatch({ type: "width_selected", width: value })}
              className={cn(
                "grid place-items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                state.tool.width === value ? "bg-primary/15" : "bg-primary/5",
              )}
            >
              <span
                aria-hidden
                className="rounded-full bg-ink"
                style={{ width: value * 1.5, height: value * 1.5 }}
              />
            </button>
          ))}
        </div>

        <span className={cn("flex items-center gap-1.5", leftHanded ? "mr-auto" : "ms-auto")}>
          {visibleTools.includes("undo") && (
            <button
              type="button"
              onClick={() => dispatch({ type: "undo" })}
              disabled={props.disabled || !canUndo(state)}
              aria-label={t("tools.undo")}
              title={t("tools.undo")}
              style={{ minHeight: touchTarget, minWidth: touchTarget }}
              className={toolButton(false)}
            >
              <Undo2 className="size-4" aria-hidden />
            </button>
          )}
          {visibleTools.includes("redo") && (
            <button
              type="button"
              onClick={() => dispatch({ type: "redo" })}
              disabled={props.disabled || !canRedo(state)}
              aria-label={t("tools.redo")}
              title={t("tools.redo")}
              style={{ minHeight: touchTarget, minWidth: touchTarget }}
              className={toolButton(false)}
            >
              <Redo2 className="size-4" aria-hidden />
            </button>
          )}
          {visibleTools.includes("clear") && (
            <button
              type="button"
              onClick={() => dispatch({ type: "clear_requested" })}
              disabled={props.disabled || (state.strokes.length === 0 && state.objects.length === 0)}
              aria-label={t("tools.clear")}
              title={t("tools.clear")}
              style={{ minHeight: touchTarget, minWidth: touchTarget }}
              className={toolButton(false)}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => setTypeOpen((open) => !open)}
            aria-pressed={typeOpen}
            aria-label={t("typeInstead")}
            title={t("typeInstead")}
            style={{ minHeight: touchTarget }}
            className={toolButton(typeOpen)}
          >
            <Keyboard className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("typeInstead")}</span>
          </button>
        </span>
      </div>

      {/* Clear confirmation — a stray tap can never destroy work. */}
      {state.clearPending && (
        <div
          role="alertdialog"
          aria-label={t("clearConfirm.title")}
          className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3"
        >
          <span className="text-sm font-bold text-amber-900">{t("clearConfirm.title")}</span>
          <button
            type="button"
            onClick={() => dispatch({ type: "clear_cancelled" })}
            className="rounded-md bg-white px-3 py-1.5 text-sm font-bold text-ink shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("clearConfirm.keep")}
          </button>
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "clear_confirmed" });
              announceSnapshot();
            }}
            className="rounded-md bg-amber-600 px-3 py-1.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
          >
            {t("clearConfirm.discard")}
          </button>
        </div>
      )}

      {/* Label bank — tap-to-place alternative for labeling modes. */}
      {canPlaceLabels && props.labelBank && props.labelBank.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/10 px-4 py-2.5">
          <Tag className="size-4 text-primary" aria-hidden />
          <span className="text-xs font-bold text-muted">{t("labelBank")}</span>
          {props.labelBank.map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={pendingLabel === label}
              disabled={props.disabled}
              style={{ minHeight: Math.max(32, touchTarget - 12) }}
              onClick={() =>
                pendingLabel === label
                  ? (placeLabel(label, CANVAS_W / 2, CANVAS_H / 2), setPendingLabel(null))
                  : setPendingLabel(label)
              }
              className={cn(
                "rounded-pill px-3 py-1.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                pendingLabel === label ? "bg-primary text-white" : "bg-primary/5 text-primary-dark",
              )}
            >
              {label}
            </button>
          ))}
          {pendingLabel && <span className="text-xs font-semibold text-muted">{t("tapToPlace")}</span>}
        </div>
      )}

      {/* Typed alternative — keyboard/AAC path with full equivalence. */}
      {typeOpen && (
        <div className="border-b border-primary/10 px-4 py-3">
          <label className="mb-1.5 block text-xs font-bold text-muted" htmlFor={`sp-typed-${props.sessionId}`}>
            {t("typeInsteadHint")}
          </label>
          <div className="flex items-end gap-2">
            <textarea
              id={`sp-typed-${props.sessionId}`}
              value={typedText}
              onChange={(event) => setTypedText(event.target.value)}
              rows={2}
              disabled={props.disabled}
              className="min-h-[56px] w-full resize-y rounded-lg border border-primary/20 bg-surface px-3 py-2 font-rounded text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <button
              type="button"
              onClick={saveTypedText}
              disabled={props.disabled || !typedText.trim()}
              className="rounded-md bg-primary px-3.5 py-2.5 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {t("saveTyped")}
            </button>
          </div>
        </div>
      )}

      {/* Canvas */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        role="img"
        aria-label={announce || t("canvasLabel")}
        data-testid="scratch-pad-canvas"
        data-stroke-count={state.strokes.length}
        data-last-pointer-type={lastPointerType ?? undefined}
        className={cn("w-full touch-none select-none", highContrast ? "bg-gray-900" : "bg-white")}
        style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <TemplateBackground
          template={props.template}
          guideSpacing={adaptation.lineSpacing}
          gridSize={adaptation.gridSize}
          guideThickness={adaptation.guideThickness}
          highContrast={highContrast}
        />
        {props.traceGlyph && (
          <TraceOverlay
            glyph={props.traceGlyph}
            glyphScale={adaptation.glyphScale ?? 1}
            showStartDot={adaptation.showStartDot !== false}
            highContrast={highContrast}
          />
        )}
        {state.strokes.map((stroke) => (
          <StrokePath key={stroke.id} stroke={stroke} inkOverride={ink} />
        ))}
        {liveStroke && liveStroke.tool !== "eraser" && (
          <StrokePath stroke={liveStroke} inkOverride={ink} />
        )}
        {state.objects.map((object) =>
          object.kind === "typed_text_block" ? (
            <foreignObject key={object.id} x={object.x} y={object.y - 20} width={CANVAS_W - object.x - 20} height={140}>
              <p className={cn("whitespace-pre-wrap font-rounded text-lg leading-relaxed", highContrast ? "text-white" : "text-ink")}>
                {object.value}
              </p>
            </foreignObject>
          ) : (
            <g key={object.id} transform={`translate(${object.x}, ${object.y})`}>
              <rect
                x={-6}
                y={-20}
                rx={8}
                width={Math.max(48, object.value.length * 9 + 12)}
                height={28}
                fill={selectedObjectId === object.id ? "#EDE9FE" : highContrast ? "#374151" : "#F5F3FF"}
                stroke={selectedObjectId === object.id ? "#7C3AED" : "#C4B5FD"}
                strokeWidth={selectedObjectId === object.id ? 2.5 : 1.5}
              />
              <text
                x={4}
                y={0}
                fontFamily="sans-serif"
                fontSize={15}
                fontWeight={700}
                fill={highContrast ? "#f9fafb" : "#4C1D95"}
              >
                {object.value}
              </text>
            </g>
          ),
        )}
      </svg>

      {/* Placed labels are also focusable buttons (keyboard move via arrows). */}
      {state.objects.filter((o) => o.kind === "placed_label").length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-primary/10 px-4 py-2">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-faint">{t("placedLabels")}</span>
          {state.objects
            .filter((o) => o.kind === "placed_label")
            .map((object) => (
              <button
                key={object.id}
                type="button"
                aria-pressed={selectedObjectId === object.id}
                onClick={() => setSelectedObjectId(selectedObjectId === object.id ? null : object.id)}
                className={cn(
                  "rounded-pill px-2.5 py-1 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  selectedObjectId === object.id ? "bg-primary text-white" : "bg-primary/5 text-primary-dark",
                )}
              >
                {object.value}
              </button>
            ))}
          {selectedObjectId && <span className="text-xs text-muted">{t("moveHint")}</span>}
        </div>
      )}

      {/* Status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <span aria-live="polite" className="text-xs font-semibold text-muted">
          {saveState === "saving" && t("autosave.saving")}
          {saveState === "saved" && t("autosave.saved")}
          {saveState === "retrying" && t("autosave.retrying")}
          {saveState === "idle" && t("autosave.ready")}
        </span>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={props.disabled}
          data-testid="scratch-pad-submit"
          style={{ minHeight: touchTarget }}
          className="inline-flex items-center gap-2 rounded-md bg-gradient-primary px-4 py-2 text-sm font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
        >
          <Send className="size-4" aria-hidden />
          {props.submitLabel ?? t("submit")}
        </button>
      </div>

      {/* Screen-reader running summary of the canvas. */}
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------- */

function StrokePath({ stroke, inkOverride }: { stroke: ScratchPadStroke; inkOverride?: string }) {
  if (stroke.points.length === 0) return null;
  const d =
    `M ${stroke.points[0].x} ${stroke.points[0].y}` +
    stroke.points.slice(1).map((p) => ` L ${p.x} ${p.y}`).join("");
  // Pressure-aware width: average pressure scales the base width ±40%.
  const pressures = stroke.points.map((p) => p.pressure ?? 0).filter((p) => p > 0);
  const avgPressure = pressures.length
    ? pressures.reduce((sum, p) => sum + p, 0) / pressures.length
    : 0.5;
  const width = stroke.width * (0.8 + avgPressure * 0.8);
  return (
    <path
      d={d}
      fill="none"
      stroke={inkOverride ?? stroke.color}
      strokeWidth={width}
      strokeOpacity={stroke.tool === "highlighter" ? 0.4 : 1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function strokeIntersects(
  stroke: ScratchPadStroke,
  eraserPoints: ScratchPadPoint[],
  radius: number,
): boolean {
  const r2 = radius * radius;
  for (const ep of eraserPoints) {
    for (const sp of stroke.points) {
      const dx = ep.x - sp.x;
      const dy = ep.y - sp.y;
      if (dx * dx + dy * dy <= r2) return true;
    }
  }
  return false;
}

export function TemplateBackground({
  template,
  guideSpacing,
  gridSize,
  guideThickness = 2,
  highContrast,
}: {
  template: ScratchPadTemplate;
  guideSpacing?: number;
  gridSize?: number;
  guideThickness?: number;
  highContrast?: boolean;
}) {
  const guide = highContrast ? "#6b7280" : "#d9dee8";
  const accent = highContrast ? "#9ca3af" : "#b7bfd0";
  const spacing = Math.max(24, guideSpacing ?? 48);
  const grid = Math.max(16, gridSize ?? 32);
  const elements: React.ReactNode[] = [];

  switch (template) {
    case "primary_lines":
    case "wide_lines":
    case "handwriting_lines":
    case "number_practice":
    case "letter_practice": {
      // Handwriting guides: baseline (solid) + midline (dashed) per row.
      for (let y = spacing; y < CANVAS_H; y += spacing) {
        elements.push(
          <line key={`b-${y}`} x1={0} y1={y} x2={CANVAS_W} y2={y} stroke={accent} strokeWidth={guideThickness} />,
        );
        const mid = y - spacing / 2;
        elements.push(
          <line key={`m-${y}`} x1={0} y1={mid} x2={CANVAS_W} y2={mid} stroke={guide} strokeWidth={1} strokeDasharray="6 6" />,
        );
      }
      break;
    }
    case "math_grid":
    case "geometry_grid": {
      for (let y = grid; y < CANVAS_H; y += grid) {
        elements.push(<line key={`h-${y}`} x1={0} y1={y} x2={CANVAS_W} y2={y} stroke={guide} strokeWidth={1} />);
      }
      for (let x = grid; x < CANVAS_W; x += grid) {
        elements.push(<line key={`v-${x}`} x1={x} y1={0} x2={x} y2={CANVAS_H} stroke={guide} strokeWidth={1} />);
      }
      break;
    }
    case "coordinate_plane": {
      for (let y = grid; y < CANVAS_H; y += grid) {
        elements.push(<line key={`h-${y}`} x1={0} y1={y} x2={CANVAS_W} y2={y} stroke={guide} strokeWidth={1} />);
      }
      for (let x = grid; x < CANVAS_W; x += grid) {
        elements.push(<line key={`v-${x}`} x1={x} y1={0} x2={x} y2={CANVAS_H} stroke={guide} strokeWidth={1} />);
      }
      elements.push(
        <line key="x-axis" x1={0} y1={CANVAS_H / 2} x2={CANVAS_W} y2={CANVAS_H / 2} stroke={accent} strokeWidth={2.5} />,
        <line key="y-axis" x1={CANVAS_W / 2} y1={0} x2={CANVAS_W / 2} y2={CANVAS_H} stroke={accent} strokeWidth={2.5} />,
      );
      break;
    }
    case "number_line": {
      const y = CANVAS_H / 2;
      elements.push(<line key="line" x1={40} y1={y} x2={CANVAS_W - 40} y2={y} stroke={accent} strokeWidth={3} />);
      const ticks = 10;
      for (let i = 0; i <= ticks; i++) {
        const x = 40 + ((CANVAS_W - 80) / ticks) * i;
        elements.push(<line key={`t-${i}`} x1={x} y1={y - 12} x2={x} y2={y + 12} stroke={accent} strokeWidth={2} />);
      }
      break;
    }
    case "fraction_bar": {
      for (let row = 0; row < 3; row++) {
        const y = 80 + row * 120;
        elements.push(
          <rect key={`bar-${row}`} x={60} y={y} width={CANVAS_W - 120} height={64} fill="none" stroke={accent} strokeWidth={2.5} rx={8} />,
        );
      }
      break;
    }
    case "music_staff": {
      for (let staff = 0; staff < 2; staff++) {
        for (let i = 0; i < 5; i++) {
          const y = 100 + staff * 200 + i * 24;
          elements.push(<line key={`s-${staff}-${i}`} x1={40} y1={y} x2={CANVAS_W - 40} y2={y} stroke={accent} strokeWidth={2} />);
        }
      }
      break;
    }
    case "timeline": {
      const y = CANVAS_H / 2;
      elements.push(
        <line key="tl" x1={60} y1={y} x2={CANVAS_W - 60} y2={y} stroke={accent} strokeWidth={3} />,
        <polygon key="arrow" points={`${CANVAS_W - 60},${y - 8} ${CANVAS_W - 40},${y} ${CANVAS_W - 60},${y + 8}`} fill={accent} />,
      );
      for (let i = 0; i < 5; i++) {
        const x = 100 + ((CANVAS_W - 200) / 4) * i;
        elements.push(<circle key={`n-${i}`} cx={x} cy={y} r={6} fill={accent} />);
      }
      break;
    }
    case "routine_sequence": {
      for (let i = 0; i < 4; i++) {
        const x = 40 + i * ((CANVAS_W - 80) / 4);
        elements.push(
          <rect key={`step-${i}`} x={x + 10} y={CANVAS_H / 2 - 90} width={(CANVAS_W - 80) / 4 - 20} height={180} rx={14} fill="none" stroke={guide} strokeWidth={2} strokeDasharray="8 6" />,
          <text key={`n-${i}`} x={x + 26} y={CANVAS_H / 2 - 100} fontFamily="sans-serif" fontSize={16} fontWeight={700} fill={accent}>
            {i + 1}
          </text>,
        );
      }
      break;
    }
    case "story_map":
    case "essay_outline": {
      const sections = 3;
      for (let i = 0; i < sections; i++) {
        const y = 30 + i * ((CANVAS_H - 60) / sections);
        elements.push(
          <rect key={`sec-${i}`} x={30} y={y + 8} width={CANVAS_W - 60} height={(CANVAS_H - 60) / sections - 18} rx={14} fill="none" stroke={guide} strokeWidth={2} strokeDasharray="8 6" />,
        );
      }
      break;
    }
    case "flowchart":
    case "labeling_diagram":
    case "science_diagram_blank":
    case "map": {
      for (let y = grid; y < CANVAS_H; y += grid) {
        for (let x = grid; x < CANVAS_W; x += grid) {
          elements.push(<circle key={`d-${x}-${y}`} cx={x} cy={y} r={1.2} fill={guide} />);
        }
      }
      break;
    }
    case "blank":
    default:
      break;
  }
  return <g data-template={template}>{elements}</g>;
}

function TraceOverlay({
  glyph,
  glyphScale,
  showStartDot,
  highContrast,
}: {
  glyph: string;
  glyphScale: number;
  showStartDot: boolean;
  highContrast?: boolean;
}) {
  const size = 260 * glyphScale;
  return (
    <g aria-hidden data-testid="trace-overlay">
      <text
        x={CANVAS_W / 2}
        y={CANVAS_H / 2 + size * 0.35}
        textAnchor="middle"
        fontFamily="sans-serif"
        fontSize={size}
        fontWeight={700}
        fill="none"
        stroke={highContrast ? "#6b7280" : "#c9d2e3"}
        strokeWidth={3}
        strokeDasharray="10 8"
      >
        {glyph}
      </text>
      {showStartDot && (
        <circle
          cx={CANVAS_W / 2 - size * 0.28}
          cy={CANVAS_H / 2 - size * 0.3}
          r={10}
          fill="#22C55E"
        />
      )}
    </g>
  );
}
