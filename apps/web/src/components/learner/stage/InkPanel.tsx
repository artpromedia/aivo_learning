"use client";

/**
 * InkPanel — Muse's mini canvas for `ink` scenes (unscored, free-draw):
 * two ink colors, eraser, undo, and a Done confirm. Nothing in this room
 * gets a grade — the submit is an acceptance, never an evaluation.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Eraser, Undo2 } from "lucide-react";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { InkStroke } from "@aivo/stage-engine";
import { cn } from "@/lib/cn";
import { FOCUS_RING, PRIMARY_CTA_STYLE, ringStyle } from "../lesson-shell/identity";

export interface InkPanelProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  onSubmit: (response: { sceneResponse: Record<string, unknown> }, opts: { hintsUsed: number }) => void;
}

const INK_COLORS = ["var(--brand-600)", "#F59E0B"] as const;

const SHAPE_MARKERS = [
  { id: "circle" },
  { id: "square" },
  { id: "star" },
  { id: "line" },
  { id: "arrow" },
] as const;

const MARKER_POSITIONS = [
  { id: "left", x: 22, y: 50 },
  { id: "center", x: 50, y: 50 },
  { id: "right", x: 78, y: 50 },
] as const;

type ShapeMarkerId = (typeof SHAPE_MARKERS)[number]["id"];
type MarkerPositionId = (typeof MARKER_POSITIONS)[number]["id"];

interface PlacedShapeMarker {
  id: string;
  shape: ShapeMarkerId;
  position: MarkerPositionId;
  x: number;
  y: number;
  color: string;
}

export function InkPanel({ scene, tutor, awaitingNext, sound, onSubmit }: InkPanelProps) {
  const t = useTranslations("learner.lesson.stage");
  // i18n-dynamic: shape ids are the closed SHAPE_MARKERS set
  const shapeLabel = (id: ShapeMarkerId) => t(`inkBuilder.shape.${id}`);
  // i18n-dynamic: position ids are the closed MARKER_POSITIONS set
  const positionLabel = (id: MarkerPositionId) => t(`inkBuilder.position.${id}`);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const strokesRef = React.useRef<InkStroke[]>([]);
  const currentRef = React.useRef<InkStroke | null>(null);
  const submittedRef = React.useRef(false);
  const [colorIndex, setColorIndex] = React.useState(0);
  const [eraser, setEraser] = React.useState(false);
  const [strokeCount, setStrokeCount] = React.useState(0);
  // Keyboard / switch-accessible equivalent mode alongside free-draw canvas.
  const [inputMode, setInputMode] = React.useState<"draw" | "accessible">("draw");
  const [selectedShape, setSelectedShape] = React.useState<ShapeMarkerId>("circle");
  const [selectedPos, setSelectedPos] = React.useState<MarkerPositionId>("center");
  const [markers, setMarkers] = React.useState<PlacedShapeMarker[]>([]);
  const [drawingDescription, setDrawingDescription] = React.useState("");

  const drawSegment = React.useCallback((stroke: InkStroke, from: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const a = stroke.points[from];
    const b = stroke.points[from + 1];
    if (!a || !b) return;
    ctx.globalCompositeOperation = stroke.eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = (stroke.eraser ? 26 : 5) * (canvas.width / 900);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(a[0] * canvas.width, a[1] * canvas.height);
    ctx.lineTo(b[0] * canvas.width, b[1] * canvas.height);
    ctx.stroke();
  }, []);

  const redraw = React.useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokesRef.current) {
      for (let i = 0; i < stroke.points.length - 1; i++) drawSegment(stroke, i);
    }
  }, [drawSegment]);

  React.useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = host.clientWidth * dpr;
      canvas.height = host.clientHeight * dpr;
      redraw();
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(host);
    return () => observer.disconnect();
  }, [redraw]);

  const rel = (event: React.PointerEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
  };

  const placeShapeMarker = () => {
    if (awaitingNext) return;
    const shapeMeta = SHAPE_MARKERS.find((s) => s.id === selectedShape) ?? SHAPE_MARKERS[0];
    const posMeta = MARKER_POSITIONS.find((p) => p.id === selectedPos) ?? MARKER_POSITIONS[1];
    const next: PlacedShapeMarker = {
      id: `${shapeMeta.id}-${posMeta.id}-${markers.length + 1}`,
      shape: shapeMeta.id,
      position: posMeta.id,
      x: posMeta.x,
      y: Math.max(18, Math.min(82, posMeta.y + ((markers.length % 3) - 1) * 16)),
      color: INK_COLORS[colorIndex],
    };
    setMarkers((prev) => [...prev, next]);
    sound.cue("snap");
  };

  const removeLastMarker = () => {
    setMarkers((prev) => prev.slice(0, -1));
    sound.cue("tap");
  };

  const srSummary = [
    strokeCount > 0 ? t("inkBuilder.srStrokes", { count: strokeCount }) : null,
    markers.length > 0
      ? t("inkBuilder.srPlaced", {
          list: markers
            .map((m) => t("inkBuilder.srMarker", { shape: shapeLabel(m.shape), position: positionLabel(m.position) }))
            .join(", "),
        })
      : t("inkBuilder.srNone"),
    drawingDescription.trim() ? t("inkBuilder.srDescription", { text: drawingDescription.trim() }) : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <div className="space-y-3" data-testid="ink-panel" data-input-mode={inputMode}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" role="status" className="text-sm font-extrabold text-muted">
          {scene.greet ?? scene.prompt}
        </p>
        <div role="group" aria-label={t("inkBuilder.inputMethod")} className="inline-flex gap-1.5">
          <button
            type="button"
            aria-pressed={inputMode === "draw"}
            data-testid="ink-mode-draw"
            onClick={() => setInputMode("draw")}
            className={cn(
              "min-h-[40px] rounded-input border px-3 text-xs font-bold",
              inputMode === "draw" ? "border-action bg-surface text-ink" : "border-subtle bg-white text-muted",
              FOCUS_RING,
            )}
          >
            {t("inkBuilder.freeDraw")}
          </button>
          <button
            type="button"
            aria-pressed={inputMode === "accessible"}
            data-testid="ink-accessible-toggle"
            onClick={() => setInputMode("accessible")}
            className={cn(
              "min-h-[40px] rounded-input border px-3 text-xs font-bold",
              inputMode === "accessible" ? "border-action bg-surface text-ink" : "border-subtle bg-white text-muted",
              FOCUS_RING,
            )}
          >
            {t("inkBuilder.builderToggle")}
          </button>
        </div>
      </div>

      <div ref={hostRef} className="relative w-full overflow-hidden rounded-lg border-2" style={{ aspectRatio: "16 / 10", borderColor: tutor.border, background: "#fff" }}>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full touch-none"
          style={{ cursor: "crosshair" }}
          aria-label={scene.prompt}
          role="img"
          onPointerDown={(event) => {
            if (awaitingNext) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            currentRef.current = { color: INK_COLORS[colorIndex], eraser, points: [rel(event)] };
          }}
          onPointerMove={(event) => {
            const stroke = currentRef.current;
            if (!stroke) return;
            stroke.points.push(rel(event));
            drawSegment(stroke, stroke.points.length - 2);
          }}
          onPointerUp={() => {
            const stroke = currentRef.current;
            if (!stroke) return;
            currentRef.current = null;
            strokesRef.current = [...strokesRef.current, stroke];
            setStrokeCount(strokesRef.current.length);
          }}
        />
        {markers.map((marker) => (
          <span
            key={marker.id}
            data-testid={`ink-placed-marker-${marker.shape}`}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 bg-white/95 px-2.5 py-1 text-xs font-extrabold text-ink shadow-sm"
            style={{ left: `${marker.x}%`, top: `${marker.y}%`, borderColor: marker.color }}
          >
            {shapeLabel(marker.shape)}
          </span>
        ))}
      </div>

      {inputMode === "accessible" && (
        <div
          data-testid="ink-equivalent-mode"
          role="region"
          aria-label={t("inkBuilder.builderRegion")}
          className="space-y-3 rounded-lg border border-subtle bg-surface p-4"
        >
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-ink">{t("inkBuilder.chooseShape")}</p>
            <div role="radiogroup" aria-label={t("inkBuilder.shapeGroup")} className="flex flex-wrap gap-2">
              {SHAPE_MARKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={selectedShape === s.id}
                  data-testid={`ink-shape-${s.id}`}
                  disabled={awaitingNext}
                  onClick={() => setSelectedShape(s.id)}
                  className={cn(
                    "min-h-[44px] rounded-input border px-3.5 text-xs font-bold",
                    selectedShape === s.id ? "border-action bg-white text-ink" : "border-subtle bg-white/70 text-muted",
                    FOCUS_RING,
                  )}
                >
                  {shapeLabel(s.id)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-ink">{t("inkBuilder.choosePosition")}</p>
            <div role="radiogroup" aria-label={t("inkBuilder.positionGroup")} className="flex flex-wrap gap-2">
              {MARKER_POSITIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selectedPos === p.id}
                  data-testid={`ink-pos-${p.id}`}
                  disabled={awaitingNext}
                  onClick={() => setSelectedPos(p.id)}
                  className={cn(
                    "min-h-[44px] rounded-input border px-3.5 text-xs font-bold",
                    selectedPos === p.id ? "border-action bg-white text-ink" : "border-subtle bg-white/70 text-muted",
                    FOCUS_RING,
                  )}
                >
                  {positionLabel(p.id)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="ink-place-marker"
              disabled={awaitingNext}
              onClick={placeShapeMarker}
              className={cn("min-h-[44px] rounded-input bg-action px-4 text-xs font-bold text-white", FOCUS_RING)}
            >
              {t("inkBuilder.place", { shape: shapeLabel(selectedShape), position: positionLabel(selectedPos) })}
            </button>
            <button
              type="button"
              data-testid="ink-remove-marker"
              disabled={awaitingNext || markers.length === 0}
              onClick={removeLastMarker}
              className={cn("min-h-[44px] rounded-input border border-subtle bg-white px-3.5 text-xs font-bold text-ink disabled:opacity-40", FOCUS_RING)}
            >
              {t("inkBuilder.removeLast")}
            </button>
          </div>
          <div>
            <label htmlFor="ink-description-input" className="block text-xs font-extrabold text-ink">
              {t("inkBuilder.describeLabel")}
            </label>
            <textarea
              id="ink-description-input"
              data-testid="ink-description-input"
              rows={2}
              disabled={awaitingNext}
              value={drawingDescription}
              onChange={(e) => setDrawingDescription(e.target.value)}
              placeholder={t("inkBuilder.describePlaceholder")}
              className="mt-1.5 w-full rounded-input border border-subtle bg-white p-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
            />
          </div>
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        data-testid="ink-sr-summary"
        className="text-xs font-semibold text-muted"
      >
        {srSummary}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {INK_COLORS.map((color, i) => (
          <button
            key={color}
            type="button"
            aria-label={t("a11yInkColor", { number: i + 1 })}
            aria-pressed={colorIndex === i && !eraser}
            onClick={() => {
              setColorIndex(i);
              setEraser(false);
              sound.cue("tap");
            }}
            className={cn("size-11 rounded-full", FOCUS_RING)}
            style={{ background: color, border: colorIndex === i && !eraser ? "3px solid #0F172A" : "3px solid transparent", ...ringStyle(tutor.color) }}
          />
        ))}
        <button
          type="button"
          aria-label={t("a11yEraser")}
          aria-pressed={eraser}
          onClick={() => setEraser((e) => !e)}
          className={cn("grid size-11 place-items-center rounded-full border border-slate-200", FOCUS_RING)}
          style={{ background: eraser ? "#0F172A" : "#fff", color: eraser ? "#fff" : "#334155", ...ringStyle(tutor.color) }}
        >
          <Eraser className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t("a11yInkUndo")}
          disabled={strokeCount === 0}
          onClick={() => {
            strokesRef.current = strokesRef.current.slice(0, -1);
            setStrokeCount(strokesRef.current.length);
            redraw();
          }}
          className={cn("grid size-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 disabled:opacity-40", FOCUS_RING)}
          style={ringStyle(tutor.color)}
        >
          <Undo2 className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          disabled={awaitingNext}
          onClick={() => {
            if (submittedRef.current) return;
            submittedRef.current = true;
            const hasAccessibleWork = markers.length > 0 || drawingDescription.trim().length > 0;
            onSubmit(
              {
                sceneResponse: hasAccessibleWork
                  ? {
                      mode: "accessible_equivalent",
                      markers: markers.map((m) => ({ shape: m.shape, position: m.position })),
                      description: drawingDescription.trim(),
                      strokes: strokeCount,
                    }
                  : {},
              },
              { hintsUsed: 0 },
            );
          }}
          className={cn("ml-auto inline-flex h-12 items-center gap-1.5 rounded-pill px-6 font-heading text-base font-semibold text-white", FOCUS_RING)}
          style={PRIMARY_CTA_STYLE}
        >
          <Check className="size-4" aria-hidden /> {t("band.inkDone", { tutor: tutor.name })}
        </button>
      </div>
    </div>
  );
}
