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

export function InkPanel({ scene, tutor, awaitingNext, sound, onSubmit }: InkPanelProps) {
  const t = useTranslations("learner.lesson.stage");
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const strokesRef = React.useRef<InkStroke[]>([]);
  const currentRef = React.useRef<InkStroke | null>(null);
  const submittedRef = React.useRef(false);
  const [colorIndex, setColorIndex] = React.useState(0);
  const [eraser, setEraser] = React.useState(false);
  const [strokeCount, setStrokeCount] = React.useState(0);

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

  return (
    <div className="space-y-3">
      <p aria-live="polite" role="status" className="text-sm font-extrabold text-muted">
        {scene.greet ?? scene.prompt}
      </p>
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
      </div>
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
            onSubmit({ sceneResponse: {} }, { hintsUsed: 0 });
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
