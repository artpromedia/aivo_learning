"use client";

/**
 * Learner work surfaces (S5) — builds LearnerSurfaces.dc.html on the real backend. Ink / geometry /
 * number-line+math / scratchpad, each with input-method parity (touch/keyboard/switch/eye-gaze/voice).
 * Captures learner work via api.captureSurface (a11y description + correctness + telemetry). Reduced
 * motion honored; toolbars/ticks are keyboard-operable buttons; an aria-live region announces results.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Eraser, Highlighter, Magnet, Pencil, Ruler, Undo2, Check } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { LearnerSurfacesData, WorkSurfaceKind } from "@/lib/contracts/types";
import { clamp, interiorAngles, polygonArea, polygonPerimeter, snapTo, type Pt } from "@/lib/geometry";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ScratchPadPractice } from "@/components/learner/scratch-pad/ScratchPadPractice";

const SURFACES: WorkSurfaceKind[] = ["ink", "geometry", "math", "scratchpad"];

export function LearnerSurfaces({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.surfaces");
  const tc = useTranslations("common");
  const r = useResult<LearnerSurfacesData | null>(() => api.getLearnerSurfaces(learnerId), [learnerId]);
  const [tab, setTab] = React.useState<WorkSurfaceKind>("ink");
  const [live, setLive] = React.useState("");

  async function capture(surface: Exclude<WorkSurfaceKind, "math">, payload: Record<string, unknown>) {
    const res = await api.captureSurface(learnerId, surface, payload);
    if (res.status === "success" && res.data) setLive(res.data.description);
  }

  // B12: a math answer is bound to the attempt the task came with and scored by
  // learning-svc (equivalent forms accepted there); the verdict never carries the
  // key. A retried send replays under the same Idempotency-Key. When the task
  // is `unavailable` there is nothing to score and the math tab says so.
  async function answerMath(response: { tickLabel?: string; expr?: string }) {
    if (!r.data || r.data.state !== "ready") return;
    const key = `math-surface:${r.data.attemptId}:${response.tickLabel ?? response.expr ?? ""}`;
    const res = await api.answerMathSurface(r.data.attemptId, { taskId: r.data.task.taskId, taskVersion: r.data.taskVersion }, response, key);
    if (res.status === "success" && res.data) {
      setLive(res.data.description + (res.data.verdict === "correct" ? ` ${t("correct")}` : ` ${t("tryAgain")}`));
      return;
    }
    if (res.status === "error" && (res.error?.code === "stale_task_version" || res.error?.code === "attempt_already_answered")) {
      // The task moved on (or this attempt was already scored): reload for a fresh attempt.
      r.reload();
    }
  }

  if (r.status === "loading" && !r.data) return <Loading label={tc("states.loading")} />;
  if ((r.status === "error" && !r.data) || !r.data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;
  const data = r.data;

  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-6 space-y-5 border-b border-subtle pb-6">
        <header>
        <h1 className="font-heading text-2xl font-semibold text-ink">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-sm text-muted">{t("purpose")}</p>
        </header>
        <div role="tablist" aria-label={t("title")} className="flex flex-wrap gap-1.5 rounded-input bg-card p-1.5 shadow-none">
          {SURFACES.map((m) => (
            <button key={m} role="tab" aria-selected={tab === m} type="button" onClick={() => setTab(m)}
              className={cn("rounded-input px-3.5 py-2 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                tab === m ? "bg-primary text-white" : "text-muted hover:bg-primary/5")}>{t(`tab.${m}` as "tab.ink")}</button>
          ))}
        </div>
      </div>

      {/* input parity bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-card p-2.5 px-3.5 shadow-none">
        <span className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("inputParity")}</span>
        {data.inputMethods.map((i) => (
          <span key={i.label} className="inline-flex items-center gap-1.5 rounded-input bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary-dark"><span aria-hidden>{i.icon}</span> {i.label}</span>
        ))}
      </div>

      <p aria-live="polite" className="sr-only">{live}</p>

      {tab === "ink" && <InkSurface onDone={(strokes) => capture("ink", { strokes })} />}
      {tab === "geometry" && <GeometrySurface onMeasure={(m) => setLive(m)} onDone={(work) => capture("geometry", work)} />}
      {tab === "math" && data.state === "ready" && <MathSurface problem={data.problem} ticks={data.ticks} onSelect={(tickLabel) => answerMath({ tickLabel })} onCheck={(expr) => answerMath({ expr })} />}
      {tab === "math" && data.state === "unavailable" && (
        <div role="status" data-testid="math-surface-unavailable" data-reason={data.reason} className="rounded-lg bg-card p-7 shadow-none">
          <div className="font-heading text-xl font-bold text-ink">{t("tab.math")}</div>
          <p className="mt-2 text-sm text-muted">{t("math.unavailable")}</p>
          {data.retryable && <button type="button" onClick={r.reload} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-extrabold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("actions.tryAgain")}</button>}
        </div>
      )}
      {tab === "scratchpad" && <ScratchPadPractice learnerId={learnerId} />}

      {live && <p className="mt-3 rounded-lg bg-card px-4 py-2.5 text-sm font-semibold text-ink shadow-none" aria-hidden>{live}</p>}
    </div>
  );
}

const INK_TOOLS = [
  { id: "pen", icon: Pencil },
  { id: "hi", icon: Highlighter },
  { id: "erase", icon: Eraser },
  { id: "ruler", icon: Ruler },
] as const;

/** Ruler geometry: a straight segment snapped to whole grid units (40px rows), horizontal/vertical within 8°. */
export type RulerSegment = { d: string; units: number; labelAt: [number, number] };
export function rulerSegment(a: [number, number], b: [number, number]): RulerSegment {
  let [x2, y2] = b;
  const dx = x2 - a[0], dy = y2 - a[1];
  const deg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
  if (deg < 8 || deg > 172) y2 = a[1];
  else if (Math.abs(deg - 90) < 8) x2 = a[0];
  const len = Math.hypot(x2 - a[0], y2 - a[1]);
  const units = Math.round(len / 40);
  const k = len > 0 ? (units * 40) / len : 0;
  const ex = a[0] + (x2 - a[0]) * k, ey = a[1] + (y2 - a[1]) * k;
  return { d: `M ${a[0]} ${a[1]} L ${ex} ${ey}`, units, labelAt: [(a[0] + ex) / 2, (a[1] + ey) / 2 - 8] };
}

/** Map client pointer coordinates into an SVG viewBox via getScreenCTM().inverse() with xMidYMid meet fallback. */
export function mapInkSvgClientPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  viewWidth: number,
  viewHeight: number,
): [number, number] {
  const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
  if (ctm && typeof ctm.inverse === "function") {
    try {
      const inv = ctm.inverse();
      const x = inv.a * clientX + inv.c * clientY + inv.e;
      const y = inv.b * clientX + inv.d * clientY + inv.f;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        return [
          Math.max(0, Math.min(viewWidth, x)),
          Math.max(0, Math.min(viewHeight, y)),
        ];
      }
    } catch {
      // Fall through to bounding-rect meet calculation.
    }
  }
  const r = svg.getBoundingClientRect();
  if (!r || r.width <= 0 || r.height <= 0) return [0, 0];
  const scale = Math.min(r.width / viewWidth, r.height / viewHeight);
  const offsetX = r.left + (r.width - viewWidth * scale) / 2;
  const offsetY = r.top + (r.height - viewHeight * scale) / 2;
  return [
    Math.max(0, Math.min(viewWidth, (clientX - offsetX) / scale)),
    Math.max(0, Math.min(viewHeight, (clientY - offsetY) / scale)),
  ];
}

function InkSurface({ onDone }: { onDone: (strokes: number) => void }) {
  const t = useTranslations("learner.surfaces");
  const [tool, setTool] = React.useState<string>("pen");
  const [strokes, setStrokes] = React.useState<{ d: string; tool: string }[]>([]);
  const [viewWidth, setViewWidth] = React.useState<number>(600);
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const drawing = React.useRef<string | null>(null);
  const rulerStart = React.useRef<[number, number] | null>(null);
  const [rulerLive, setRulerLive] = React.useState<RulerSegment | null>(null);
  const inkStrokes = strokes.filter((s) => s.tool !== "erase").length;
  const style = (tk: string) => (tk === "hi" ? { stroke: "#FCD34D", width: 14, opacity: 0.5 } : tk === "erase" ? { stroke: "#F7F8FB", width: 18, opacity: 1 } : { stroke: "var(--brand-600)", width: 5, opacity: 1 });

  React.useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const sync = (w: number) => {
      const rounded = Math.round(w);
      if (rounded > 0) setViewWidth(rounded);
    };
    const initial = el.getBoundingClientRect?.().width ?? 0;
    if (initial > 0) sync(initial);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) sync(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function cancelGesture() {
    rulerStart.current = null;
    drawing.current = null;
    setRulerLive(null);
  }
  function xy(e: React.PointerEvent<SVGSVGElement>): [number, number] {
    return mapInkSvgClientPoint(e.currentTarget, e.clientX, e.clientY, viewWidth, 300);
  }
  function pt(e: React.PointerEvent<SVGSVGElement>) {
    const [x, y] = xy(e);
    return `${x} ${y}`;
  }
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
      <div className="overflow-hidden rounded-lg bg-card shadow-none">
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/10 p-3 px-4">
          {INK_TOOLS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}
              className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", tool === id ? "bg-primary text-white" : "bg-primary/5 text-primary-dark")}>
              {/* i18n-dynamic: tool ids are the closed INK_TOOLS set */}
              <Icon className="size-4" aria-hidden /> {t(`ink.tool.${id}`)}
            </button>
          ))}
          <button type="button" onClick={() => setStrokes((s) => s.slice(0, -1))} className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary/5 px-3 py-2 text-sm font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Undo2 className="size-4" aria-hidden /> {t("ink.undo")}</button>
        </div>
        <svg ref={svgRef} viewBox={`0 0 ${viewWidth} 300`} role="img" aria-label={t("ink.canvasLabel", { count: strokes.length })}
          className="h-[300px] w-full touch-none select-none [background:repeating-linear-gradient(transparent,transparent_39px,#EEF1F6_39px,#EEF1F6_40px)]"
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            if (tool === "ruler") { drawing.current = null; rulerStart.current = xy(e); return; }
            rulerStart.current = null;
            setRulerLive(null);
            drawing.current = `M ${pt(e)}`;
          }}
          onPointerMove={(e) => {
            if (rulerStart.current) { setRulerLive(rulerSegment(rulerStart.current, xy(e))); return; }
            if (drawing.current) drawing.current += ` L ${pt(e)}`;
          }}
          onPointerUp={(e) => {
            if (rulerStart.current) {
              const seg = rulerSegment(rulerStart.current, xy(e));
              rulerStart.current = null;
              setRulerLive(null);
              if (seg.units > 0) setStrokes((s) => [...s, { d: seg.d, tool: "ruler" }]);
              return;
            }
            if (drawing.current && drawing.current.includes("L")) setStrokes((s) => [...s, { d: drawing.current!, tool }]);
            drawing.current = null;
          }}
          onPointerCancel={cancelGesture}
          onLostPointerCapture={() => { if (rulerStart.current || drawing.current) cancelGesture(); }}>
          {strokes.map((s, i) => { const st = style(s.tool); return <path key={i} d={s.d} fill="none" stroke={st.stroke} strokeWidth={st.width} strokeOpacity={st.opacity} strokeLinecap="round" strokeLinejoin="round" />; })}
          {rulerLive ? (
            <g data-testid="ink-ruler-live">
              <path d={rulerLive.d} stroke="var(--brand-600)" strokeWidth={3} strokeDasharray="6 4" fill="none" />
              <text x={rulerLive.labelAt[0]} y={rulerLive.labelAt[1]} pointerEvents="none" className="select-none fill-ink text-sm font-bold">{rulerLive.units}</text>
            </g>
          ) : null}
        </svg>
        <div className="flex items-center justify-between px-4 py-2.5">
          <span className="text-xs text-muted">{t("ink.hint")}</span>
          <button type="button" disabled={inkStrokes === 0} onClick={() => onDone(inkStrokes)} className="disabled:opacity-50 rounded-md bg-primary px-4 py-2 text-sm font-extrabold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("done")}</button>
        </div>
      </div>
      <ParityNote text={t("ink.parity")} />
    </div>
  );
}

const GEO_W = 600; // canvas viewBox width (px)
const GEO_H = 320; // canvas viewBox height (px)
const GEO_GRID = 24; // snap grid pitch (px) — 1 "unit" for the kid-friendly readout
const GEO_MAX = 8; // max vertices
const GEO_MIN = 3; // min vertices (always a real polygon)
const GEO_MARGIN = 12; // keep vertices inside the canvas
const GEO_START: Pt[] = [{ x: 144, y: 240 }, { x: 360, y: 240 }, { x: 264, y: 96 }]; // on-grid triangle

/** What Done submits — the REAL constructed polygon (px coords) + its measurements. */
type GeometryWork = { vertices: number; points: Pt[]; areaPx2: number; perimeterPx: number; angles: number[] };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Polyline approximating the interior-angle arc at vertex `i`, plus a label anchor. */
function angleGlyph(points: Pt[], i: number, angleDeg: number, radius = 30) {
  const n = points.length;
  const p = points[i];
  const prev = points[(i - 1 + n) % n];
  const next = points[(i + 1) % n];
  const start = Math.atan2(next.y - p.y, next.x - p.x); // outgoing edge direction
  const theta = (angleDeg * Math.PI) / 180;
  let delta = Math.atan2(prev.y - p.y, prev.x - p.x) - start; // rotation to the incoming edge
  delta = ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const sweep = Math.abs(delta - theta) < 1e-6 ? delta : delta - 2 * Math.PI; // interior side, |sweep| ≈ θ
  const segs = 24;
  const d = Array.from({ length: segs + 1 }, (_, k) => {
    const a = start + (sweep * k) / segs;
    return `${k === 0 ? "M" : "L"} ${round1(p.x + radius * Math.cos(a))} ${round1(p.y + radius * Math.sin(a))}`;
  }).join(" ");
  const mid = start + sweep / 2;
  const label = {
    x: clamp(p.x + (radius + 22) * Math.cos(mid), 18, GEO_W - 18),
    y: clamp(p.y + (radius + 22) * Math.sin(mid) + 5, 18, GEO_H - 10),
  };
  return { d, label };
}

function GeometrySurface({ onMeasure, onDone }: { onMeasure: (m: string) => void; onDone: (work: GeometryWork) => void }) {
  const t = useTranslations("learner.surfaces");
  const [points, setPoints] = React.useState<Pt[]>(GEO_START);
  const [mode, setMode] = React.useState<"draw" | "angle">("draw");
  const [snap, setSnap] = React.useState(true);
  const [selected, setSelected] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const dragIdx = React.useRef<number | null>(null);

  // Rendered scale (CSS px per viewBox unit) so hit targets stay ≥24 CSS px on small screens.
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setScale(el.getBoundingClientRect().width / GEO_W || 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const hitR = Math.max(14, 13 / Math.max(scale, 0.2)); // vertex hit radius (≥28px on desktop, ≥26px scaled)
  const removeR = Math.max(12, 12 / Math.max(scale, 0.2)); // ✕ button radius
  const removeOff = (hitR + removeR) * 0.85; // diagonal offset keeps ✕ clear of the vertex hit circle

  const areaPx2 = polygonArea(points);
  const perimeterPx = polygonPerimeter(points);
  const angles = interiorAngles(points);
  // Kid-friendly readout in grid units (1 unit = one 24-px grid square side).
  const measureLabel = t("geo.measure", {
    area: round1(areaPx2 / (GEO_GRID * GEO_GRID)).toFixed(1),
    perimeter: round1(perimeterPx / GEO_GRID).toFixed(1),
  });
  const selectedAngle = selected != null && selected < points.length ? Math.round(angles[selected]) : null;

  React.useEffect(() => { onMeasure(measureLabel); }, [measureLabel, onMeasure]);

  const place = React.useCallback((p: Pt): Pt => ({
    x: clamp(snap ? snapTo(p.x, GEO_GRID) : p.x, GEO_MARGIN, GEO_W - GEO_MARGIN),
    y: clamp(snap ? snapTo(p.y, GEO_GRID) : p.y, GEO_MARGIN, GEO_H - GEO_MARGIN),
  }), [snap]);

  /** Pointer event → canvas coordinates (svg keeps the viewBox aspect via w-full h-auto). */
  function canvasPt(e: React.PointerEvent): Pt {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * GEO_W, y: ((e.clientY - r.top) / r.height) * GEO_H };
  }

  const movePoint = (i: number, p: Pt) => setPoints((pts) => pts.map((q, j) => (j === i ? place(p) : q)));

  function removePoint(i: number) {
    if (points.length <= GEO_MIN) return;
    setPoints((pts) => pts.filter((_, j) => j !== i));
    setSelected(null);
  }

  /** Keyboard-accessible add: insert on the longest edge's midpoint so the shape stays sensible. */
  function addPointOnLongestEdge() {
    if (points.length >= GEO_MAX) return;
    let best = 0, bestLen = -1;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > bestLen) { bestLen = len; best = i; }
    }
    const a = points[best], b = points[(best + 1) % points.length];
    const mid = place({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    setPoints((pts) => [...pts.slice(0, best + 1), mid, ...pts.slice(best + 1)]);
    setSelected(best + 1);
  }

  function vertexKeyDown(e: React.KeyboardEvent, i: number) {
    const step = snap ? GEO_GRID : 4;
    const deltas: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = deltas[e.key];
    if (d) {
      e.preventDefault();
      movePoint(i, { x: points[i].x + d[0], y: points[i].y + d[1] });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removePoint(i);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected(i);
    } else if (e.key === "Escape") {
      setSelected(null);
    }
  }

  const modeBtn = (pressed: boolean) => cn(
    "rounded-md px-3 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
    pressed ? "bg-primary text-white" : "bg-primary/5 text-primary-dark");

  return (
    <div>
      <div className="overflow-hidden rounded-lg bg-card shadow-none">
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/10 p-3 px-4">
          <button type="button" aria-pressed={mode === "draw"} onClick={() => setMode("draw")} className={modeBtn(mode === "draw")}><Pencil className="me-1 inline size-4" aria-hidden /> {t("geo.draw")}</button>
          <button type="button" aria-pressed={mode === "angle"} onClick={() => setMode("angle")} className={modeBtn(mode === "angle")}><Ruler className="me-1 inline size-4" aria-hidden /> {t("geo.angle")}</button>
          <button type="button" aria-pressed={snap} onClick={() => setSnap((s) => !s)} className={modeBtn(snap)}><Magnet className="me-1 inline size-4" aria-hidden /> {t("geo.snap")}</button>
          <button type="button" onClick={addPointOnLongestEdge} disabled={points.length >= GEO_MAX}
            className="ml-auto rounded-md bg-primary/5 px-3 py-2 text-sm font-bold text-primary-dark disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("geo.addPoint")}</button>
          <span className="rounded-md bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary-dark">{t("geo.pointCount", { count: points.length, max: GEO_MAX })}</span>
        </div>
        <div className="relative bg-[#FBFAFE] p-3">
          <svg ref={svgRef} viewBox={`0 0 ${GEO_W} ${GEO_H}`} role="group"
            aria-label={t("geo.polygonLabel", { count: points.length })}
            className="mx-auto block h-auto w-full max-w-[600px] touch-none select-none"
            onPointerMove={(e) => { if (dragIdx.current != null) movePoint(dragIdx.current, canvasPt(e)); }}
            onPointerUp={() => { dragIdx.current = null; }}
            onPointerCancel={() => { dragIdx.current = null; }}>
            <defs>
              <pattern id="geo-grid" width={GEO_GRID} height={GEO_GRID} patternUnits="userSpaceOnUse">
                <circle cx={0} cy={0} r={1.75} fill={snap ? "#C9BCE8" : "#E7E2F3"} />
              </pattern>
            </defs>
            {/* canvas background — tap to add a point (Draw mode) or clear the selection */}
            <rect x={0} y={0} width={GEO_W} height={GEO_H} rx={16} fill="#FFFFFF" stroke="#E7E2F3"
              onPointerDown={(e) => {
                if (mode === "draw" && points.length < GEO_MAX) {
                  const idx = points.length;
                  setPoints((pts) => [...pts, place(canvasPt(e))]);
                  setSelected(idx);
                  dragIdx.current = idx; // tap-then-adjust: keep dragging the new point
                  e.currentTarget.setPointerCapture(e.pointerId);
                } else {
                  setSelected(null);
                }
              }} />
            <rect x={0} y={0} width={GEO_W} height={GEO_H} rx={16} fill="url(#geo-grid)" pointerEvents="none" />
            <polygon points={points.map((p) => `${round1(p.x)},${round1(p.y)}`).join(" ")}
              fill="rgba(124,58,237,0.08)" stroke="#7C3AED" strokeWidth={3} strokeLinejoin="round" pointerEvents="none" />
            {mode === "angle" && selected != null && selectedAngle != null && (() => {
              const p = points[selected];
              const prev = points[(selected - 1 + points.length) % points.length];
              const next = points[(selected + 1) % points.length];
              const glyph = angleGlyph(points, selected, angles[selected]);
              return (
                <g pointerEvents="none">
                  <line x1={p.x} y1={p.y} x2={prev.x} y2={prev.y} stroke="#0D9488" strokeWidth={4} strokeLinecap="round" />
                  <line x1={p.x} y1={p.y} x2={next.x} y2={next.y} stroke="#0D9488" strokeWidth={4} strokeLinecap="round" />
                  <path d={glyph.d} fill="none" stroke="#0D9488" strokeWidth={2.5} />
                  <text x={glyph.label.x} y={glyph.label.y} fill="#0D9488" fontSize={15} fontWeight={700} textAnchor="middle">{selectedAngle}°</text>
                </g>
              );
            })()}
            {points.map((p, i) => (
              <g key={i}>
                {selected === i && <circle cx={p.x} cy={p.y} r={13} fill="none" stroke="#0D9488" strokeWidth={2} strokeDasharray="4 3" pointerEvents="none" />}
                {/* ≥24px invisible hit target — draggable, focusable, arrow-key movable */}
                <circle cx={p.x} cy={p.y} r={hitR} fill="transparent" role="button" tabIndex={0}
                  aria-pressed={selected === i}
                  aria-label={
                    mode === "angle"
                      ? t("geo.pointLabelAngle", { n: i + 1, total: points.length, x: Math.round(p.x), y: Math.round(p.y), angle: Math.round(angles[i]) })
                      : t("geo.pointLabel", { n: i + 1, total: points.length, x: Math.round(p.x), y: Math.round(p.y) })
                  }
                  className="cursor-grab focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onFocus={() => setSelected(i)}
                  onKeyDown={(e) => vertexKeyDown(e, i)}
                  onDoubleClick={() => removePoint(i)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragIdx.current = i;
                    setSelected(i);
                    (e.target as Element).setPointerCapture(e.pointerId);
                  }} />
                <circle cx={p.x} cy={p.y} r={selected === i ? 8 : 6.5} fill={selected === i ? "#0D9488" : "#7C3AED"} stroke="#FFFFFF" strokeWidth={2} pointerEvents="none" />
              </g>
            ))}
            {/* ✕ affordance — removes the selected point (touch/keyboard friendly) */}
            {selected != null && points.length > GEO_MIN && (() => {
              const p = points[selected];
              const bx = clamp(p.x + removeOff, removeR + 6, GEO_W - removeR - 6);
              const by = clamp(p.y - removeOff, removeR + 6, GEO_H - removeR - 6);
              return (
                <g role="button" tabIndex={0} aria-label={t("geo.removePoint", { n: selected + 1 })} className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => removePoint(selected)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); removePoint(selected); } }}>
                  <circle cx={bx} cy={by} r={removeR} fill="#FFFFFF" stroke="#EF4444" strokeWidth={2} />
                  <path d={`M ${bx - 4} ${by - 4} L ${bx + 4} ${by + 4} M ${bx - 4} ${by + 4} L ${bx + 4} ${by - 4}`} stroke="#EF4444" strokeWidth={2.5} strokeLinecap="round" />
                </g>
              );
            })()}
          </svg>
          <div className="absolute bottom-5 left-6 rounded-md bg-card px-3 py-2 text-xs font-bold text-ink shadow">
            <span aria-live="polite">{measureLabel}{mode === "angle" && selectedAngle != null ? ` · ∠ ${selectedAngle}°` : ""}</span>
            {mode === "angle" && selected == null && <span className="font-semibold text-muted"> · {t("geo.tapCorner")}</span>}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">{t("geo.parity")}</p>
        <button type="button"
          onClick={() => onDone({
            vertices: points.length,
            points: points.map((p) => ({ x: round1(p.x), y: round1(p.y) })),
            areaPx2: round1(areaPx2),
            perimeterPx: round1(perimeterPx),
            angles: angles.map(round1),
          })}
          className="rounded-md bg-primary px-4 py-2 text-sm font-extrabold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("done")}</button>
      </div>
    </div>
  );
}

function MathSurface({ problem, ticks, onSelect, onCheck }: { problem: string; ticks: string[]; onSelect: (label: string) => void; onCheck: (expr: string) => void }) {
  const t = useTranslations("learner.surfaces");
  const [sel, setSel] = React.useState<number | null>(null);
  const [expr, setExpr] = React.useState("");
  return (
    <div className="rounded-lg bg-card p-7 shadow-none">
      {/* B12: the prompt is the SERVER's resolved task for this learner's band, not a fixed string. */}
      <div className="font-heading text-xl font-bold text-ink" data-testid="math-surface-problem">{problem}</div>
      <p className="mb-6 mt-0.5 text-sm text-muted">{t("math.hint")}</p>
      <div className="relative mx-2.5 mb-2 mt-8 h-1.5 rounded-input bg-primary/15">
        <div className="absolute -top-4 left-0 right-0 flex justify-between" role="group" aria-label={t("math.lineLabel")}>
          {ticks.map((label, i) => (
            <button key={label} type="button" aria-pressed={sel === i} onClick={() => { setSel(i); onSelect(label); }}
              className="flex flex-col items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
              <span className={cn("rounded-full border-[3px]", sel === i ? "size-[22px] border-emerald-500 bg-emerald-500" : "size-4 border-primary bg-card")} />
              <span className={cn("font-heading text-sm font-semibold", sel === i ? "text-emerald-600" : "text-muted")}>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-9 flex flex-wrap items-center gap-3">
        <label htmlFor="math-expr" className="text-sm text-muted">{t("math.entry")}</label>
        <input id="math-expr" value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="1/2" inputMode="text"
          className="w-28 rounded-lg border border-primary/20 bg-surface px-3 py-2 text-center font-heading text-base font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        <button type="button" onClick={() => onCheck(expr)} disabled={!expr.trim()} className="rounded-md bg-primary px-4 py-2 text-sm font-extrabold text-white shadow-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("math.check")}</button>
      </div>
    </div>
  );
}

function ParityNote({ text }: { text: string }) {
  const t = useTranslations("learner.surfaces");
  return (
    <div className="rounded-lg bg-card p-[18px] shadow-none">
      <div className="mb-2 font-heading text-sm font-bold text-ink">{t("parityTitle")}</div>
      <p className="text-xs leading-relaxed text-muted">{text}</p>
    </div>
  );
}
