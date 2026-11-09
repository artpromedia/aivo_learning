"use client";

/**
 * Full-stage ink layer (design prototype port): pen in the theme's two
 * ink colors, eraser, undo; stylus auto-enters ink (`pointerType ===
 * "pen"`), finger toggles via the one visible control. Strokes live in
 * normalized stage coordinates and go to the `InkAssessor` (ADR-003 stub)
 * with a rendered PNG. Ink and drag never fight: pointer events pass
 * through unless ink mode is on.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Eraser, Pencil, Undo2 } from "lucide-react";
import type { InkStroke } from "@aivo/stage-engine";
import { STAGE_HEIGHT, STAGE_WIDTH } from "@aivo/stage-engine";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "../lesson-shell/identity";

export interface InkLayerProps {
  inkOn: boolean;
  colors: readonly [string, string];
  onToggle: (on: boolean) => void;
  /** Called whenever the stroke set changes. */
  onStrokes: (strokes: InkStroke[]) => void;
  /** Answer-box hint copy ("Write your answer here — Nova reads it"). */
  answerBoxLabel: string;
  targetScale: number;
  disabled?: boolean;
}

export function InkLayer({ inkOn, colors, onToggle, onStrokes, answerBoxLabel, targetScale, disabled }: InkLayerProps) {
  const t = useTranslations("learner.lesson.stage");
  const minimumTarget = Math.max(44, 32 / targetScale);
  const iconSize = Math.max(20, 20 / targetScale);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const strokesRef = React.useRef<InkStroke[]>([]);
  const currentRef = React.useRef<InkStroke | null>(null);
  const [colorIndex, setColorIndex] = React.useState(0);
  const [eraser, setEraser] = React.useState(false);
  const [strokeCount, setStrokeCount] = React.useState(0);

  const relPoint = (event: React.PointerEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
  };

  const drawSegment = React.useCallback((stroke: InkStroke, from: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const a = stroke.points[from];
    const b = stroke.points[from + 1];
    if (!a || !b) return;
    ctx.globalCompositeOperation = stroke.eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = (stroke.eraser ? 30 : 4.5) * (canvas.width / 1300);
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    canvas.width = STAGE_WIDTH * dpr;
    canvas.height = STAGE_HEIGHT * dpr;
    redraw();
  }, [redraw]);

  const pointerDown = (event: React.PointerEvent) => {
    if (!inkOn || disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    currentRef.current = { color: colors[colorIndex], eraser, points: [relPoint(event)] };
  };
  const pointerMove = (event: React.PointerEvent) => {
    const stroke = currentRef.current;
    if (!stroke) return;
    stroke.points.push(relPoint(event));
    drawSegment(stroke, stroke.points.length - 2);
  };
  const pointerUp = () => {
    const stroke = currentRef.current;
    if (!stroke) return;
    currentRef.current = null;
    strokesRef.current = [...strokesRef.current, stroke];
    setStrokeCount(strokesRef.current.length);
    onStrokes(strokesRef.current);
  };
  const undo = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    onStrokes(strokesRef.current);
    redraw();
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        className="absolute inset-0 z-[26] h-full w-full touch-none"
        style={{ pointerEvents: inkOn ? "auto" : "none", cursor: "crosshair" }}
        aria-hidden
      />
      {inkOn && (
        <div
          className="pointer-events-none absolute bottom-[3%] left-[44%] z-[25] flex h-[92px] w-[220px] items-end justify-center rounded-lg border-[2.5px] border-dashed pb-1.5"
          style={{ borderColor: "rgba(255,255,255,.65)" }}
        >
          <span className="text-xs font-extrabold" style={{ color: "rgba(255,255,255,.8)" }}>
            {answerBoxLabel}
          </span>
        </div>
      )}
      <div className="absolute right-3 top-[56%] z-[32] flex -translate-y-1/2 flex-col gap-2 rounded-pill border p-2" style={{ background: "rgba(15,23,42,.55)", borderColor: "rgba(255,255,255,.18)", backdropFilter: "blur(8px)" }}>
        <button
          type="button"
          aria-label={inkOn ? t("a11yInkClose") : t("a11yInkOpen")}
          aria-pressed={inkOn}
          onClick={() => onToggle(!inkOn)}
          className={cn("grid size-11 place-items-center rounded-full text-white", FOCUS_RING)}
          style={{ background: inkOn ? "var(--brand-600)" : "rgba(255,255,255,.15)", minWidth: minimumTarget, minHeight: minimumTarget }}
        >
          <Pencil style={{ width: iconSize, height: iconSize }} aria-hidden />
        </button>
        {inkOn && (
          <>
            {colors.map((color, i) => (
              <button
                key={color}
                type="button"
                aria-label={t("a11yInkColor", { number: i + 1 })}
                aria-pressed={colorIndex === i && !eraser}
                onClick={() => {
                  setColorIndex(i);
                  setEraser(false);
                }}
                className={cn("size-11 rounded-full", FOCUS_RING)}
                style={{ background: color, border: colorIndex === i && !eraser ? "3px solid #fff" : "3px solid rgba(255,255,255,.25)", minWidth: minimumTarget, minHeight: minimumTarget }}
              />
            ))}
            <button
              type="button"
              aria-label={t("a11yEraser")}
              aria-pressed={eraser}
              onClick={() => setEraser((e) => !e)}
              className={cn("grid size-11 place-items-center rounded-full", FOCUS_RING)}
              style={{ background: eraser ? "#fff" : "rgba(255,255,255,.15)", color: eraser ? "#1E293B" : "#fff", minWidth: minimumTarget, minHeight: minimumTarget }}
            >
              <Eraser style={{ width: iconSize, height: iconSize }} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t("a11yInkUndo")}
              disabled={strokeCount === 0}
              onClick={undo}
              className={cn("grid size-11 place-items-center rounded-full text-white", FOCUS_RING)}
              style={{ background: "rgba(255,255,255,.15)", opacity: strokeCount === 0 ? 0.45 : 1, minWidth: minimumTarget, minHeight: minimumTarget }}
            >
              <Undo2 style={{ width: iconSize, height: iconSize }} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t("a11yInkDone")}
              onClick={() => onToggle(false)}
              className={cn("grid size-11 place-items-center rounded-full text-white", FOCUS_RING)}
              style={{ background: "#10B981", minWidth: minimumTarget, minHeight: minimumTarget }}
            >
              <Check style={{ width: iconSize, height: iconSize }} aria-hidden />
            </button>
          </>
        )}
      </div>
    </>
  );
}
