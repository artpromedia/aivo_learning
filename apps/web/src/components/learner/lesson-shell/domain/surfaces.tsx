"use client";

/**
 * D03 tutor domain surfaces (§15/§17): one component per schema family.
 * Every surface submits `domainResponse {schema, value}` via onRespond,
 * renders the server's `unscored` verdict as "not marked wrong" (never a
 * red-X client-side), and is keyboard/switch/reduced-motion accessible.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { DomainTaskCtx } from "./index";

const btn =
  "mt-2 rounded-full bg-slate-700 px-4 py-2 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-50";
const card = "rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3";
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500";

function UnscoredNote() {
  const t = useTranslations("domain");
  return (
    <p data-testid="domain-unscored" role="status" className="mt-2 text-[12px] font-bold text-slate-500">
      {t("unscoredNote")}
    </p>
  );
}

/* Sage — construct label shown; retell-of-audio is never labelled decoding. */
export function SageSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const dt = step.domainTask!;
  const p = dt.payload as Record<string, unknown>;
  const constructKey = dt.schema.slice(5, 8); // DEC|FLU|COMP|WRI
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const questions = (p.questions as { q: string; choices?: string[] }[] | undefined) ?? [];
  return (
    <div data-testid={`sage-${constructKey.toLowerCase()}`} className={card}>
      <span data-testid="sage-construct" className="inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-extrabold text-violet-700">
        {t(`sage.construct.${constructKey === "DEC" && dt.schema === "SAGE-DEC@v1" ? "decoding" : constructKey.toLowerCase()}`)}
      </span>
      {typeof p.target === "string" && <p className="mt-2 text-[14px] font-extrabold text-slate-800">{p.target}</p>}
      {Array.isArray(p.words) && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {(p.words as string[]).map((w) => (
            <li key={w} className="rounded-lg bg-white px-3 py-1.5 text-[15px] font-bold text-slate-800 shadow-sm">{w}</li>
          ))}
        </ul>
      )}
      {typeof p.passage === "string" && <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-slate-700">{p.passage}</p>}
      {typeof p.prompt === "string" && <p className="mt-2 text-[14px] font-extrabold text-slate-800">{p.prompt}</p>}
      {questions.map((q, i) => (
        <fieldset key={i} className="mt-3">
          <legend className="text-[13px] font-bold text-slate-700">{q.q}</legend>
          {q.choices ? (
            <div className="mt-1 flex flex-col gap-1">
              {q.choices.map((c) => (
                <label key={c} className="flex items-center gap-2 text-[13px] font-bold text-slate-700">
                  <input type="radio" name={`q${i}`} value={c} checked={answers[`q${i}`] === c} onChange={() => setAnswers((s) => ({ ...s, [`q${i}`]: c }))} />
                  {c}
                </label>
              ))}
            </div>
          ) : (
            <input aria-label={q.q} value={answers[`q${i}`] ?? ""} onChange={(e) => setAnswers((s) => ({ ...s, [`q${i}`]: e.target.value }))} className={`${input} mt-1`} />
          )}
        </fieldset>
      ))}
      {dt.schema === "SAGE-WRI@v1" || dt.schema === "SAGE-DEC@v1" || dt.schema === "SAGE-FLU@v1" || questions.length === 0 ? (
        <textarea aria-label={t("sage.answerAria")} value={answers.text ?? ""} onChange={(e) => setAnswers((s) => ({ ...s, text: e.target.value }))} className={`${input} mt-2 min-h-20`} />
      ) : null}
      {!dt.scored && <UnscoredNote />}
      <button type="button" className={btn} onClick={() => onRespond({ construct: dt.construct, answers })}>{t("check")}</button>
    </div>
  );
}

/* Echo — AAC / symbol board: pressable symbol chips compose a message. */
export function EchoCommSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const p = step.domainTask!.payload as { prompt?: string; choices?: string[]; aacBoard?: string[] };
  const symbols = p.aacBoard ?? p.choices ?? [];
  const [picked, setPicked] = React.useState<string[]>([]);
  const [typedMessage, setTypedMessage] = React.useState("");
  return (
    <div data-testid="echo-comm" className={card}>
      {p.prompt && <p className="text-[14px] font-extrabold text-slate-800">{p.prompt}</p>}
      <div role="group" aria-label={t("echo.boardAria")} className="mt-2 flex flex-wrap gap-2">
        {symbols.map((sym) => (
          <button
            key={sym}
            type="button"
            aria-pressed={picked.includes(sym)}
            onClick={() => setPicked((s) => (s.includes(sym) ? s.filter((x) => x !== sym) : [...s, sym]))}
            className="rounded-xl border-2 border-sky-200 bg-white px-4 py-3 text-[15px] font-bold text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 aria-pressed:border-sky-500 aria-pressed:bg-sky-50"
          >
            {sym}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-[13px] font-bold text-slate-600">{picked.join(" ")}</p>
      <label className="mt-2 block">
        <span className="text-[12px] font-bold text-slate-600">{td02("echo.typeLabel")}</span>
        <input
          type="text"
          data-testid="echo-typed-message"
          value={typedMessage}
          onChange={(event) => setTypedMessage(event.target.value)}
          className={`${input} mt-1`}
        />
      </label>
      {!step.domainTask!.scored && <UnscoredNote />}
      <button
        type="button"
        className={btn}
        disabled={picked.length === 0 && !typedMessage.trim()}
        onClick={() => onRespond({ message: typedMessage.trim() ? typedMessage : picked.join(" ") })}
      >
        {t("send")}
      </button>
    </div>
  );
}

/* Pixel — code editor + the existing isolated-execution result shape; when
   no execution backend is reachable the honest "Run isn't available" note. */
export function PixelCodeSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const p = step.domainTask!.payload as {
    program?: string; goal?: string;
    execution?: { status?: "ok" | "error" | "timeout"; stdout?: string; error?: string };
  };
  const [code, setCode] = React.useState(p.program ?? "");
  const output = p.execution?.stdout || p.execution?.error || "";
  const truncated = output.length > 4000;
  const runState =
    p.execution?.status === "ok" ? "pixel.itRan"
      : p.execution?.status === "error" ? "pixel.itError"
        : p.execution?.status === "timeout" ? "pixel.itStopped"
          : null;
  return (
    <div data-testid="pixel-code" className={card}>
      {p.goal && <p className="text-[14px] font-extrabold text-slate-800">{p.goal}</p>}
      <label className="mt-2 block">
        <span className="sr-only">{t("pixel.codeAria")}</span>
        <textarea data-testid="pixel-editor" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} className={`${input} min-h-28 font-mono text-[13px]`} />
      </label>
      {p.execution ? (
        <>
          {runState ? (
            <p role="status" data-testid="pixel-run-state" className="mt-2 text-[12px] font-bold text-slate-700">
              {td02(runState)}
            </p>
          ) : null}
          <output data-testid="pixel-run-result" className={`mt-1 block rounded-lg px-3 py-2 font-mono text-[12px] ${p.execution.status === "error" ? "bg-rose-50 text-rose-800" : p.execution.status === "timeout" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
            {output.slice(0, 4000)}
          </output>
          {truncated ? (
            <p role="note" data-testid="pixel-output-truncated" className="mt-1 text-[12px] font-bold text-slate-600">
              {td02("pixel.outputCutShort")}
            </p>
          ) : null}
        </>
      ) : (
        <p data-testid="pixel-run-unavailable" className="mt-2 text-[12px] font-bold text-slate-500">{t("pixel.runUnavailable")}</p>
      )}
      {!step.domainTask!.scored && <UnscoredNote />}
      <button type="button" className={btn} onClick={() => onRespond({ program: code })}>{t("check")}</button>
    </div>
  );
}

/* Muse — process capture + unscored reflection (never graded). */
export function MuseProcessSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const p = step.domainTask!.payload as { medium?: string; prompt: string; unscoredReflection?: boolean };
  const [work, setWork] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  return (
    <div data-testid="muse-proc" className={card}>
      {p.medium && <span className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-[11px] font-extrabold text-fuchsia-700">{p.medium}</span>}
      <p className="mt-2 text-[14px] font-extrabold text-slate-800">{p.prompt}</p>
      <label className="mt-2 block">
        <span className="text-[12px] font-bold text-slate-600">{t("muse.workLabel")}</span>
        <textarea data-testid="muse-work" value={work} onChange={(e) => setWork(e.target.value)} className={`${input} mt-1 min-h-20`} />
      </label>
      <label className="mt-2 block">
        <span className="text-[12px] font-bold text-slate-600">{t("muse.reflectLabel")}</span>
        <textarea data-testid="muse-reflection" value={reflection} onChange={(e) => setReflection(e.target.value)} className={`${input} mt-1 min-h-14`} />
      </label>
      <UnscoredNote />
      <button type="button" className={btn} onClick={() => onRespond({ work, reflection })}>{t("share")}</button>
    </div>
  );
}

/* Spark — predict → observe (table rows) → explain. */
export function SparkPoeSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const p = step.domainTask!.payload as { prediction?: string; observationRows?: Record<string, unknown>[]; explanation?: string };
  const rows = p.observationRows ?? [];
  const [prediction, setPrediction] = React.useState(p.prediction ?? "");
  const [obs, setObs] = React.useState<Record<number, string>>({});
  const [explanation, setExplanation] = React.useState(p.explanation ?? "");
  const headers = rows.length ? Object.keys(rows[0]) : [];
  return (
    <div data-testid="spark-poe" className={card}>
      <ol className="flex flex-col gap-3">
        <li>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-600">{t("spark.predict")}</span>
            <input data-testid="spark-prediction" value={prediction} onChange={(e) => setPrediction(e.target.value)} className={`${input} mt-1`} />
          </label>
        </li>
        {rows.length > 0 && (
          <li>
            <span className="text-[12px] font-bold text-slate-600">{td02("spark.whatISaw")}</span>
            <table className="mt-1 w-full border-collapse">
              <caption className="caption-top py-1 text-left text-[12px] font-semibold text-slate-500">{td02("spark.lessonData")}</caption>
              <thead><tr>{headers.map((h) => <th key={h} className="border border-slate-200 px-2 py-1 text-left text-[12px] font-bold text-slate-600">{h}</th>)}<th className="border border-slate-200 px-2 py-1 text-left text-[12px] font-bold text-slate-600">{td02("spark.whatISaw")}</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {headers.map((h) => <td key={h} className="border border-slate-200 px-2 py-1 text-[13px] font-bold">{String(r[h] ?? "")}</td>)}
                    <td className="border border-slate-200 px-1 py-1">
                      <input aria-label={t("spark.obsAria", { row: i + 1 })} value={obs[i] ?? ""} onChange={(e) => setObs((s) => ({ ...s, [i]: e.target.value }))} className="w-full rounded border border-slate-300 px-1 py-0.5 text-[13px]" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </li>
        )}
        <li>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-600">{td02("spark.inference")}</span>
            <textarea data-testid="spark-explanation" value={explanation} onChange={(e) => setExplanation(e.target.value)} className={`${input} mt-1 min-h-16`} />
          </label>
        </li>
      </ol>
      {!step.domainTask!.scored && <UnscoredNote />}
      <button type="button" className={btn} onClick={() => onRespond({ prediction, observations: obs, explanation })}>{t("check")}</button>
    </div>
  );
}

/* Chrono sequence — up/down buttons + keyboard, never drag-only. */
export function ChronoSequenceSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const [order, setOrder] = React.useState<string[]>([...(step.domainTask!.payload as { events: string[] }).events]);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    setOrder((s) => { const n = [...s]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  };
  return (
    <div data-testid="chrono-seq" className={card}>
      <p className="text-[13px] font-bold text-slate-600">{t("chrono.seqHint")}</p>
      <ol className="mt-2 flex flex-col gap-1">
        {order.map((ev, i) => (
          <li key={ev} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 shadow-sm">
            <span className="w-5 text-center text-[12px] font-extrabold text-slate-500">{i + 1}</span>
            <span className="flex-1 text-[13px] font-bold text-slate-800">{ev}</span>
            <button type="button" aria-label={t("moveUp", { item: ev })} disabled={i === 0} onClick={() => move(i, -1)} className="rounded px-2 py-0.5 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-30">↑</button>
            <button type="button" aria-label={t("moveDown", { item: ev })} disabled={i === order.length - 1} onClick={() => move(i, 1)} className="rounded px-2 py-0.5 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-30">↓</button>
          </li>
        ))}
      </ol>
      <button type="button" className={btn} onClick={() => onRespond({ order })}>{t("check")}</button>
    </div>
  );
}

/* Chrono source — compare two sources side by side. */
export function ChronoSourceSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const td02 = useTranslations("redteamD02");
  const { sources = [] } = step.domainTask!.payload as { sources?: { id: string; title: string; snippet?: string }[] };
  const [note, setNote] = React.useState("");
  if (sources.length === 0) {
    return (
      <div data-testid="chrono-src" className={card}>
        <p role="status" data-testid="chrono-src-unavailable" className="text-[13px] font-semibold text-slate-700">
          {td02("chrono.unavailable")}
        </p>
        <button type="button" className={btn} disabled>{t("check")}</button>
      </div>
    );
  }
  return (
    <div data-testid="chrono-src" className={card}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sources.map((src) => (
          <article key={src.id} data-testid={`chrono-src-${src.id}`} className="rounded-lg bg-white p-3 shadow-sm">
            <h4 className="text-[13px] font-extrabold text-slate-800">{src.title}</h4>
            {src.snippet ? (
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">{src.snippet}</p>
            ) : (
              <p className="mt-1 text-[12px] font-semibold text-slate-500">{td02("chrono.excerptUnavailable")}</p>
            )}
          </article>
        ))}
      </div>
      <label className="mt-2 block">
        <span className="text-[12px] font-bold text-slate-600">{t("chrono.compareLabel")}</span>
        <textarea data-testid="chrono-src-note" value={note} onChange={(e) => setNote(e.target.value)} className={`${input} mt-1 min-h-14`} />
      </label>
      {!step.domainTask!.scored && <UnscoredNote />}
      <button type="button" className={btn} onClick={() => onRespond({ comparison: note, sourceIds: sources.map((s) => s.id) })}>{t("check")}</button>
    </div>
  );
}

/* Atlas map — route nodes in order + always-available text-steps alternative. */
export function AtlasMapSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const p = step.domainTask!.payload as { routeNodes?: { id: string; label: string }[]; textSteps?: string[] };
  const nodes = p.routeNodes ?? [];
  const [order, setOrder] = React.useState<string[]>(nodes.map((n) => n.id));
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    setOrder((s) => { const n = [...s]; [n[i], n[j]] = [n[j], n[i]]; return n; });
  };
  return (
    <div data-testid="atlas-map" className={card}>
      {nodes.length > 0 ? (
        <ol className="flex flex-col gap-1">
          {order.map((id, i) => (
            <li key={id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 shadow-sm">
              <span className="w-5 text-center text-[12px] font-extrabold text-emerald-600">{i + 1}</span>
              <span className="flex-1 text-[13px] font-bold text-slate-800">{labelOf(id)}</span>
              <button type="button" aria-label={t("moveUp", { item: labelOf(id) })} disabled={i === 0} onClick={() => move(i, -1)} className="rounded px-2 py-0.5 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-30">↑</button>
              <button type="button" aria-label={t("moveDown", { item: labelOf(id) })} disabled={i === order.length - 1} onClick={() => move(i, 1)} className="rounded px-2 py-0.5 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 disabled:opacity-30">↓</button>
            </li>
          ))}
        </ol>
      ) : null}
      {p.textSteps && p.textSteps.length > 0 && (
        <div className={nodes.length ? "mt-3" : ""}>
          <p className="text-[12px] font-bold text-slate-600">{t("atlas.textAlt")}</p>
          <ol data-testid="atlas-text-steps" className="mt-1 list-decimal pl-5 text-[13px] font-bold text-slate-700">
            {p.textSteps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
      )}
      <button type="button" className={btn} onClick={() => onRespond({ route: order })}>{t("check")}</button>
    </div>
  );
}

/* Cadence beat — tap N beats; Cadence note — pick the note names. */
export function CadenceBeatSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const { beats, bpm } = step.domainTask!.payload as { beats: number; bpm?: number };
  const [taps, setTaps] = React.useState<number[]>([]);
  return (
    <div data-testid="cadence-beat" className={card}>
      <p className="text-[14px] font-extrabold text-slate-800">{t("cadence.beatPrompt", { count: beats })}</p>
      {bpm && <p className="text-[12px] font-bold text-slate-500">{t("cadence.bpm", { bpm })}</p>}
      <button
        type="button"
        data-testid="cadence-tap"
        aria-live="polite"
        onClick={() => setTaps((s) => (s.length < beats ? [...s, Date.now()] : s))}
        onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setTaps((s) => (s.length < beats ? [...s, Date.now()] : s)); } }}
        className="mt-3 h-16 w-16 rounded-full bg-rose-500 text-[15px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-300 disabled:opacity-50"
      >
        {t("cadence.tap")}
      </button>
      <p aria-live="polite" className="mt-2 text-[13px] font-bold text-slate-600">{t("cadence.tapCount", { done: taps.length, total: beats })}</p>
      <button type="button" className={btn} disabled={taps.length < beats} onClick={() => onRespond({ tapOffsetsMs: taps.map((t0, i) => (i === 0 ? 0 : t0 - taps[0])) })}>{t("check")}</button>
    </div>
  );
}

export function CadenceNoteSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const { notes } = step.domainTask!.payload as { notes: string[] };
  const [picked, setPicked] = React.useState<string[]>([]);
  return (
    <div data-testid="cadence-note" className={card}>
      <p className="text-[14px] font-extrabold text-slate-800">{t("cadence.notePrompt")}</p>
      <div role="group" aria-label={t("cadence.noteAria")} className="mt-2 flex flex-wrap gap-2">
        {notes.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={picked.includes(n)}
            onClick={() => setPicked((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]))}
            className="rounded-lg border-2 border-rose-200 bg-white px-4 py-2 text-[15px] font-extrabold text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 aria-pressed:border-rose-500 aria-pressed:bg-rose-50"
          >
            {n}
          </button>
        ))}
      </div>
      <button type="button" className={btn} disabled={picked.length === 0} onClick={() => onRespond({ notes: picked })}>{t("check")}</button>
    </div>
  );
}

/* Vigor — health scenario + unscored participation. */
export function VigorHealthSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const p = step.domainTask!.payload as { topic?: string; choices?: string[]; unscoredParticipation?: boolean };
  const [choice, setChoice] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  return (
    <div data-testid="vigor-health" className={card}>
      {p.topic && <p className="text-[14px] font-extrabold text-slate-800">{p.topic}</p>}
      {p.choices && (
        <div role="radiogroup" aria-label={t("vigor.choiceAria")} className="mt-2 flex flex-col gap-1">
          {p.choices.map((c) => (
            <label key={c} className="flex items-center gap-2 text-[13px] font-bold text-slate-700">
              <input type="radio" name="vigor" value={c} checked={choice === c} onChange={() => setChoice(c)} />
              {c}
            </label>
          ))}
        </div>
      )}
      <label className="mt-2 block">
        <span className="text-[12px] font-bold text-slate-600">{t("vigor.noteLabel")}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} className={`${input} mt-1 min-h-14`} />
      </label>
      <UnscoredNote />
      <button type="button" className={btn} onClick={() => onRespond({ choice, note, participation: true })}>{t("share")}</button>
    </div>
  );
}

/* Forge — build → test → revise; outcome vs process kept distinct. */
export function ForgeSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const p = step.domainTask!.payload as { sections?: string[]; steps?: string[] };
  const items = p.sections ?? p.steps ?? [];
  const isOutline = step.domainTask!.schema === "FRG-OUT@v1";
  const [build, setBuild] = React.useState<Record<string, string>>({});
  const [testNote, setTestNote] = React.useState("");
  const [revise, setRevise] = React.useState("");
  return (
    <div data-testid="forge" className={card}>
      <ol className="flex flex-col gap-3">
        <li>
          <span className="text-[12px] font-bold text-slate-600">{isOutline ? t("forge.outlineLabel") : t("forge.buildLabel")}</span>
          {items.map((it) => (
            <label key={it} className="mt-1 block">
              <span className="text-[12px] font-bold text-slate-500">{it}</span>
              <input value={build[it] ?? ""} onChange={(e) => setBuild((s) => ({ ...s, [it]: e.target.value }))} className={`${input} mt-0.5`} />
            </label>
          ))}
        </li>
        <li>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-600">{t("forge.testLabel")}</span>
            <textarea data-testid="forge-test" value={testNote} onChange={(e) => setTestNote(e.target.value)} className={`${input} mt-1 min-h-12`} />
          </label>
        </li>
        <li>
          <label className="block">
            <span className="text-[12px] font-bold text-slate-600">{t("forge.reviseLabel")}</span>
            <textarea data-testid="forge-revise" value={revise} onChange={(e) => setRevise(e.target.value)} className={`${input} mt-1 min-h-12`} />
          </label>
        </li>
      </ol>
      {!step.domainTask!.scored && <UnscoredNote />}
      <button type="button" className={btn} onClick={() => onRespond({ build, testNote, revise })}>{t("check")}</button>
    </div>
  );
}

/* Compass — picture+word cards in sequence, with undo. */
export function CompassSeqSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const { steps } = step.domainTask!.payload as { steps: string[] };
  const [placed, setPlaced] = React.useState<string[]>([]);
  const remaining = steps.filter((s) => !placed.includes(s));
  return (
    <div data-testid="compass-seq" className={card}>
      <p className="text-[13px] font-bold text-slate-600">{t("compass.hint")}</p>
      <ol data-testid="compass-placed" aria-live="polite" className="mt-2 flex min-h-8 flex-wrap gap-1 rounded-lg bg-white p-2">
        {placed.map((s, i) => (
          <li key={s} className="rounded-lg bg-emerald-50 px-3 py-1.5 text-[13px] font-extrabold text-emerald-800">{i + 1}. {s}</li>
        ))}
      </ol>
      <div role="group" aria-label={t("compass.cardsAria")} className="mt-2 flex flex-wrap gap-2">
        {remaining.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setPlaced((p0) => [...p0, s])}
            className="rounded-xl border-2 border-amber-200 bg-white px-4 py-3 text-[14px] font-bold text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            {s}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" data-testid="compass-undo" disabled={placed.length === 0} onClick={() => setPlaced((p0) => p0.slice(0, -1))} className="rounded-full border border-slate-300 px-4 py-1.5 text-[12px] font-bold text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-40">
          {t("undo")}
        </button>
        <button type="button" className={btn} disabled={remaining.length > 0} onClick={() => onRespond({ order: placed })}>{t("check")}</button>
      </div>
    </div>
  );
}

/* Harmony — multi-answer feeling identification; the share step is optional
   and routes to the existing safety flow (/learner/calm) — never required. */
export function HarmonyFeelingsSurface({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const router = useRouter();
  const { items } = step.domainTask!.payload as { items: { id: string; label: string }[]; multiAnswer: true; shareSkippable: true };
  const [picked, setPicked] = React.useState<string[]>([]);
  return (
    <div data-testid="harmony-feelings" className={card}>
      <p className="text-[14px] font-extrabold text-slate-800">{t("harmony.prompt")}</p>
      <div role="group" aria-label={t("harmony.itemsAria")} className="mt-2 flex flex-wrap gap-2">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            aria-pressed={picked.includes(it.id)}
            onClick={() => setPicked((s) => (s.includes(it.id) ? s.filter((x) => x !== it.id) : [...s, it.id]))}
            className="rounded-xl border-2 border-pink-200 bg-white px-4 py-2.5 text-[14px] font-bold text-pink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 aria-pressed:border-pink-500 aria-pressed:bg-pink-50"
          >
            {it.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[12px] font-bold text-slate-500">{t("harmony.shareSkip")}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          data-testid="harmony-share"
          onClick={() => router.push("/learner/calm?from=harmony")}
          className="rounded-full border border-pink-300 px-4 py-1.5 text-[12px] font-bold text-pink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
        >
          {t("harmony.share")}
        </button>
        <button type="button" className={btn} disabled={picked.length === 0} onClick={() => onRespond({ selected: picked })}>{t("check")}</button>
      </div>
      {!step.domainTask!.scored && <UnscoredNote />}
    </div>
  );
}
