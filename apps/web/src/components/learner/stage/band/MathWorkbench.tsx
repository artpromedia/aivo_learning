"use client";

import * as React from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import { functionFormula, geometryDimensions, initialMathWork, mathControls, mathRows, notationText, summarizeData, type MathWorkbench as MathConfig, type Notation, type SceneResponse } from "@aivo/content-pack/client";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { DEFAULT_MATH_KEYPAD_LABELS, MathKeypad, applyMathKeypadKey, type MathKeypadLabels } from "@aivo/learner-ui";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { WorkbenchFrame, Stepper, LocaleNumberInput } from "../kit";
import { controlStyle, targetStyle } from "../kit/kitStyles";
import { MathDiagram } from "./MathDiagram";
import { P3Messages } from "./P3Messages";

function readLocaleDecimalSeparator(locale: string): string {
  const part = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === "decimal")?.value;
  return part && part.length === 1 ? part : ".";
}

function readOptionalKeypadLabels(messages: unknown): Partial<MathKeypadLabels> {
  const m = messages as { learner?: { lesson?: { stage?: { mathKeypad?: Partial<MathKeypadLabels> } } } } | undefined;
  return m?.learner?.lesson?.stage?.mathKeypad ?? DEFAULT_MATH_KEYPAD_LABELS;
}

export interface MathWorkbenchProps {
  activity: MathConfig;
  register: AgeBand;
  prompt: string;
  locked?: boolean;
  status?: string;
  level?: string;
  onSubmit: (response: SceneResponse) => void;
  onHint?: () => void;
  previewPhases?: boolean;
  isCheck?: boolean;
}

export function MathWorkbench(props: MathWorkbenchProps) {
  return <P3Messages><MathWorkbenchInner {...props} /></P3Messages>;
}

function MathWorkbenchInner({ activity, register, prompt, locked = false, status, level = "STANDARD", onSubmit, onHint, previewPhases = false, isCheck = false }: MathWorkbenchProps) {
  const t = useTranslations("learningPatterns.p3");
  const messages = useMessages();
  const locale = useLocale();
  const decimalGlyph = React.useMemo(() => readLocaleDecimalSeparator(locale), [locale]);
  const keypadLabels = React.useMemo(() => readOptionalKeypadLabels(messages), [messages]);
  const model = activity.model;
  const [work, setWork] = React.useState(() => initialMathWork(model));
  const [answer, setAnswer] = React.useState("");
  const [steps, setSteps] = React.useState<string[]>([]);
  const [paused, setPaused] = React.useState(false);
  const [view, setView] = React.useState("teach");
  const [notation, setNotation] = React.useState<Notation>({ kind: "fraction", first: 1, second: 2 });
  const [scan, setScan] = React.useState(0);
  const [note, setNote] = React.useState("");
  const [reflection, setReflection] = React.useState("");
  const rows = mathRows(model, work);
  const number = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: activity.precision }).format(Object.is(value, -0) ? 0 : value);
  const stateDescription = rows.map(row => `${["left","right","sin","cos"].includes(row.label) ? t(row.label) : row.label}: ${number(row.x)}, ${row.y === null ? t("undefined") : number(row.y)}`).join("; ") + (model.mode === "function" ? `; f(u) = ${functionFormula(model.family)}; a=${work.a}, b=${work.b}, h=${work.h}, k=${work.k}; x ∈ [−6,6], y ∈ [−6,6]; ${t("target")}: ${model.points.map(point=>point.join(", ")).join("; ")}` : model.mode === "statistics" ? `; min=${number(summarizeData(model.data).min)}, Q1=${number(summarizeData(model.data).q1)}, Q2=${number(summarizeData(model.data).median)}, Q3=${number(summarizeData(model.data).q3)}, max=${number(summarizeData(model.data).max)}` : "");
  const description = t("description", { pattern: t(`${model.mode}Title`), state: stateDescription });
  const parsed = parseLocaleNumber(answer, locale);
  const buttonStyle = { ...controlStyle, ...targetStyle(register), padding: "var(--space-2) var(--space-3)" };
  const proofCards = model.mode === "proof" ? model.cards : [];
  const chooseCard = (id: string) => { if (!steps.includes(id)) setSteps([...steps, id]); };
  const response = (): SceneResponse => model.mode === "proof" ? { values: {}, proofSteps: steps } : model.mode === "function" ? { values: work } : model.mode === "equation" ? { values: { x: work.x } } : { values: { value: parsed.ok ? parsed.value : NaN } };
  const canSubmit = !locked && (model.mode === "proof" ? steps.length > 0 : model.mode === "function" || model.mode === "equation" || parsed.ok);

  return <WorkbenchFrame register={register} title={t(`${model.mode}Title`)}>
    <div data-p3-pattern={model.mode} data-level={level}>
      <p>{prompt}</p>
      <p>{t(activity.calculator === "allowed" ? "calculatorAllowed" : "calculatorNotAllowed")}</p>
      {previewPhases && <nav aria-label={t("phases")} style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", marginBlockEnd: "var(--space-4)" }}>
        {["teach", "guided", "independent", "checkPhase", "reflection"].map(phase => <button key={phase} type="button" style={buttonStyle} aria-pressed={view === phase} onClick={() => setView(phase)}>{t(phase)}</button>)}
      </nav>}
      {previewPhases && view === "teach" && <p>{t(`${model.mode}Worked`)}</p>}
      {view === "reflection" && <label>{t("reflectionPrompt")}<textarea value={reflection} onChange={e=>setReflection(e.target.value)} style={{ ...buttonStyle, width: "100%" }} /></label>}
      <button type="button" style={buttonStyle} onClick={() => setPaused(!paused)}>{t(paused ? "resume" : "break")}</button>
      {paused ? <p role="status">{t("retained")}</p> : <fieldset disabled={locked} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <legend className="sr-only">{t("tools")}</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 18rem), 1fr))", gap: `var(--register-${register}-gap)`, marginBlock: "var(--space-4)" }}>
          <section aria-label={t("diagram")}>
            {model.mode !== "proof" && <MathDiagram model={model} work={work} description={description} />}
            <p aria-live="polite" data-testid="math-description">{description}</p>
            {model.mode === "rational" && <p dir="ltr">{model.left} + {model.right} = ?<br />{t("zeroPairs", { count: model.left * model.right < 0 ? Math.min(Math.abs(model.left), Math.abs(model.right)) : 0 })}</p>}
            {model.mode === "equation" && <p dir="ltr">{model.leftCoefficient}x + {model.leftConstant} = {model.rightCoefficient}x + {model.rightConstant}</p>}
            {model.mode === "function" && <p dir="ltr">y = a·f(b(x − h)) + k; f(u) = {functionFormula(model.family)}<br />{t("target")}: {model.points.map(point => `(${point.join(", ")})`).join("; ")}</p>}
            {model.mode === "statistics" && <p>{t("spread", { median: number(summarizeData(model.data).median), mad: number(summarizeData(model.data).mad) })}</p>}
            {model.mode === "geometry" && <p><span>{t(model.shape)}: </span><bdi dir="ltr">{geometryDimensions(model).map(number).join(" × ")}</bdi></p>}
            {model.mode === "probability" && <p>{t("sampleSpace", { favourable: model.favourable, total: model.outcomes, trials: work.trials ?? 0 })}</p>}
            {rows.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse" }} aria-label={t("table")}>
              <caption>{t("table")}</caption><thead><tr><th scope="col">{t("item")}</th><th scope="col">x</th><th scope="col">y</th></tr></thead>
              <tbody>{rows.map((row, i) => <tr key={i}><th scope="row">{["left","right","sin","cos"].includes(row.label) ? t(row.label) : row.label}</th><td>{number(row.x)}</td><td>{row.y === null ? t("undefined") : number(row.y)}</td></tr>)}</tbody>
            </table>}
          </section>
          <section aria-label={t("work")} style={{ display: "grid", gap: "var(--space-3)", alignContent: "start" }}>
            {mathControls(model).map(field => <div key={field.key}>
              <p>{t(field.key)}</p><Stepper register={register} label={t(field.key)} value={work[field.key]} min={field.min} max={field.max} step={field.key === "angle" ? 15 : 1} onChange={value => setWork({ ...work, [field.key]: value })} />
            </div>)}
            {model.mode === "probability" && <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <button type="button" disabled={(work.trials ?? 0) >= 1000} style={buttonStyle} onClick={() => setWork({ trials: Math.min(1000, (work.trials ?? 0) + 1) })}>{t("stepTrial")}</button>
              <button type="button" style={buttonStyle} onClick={() => setWork({ trials: 0 })}>{t("resetTrials")}</button>
            </div>}
            {model.mode === "proof" ? <>
              <div role="group" aria-label={t("proofCards")} style={{ display: "grid", gap: "var(--space-2)" }}>
                {proofCards.map(card => <button key={card.id} type="button" style={buttonStyle} aria-pressed={steps.includes(card.id)} disabled={steps.includes(card.id)} onClick={() => chooseCard(card.id)}>{card.statement} — {card.reason}</button>)}
              </div>
              {level === "NON_VERBAL" && <div><button type="button" style={buttonStyle} onClick={() => setScan((scan + 1) % proofCards.length)}>{t("nextChoice")}</button><button type="button" style={buttonStyle} disabled={steps.includes(proofCards[scan].id)} onClick={() => chooseCard(proofCards[scan].id)}>{t("selectChoice")}: {proofCards[scan].statement}</button></div>}
              <ol aria-label={t("proofOrder")}>{steps.map(id => <li key={id}>{proofCards.find(card => card.id === id)?.statement}</li>)}</ol>
              <button type="button" style={buttonStyle} disabled={!steps.length} onClick={() => setSteps(steps.slice(0,-1))}>{t("undo")}</button>
            </> : model.mode !== "function" && model.mode !== "equation" && <>
              <LocaleNumberInput register={register} locale={locale} label={t("answer", { precision: activity.precision })} value={answer} onChange={setAnswer} />
              <MathKeypad
                audience="learner"
                register={register}
                disabled={locked}
                decimalGlyph={decimalGlyph}
                capabilities={{ fractions: false, parentheses: false }}
                labels={keypadLabels}
                testId="math-workbench-keypad"
                onKey={(key) => setAnswer((prev) => applyMathKeypadKey(prev, key, { decimalSeparator: decimalGlyph }))}
              />
            </>}
            <label>{t("workNote")}<textarea value={note} onChange={e=>setNote(e.target.value)} style={{ ...buttonStyle, width: "100%" }} /></label>
            {!isCheck && view !== "checkPhase" && onHint && <button type="button" style={buttonStyle} onClick={onHint}>{t("hint")}</button>}
            <button type="button" style={buttonStyle} disabled={!canSubmit} onClick={() => onSubmit(response())}>{t("submit")}</button>
          </section>
        </div>
      </fieldset>}
      <p role="status">{status ?? t("unverified")}</p>
      <details><summary style={buttonStyle}>{t("notation")}</summary>
        <label>{t("notationType")}<select style={buttonStyle} value={notation.kind} onChange={e => setNotation({...notation, kind:e.target.value as Notation["kind"]})}>{["fraction","power","root","subscript"].map(kind => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>
        <Stepper register={register} label={t("first")} min={-12} max={12} value={notation.first} onChange={first=>setNotation({...notation,first})} />
        {notation.kind !== "root" && <Stepper register={register} label={t("second")} min={notation.kind === "fraction" ? 1 : -12} max={12} value={notation.second} onChange={second=>setNotation({...notation,second})} />}
        <output dir="ltr" aria-label={t(`spoken${notation.kind}`, {first:number(notation.first),second:number(notation.second)})}>{notationText(notation)}</output>
      </details>
    </div>
  </WorkbenchFrame>;
}
