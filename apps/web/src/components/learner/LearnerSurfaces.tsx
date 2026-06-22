"use client";

/**
 * Learner work surfaces (S5) — builds LearnerSurfaces.dc.html on the real backend. Ink / geometry /
 * number-line+math / scratchpad, each with input-method parity (touch/keyboard/switch/eye-gaze/voice).
 * Captures learner work via api.captureSurface (a11y description + correctness + telemetry). Reduced
 * motion honored; toolbars/ticks are keyboard-operable buttons; an aria-live region announces results.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Undo2, Check } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { LearnerSurfacesData, WorkSurfaceKind } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const SURFACES: WorkSurfaceKind[] = ["ink", "geometry", "math", "scratchpad"];

export function LearnerSurfaces({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.surfaces");
  const tc = useTranslations("common");
  const r = useResult<LearnerSurfacesData | null>(() => api.getLearnerSurfaces(learnerId), [learnerId]);
  const [tab, setTab] = React.useState<WorkSurfaceKind>("ink");
  const [live, setLive] = React.useState("");

  async function capture(surface: WorkSurfaceKind, payload: Record<string, unknown>) {
    const res = await api.captureSurface(learnerId, surface, payload);
    if (res.status === "success" && res.data) {
      const r2 = res.data;
      setLive(r2.description + (r2.correct === 1 ? ` ${t("correct")}` : r2.correct === 0 ? ` ${t("tryAgain")}` : ""));
    }
  }

  if (r.status === "loading" && !r.data) return <Loading label={tc("states.loading")} />;
  if ((r.status === "error" && !r.data) || !r.data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;
  const data = r.data;

  return (
    <div className="mx-auto max-w-[1080px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <div role="tablist" aria-label={t("title")} className="flex flex-wrap gap-1.5 rounded-pill bg-card p-1.5 shadow-sm">
          {SURFACES.map((m) => (
            <button key={m} role="tab" aria-selected={tab === m} type="button" onClick={() => setTab(m)}
              className={cn("rounded-pill px-3.5 py-2 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                tab === m ? "bg-gradient-primary text-white" : "text-muted hover:bg-primary/5")}>{t(`tab.${m}` as "tab.ink")}</button>
          ))}
        </div>
      </div>

      {/* input parity bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[14px] bg-card p-2.5 px-3.5 shadow-sm">
        <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-muted-faint">{t("inputParity")}</span>
        {data.inputMethods.map((i) => (
          <span key={i.label} className="inline-flex items-center gap-1.5 rounded-pill bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary-dark"><span aria-hidden>{i.icon}</span> {i.label}</span>
        ))}
      </div>

      <p aria-live="polite" className="sr-only">{live}</p>

      {tab === "ink" && <InkSurface onDone={(strokes) => capture("ink", { strokes })} />}
      {tab === "geometry" && <GeometrySurface onMeasure={(m) => setLive(m)} onDone={() => capture("geometry", { vertices: 3, area: 14 })} />}
      {tab === "math" && <MathSurface ticks={data.ticks} onSelect={(tickLabel) => capture("math", { tickLabel })} onCheck={(expr) => capture("math", { expr })} />}
      {tab === "scratchpad" && <ScratchpadSurface onKeep={(chars) => capture("scratchpad", { chars })} />}

      {live && <p className="mt-3 rounded-[12px] bg-card px-4 py-2.5 text-sm font-semibold text-ink shadow-sm" aria-hidden>{live}</p>}
    </div>
  );
}

const INK_TOOLS = [["pen", "✏️", "Pen"], ["hi", "🖍️", "Highlighter"], ["erase", "🩹", "Eraser"], ["ruler", "📏", "Ruler"]] as const;

function InkSurface({ onDone }: { onDone: (strokes: number) => void }) {
  const t = useTranslations("learner.surfaces");
  const [tool, setTool] = React.useState<string>("pen");
  const [strokes, setStrokes] = React.useState<{ d: string; tool: string }[]>([]);
  const drawing = React.useRef<string | null>(null);
  const style = (tk: string) => (tk === "hi" ? { stroke: "#FCD34D", width: 14, opacity: 0.5 } : tk === "erase" ? { stroke: "#F7F8FB", width: 18, opacity: 1 } : { stroke: "#7C3AED", width: 5, opacity: 1 });

  function pt(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return `${((e.clientX - r.left) / r.width) * 600} ${((e.clientY - r.top) / r.height) * 300}`;
  }
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
      <div className="overflow-hidden rounded-[22px] bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/10 p-3 px-4">
          {INK_TOOLS.map(([id, icon, label]) => (
            <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}
              className={cn("rounded-[10px] px-3 py-2 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", tool === id ? "bg-primary text-white" : "bg-primary/5 text-primary-dark")}>{icon} {label}</button>
          ))}
          <button type="button" onClick={() => setStrokes((s) => s.slice(0, -1))} className="ml-auto inline-flex items-center gap-1.5 rounded-[10px] bg-primary/5 px-3 py-2 text-[13px] font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Undo2 className="size-4" aria-hidden /> {t("ink.undo")}</button>
        </div>
        <svg viewBox="0 0 600 300" role="img" aria-label={t("ink.canvasLabel", { count: strokes.length })}
          className="h-[300px] w-full touch-none [background:repeating-linear-gradient(transparent,transparent_39px,#EEF1F6_39px,#EEF1F6_40px)]"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = `M ${pt(e)}`; }}
          onPointerMove={(e) => { if (drawing.current) drawing.current += ` L ${pt(e)}`; }}
          onPointerUp={() => { if (drawing.current && drawing.current.includes("L")) setStrokes((s) => [...s, { d: drawing.current!, tool }]); drawing.current = null; }}>
          {strokes.map((s, i) => { const st = style(s.tool); return <path key={i} d={s.d} fill="none" stroke={st.stroke} strokeWidth={st.width} strokeOpacity={st.opacity} strokeLinecap="round" strokeLinejoin="round" />; })}
        </svg>
        <div className="flex items-center justify-between px-4 py-2.5">
          <span className="text-xs text-muted-faint">{t("ink.hint")}</span>
          <button type="button" onClick={() => onDone(strokes.length)} className="rounded-[10px] bg-gradient-primary px-4 py-2 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("done")}</button>
        </div>
      </div>
      <ParityNote text={t("ink.parity")} />
    </div>
  );
}

function GeometrySurface({ onMeasure, onDone }: { onMeasure: (m: string) => void; onDone: () => void }) {
  const t = useTranslations("learner.surfaces");
  return (
    <div>
      <div className="overflow-hidden rounded-[22px] bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-primary/10 p-3 px-4">
          {[["draw", "✏️", "Draw"], ["measure", "📐", "Measure"], ["angle", "∠", "Angle"], ["snap", "🧲", "Snap"]].map(([id, icon, label]) => (
            <button key={id} type="button" onClick={() => { if (id === "measure") onMeasure(t("geo.measured")); }}
              className="rounded-[10px] bg-primary/5 px-3 py-2 text-[13px] font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{icon} {label}</button>
          ))}
          <span className="ml-auto rounded-[9px] bg-primary/5 px-3 py-1.5 text-[12.5px] font-bold text-primary-dark">{t("geo.snapOn")}</span>
        </div>
        <div className="relative h-[320px] [background:radial-gradient(#E2DCF0_1px,transparent_1px)] [background-color:#FBFAFE] [background-size:24px_24px]">
          <svg viewBox="0 0 600 320" role="img" aria-label={t("geo.shapeLabel")} className="absolute inset-0 size-full">
            <polygon points="150,240 360,240 255,90" fill="rgba(124,58,237,0.08)" stroke="#7C3AED" strokeWidth={3} />
            {[[150, 240], [360, 240], [255, 90]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={6} fill="#7C3AED" />)}
            <text x={250} y={262} fill="#0D9488" fontSize={15} fontWeight={700} textAnchor="middle">7 cm</text>
          </svg>
          <div className="absolute bottom-3 left-4 rounded-[10px] bg-card px-3 py-2 text-[12.5px] font-bold text-ink shadow">{t("geo.readout")}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-[12.5px] text-muted">{t("geo.parity")}</p>
        <button type="button" onClick={onDone} className="rounded-[10px] bg-gradient-primary px-4 py-2 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("done")}</button>
      </div>
    </div>
  );
}

function MathSurface({ ticks, onSelect, onCheck }: { ticks: string[]; onSelect: (label: string) => void; onCheck: (expr: string) => void }) {
  const t = useTranslations("learner.surfaces");
  const [sel, setSel] = React.useState<number | null>(null);
  const [expr, setExpr] = React.useState("");
  return (
    <div className="rounded-[22px] bg-card p-7 shadow-sm">
      <div className="font-heading text-xl font-bold text-ink">{t("math.problem")}</div>
      <p className="mb-6 mt-0.5 text-[13px] text-muted-faint">{t("math.hint")}</p>
      <div className="relative mx-2.5 mb-2 mt-8 h-1.5 rounded-pill bg-primary/15">
        <div className="absolute -top-4 left-0 right-0 flex justify-between" role="group" aria-label={t("math.lineLabel")}>
          {ticks.map((label, i) => (
            <button key={label} type="button" aria-pressed={sel === i} onClick={() => { setSel(i); onSelect(label); }}
              className="flex flex-col items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
              <span className={cn("rounded-full border-[3px]", sel === i ? "size-[22px] border-emerald-500 bg-emerald-500" : "size-4 border-primary bg-card")} />
              <span className={cn("font-heading text-[13px] font-semibold", sel === i ? "text-emerald-600" : "text-muted")}>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-9 flex flex-wrap items-center gap-3">
        <label htmlFor="math-expr" className="text-[13px] text-muted-faint">{t("math.entry")}</label>
        <input id="math-expr" value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="1/2" inputMode="text"
          className="w-28 rounded-[12px] border border-primary/20 bg-surface px-3 py-2 text-center font-heading text-[16px] font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        <button type="button" onClick={() => onCheck(expr)} disabled={!expr.trim()} className="rounded-[10px] bg-gradient-primary px-4 py-2 text-[13px] font-extrabold text-white shadow-purple disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("math.check")}</button>
      </div>
    </div>
  );
}

function ScratchpadSurface({ onKeep }: { onKeep: (chars: number) => void }) {
  const t = useTranslations("learner.surfaces");
  const [text, setText] = React.useState("");
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
      <div className="rounded-[22px] border border-amber-100 bg-amber-50/40 p-6 shadow-sm">
        <div className="mb-3 text-xs font-extrabold uppercase tracking-wide text-amber-700/80">{t("pad.label")}</div>
        <label htmlFor="scratch" className="sr-only">{t("pad.label")}</label>
        <textarea id="scratch" value={text} onChange={(e) => setText(e.target.value)} rows={8}
          className="w-full resize-y rounded-[12px] border border-amber-200/60 bg-card/60 p-4 font-heading text-[18px] leading-relaxed text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" placeholder="2/3 = 4/6 …" />
        <button type="button" onClick={() => onKeep(text.length)} disabled={!text.trim()} className="mt-3 rounded-[10px] bg-card px-4 py-2 text-[13px] font-extrabold text-primary-dark shadow-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("pad.keep")}</button>
      </div>
      <ParityNote text={t("pad.parity")} />
    </div>
  );
}

function ParityNote({ text }: { text: string }) {
  const t = useTranslations("learner.surfaces");
  return (
    <div className="rounded-[18px] bg-card p-[18px] shadow-sm">
      <div className="mb-2 font-heading text-sm font-bold text-ink">{t("parityTitle")}</div>
      <p className="text-[12.5px] leading-relaxed text-muted">{text}</p>
    </div>
  );
}
