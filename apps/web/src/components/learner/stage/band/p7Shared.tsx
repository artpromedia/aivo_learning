"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { LocaleNumberInput } from "../kit";
import { controlStyle, registerSurface, targetStyle } from "../kit/kitStyles";
import type { SupportLadder } from "./useSupportLadder";
import "./p7.css";

export type P7Level = "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
export interface P7Props {
  scene: ClientSceneSpec;
  register: AgeBand;
  ladder: SupportLadder;
  awaitingNext: boolean;
  level?: P7Level;
  prefersReducedMotion?: boolean;
  readAloud?: (text: string) => void;
}
export const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";
export function Button({ register, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { register: AgeBand }) {
  return <button {...props} type="button" data-register-target={register} className={`${focus} ${props.className ?? ""}`} style={{ ...targetStyle(register), ...controlStyle, ...(props.className?.includes("p7-primary") ? { backgroundColor: "var(--action-bg)", color: "var(--action-fg)" } : {}), ...props.style }} />;
}
export function useP7(props: P7Props) {
  const t = useTranslations("learner.lesson.stage.band.p7");
const [status, setStatus] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const locked = props.ladder.resolved || props.ladder.pending || props.awaitingNext;
  const landing = props.ladder.hostLanding;
  React.useEffect(() => { if (landing) setStatus(landing.message); }, [landing]);
  const submit = async (response: SceneResponse) => {
    if (locked) return;
    const before = status;
    setStatus(t("checking"));
    const result = await props.ladder.landed(response, { wrongMessage: props.scene.oops ?? t("retry") });
    if (result === "dropped") setStatus(before);
    else if (result === "unverified") setStatus(props.ladder.unverifiedMessage);
    else if (result === "right") setStatus(props.ladder.serverFeedback() ?? t("submitted"));
    else { setTried(true); setStatus(props.scene.oops ?? t("retry")); }
  };
  return { t, status, setStatus, tried, locked, submit };
}
export function Surface({ props, status, children, tried = false }: { props: P7Props; status: string; children: React.ReactNode; tried?: boolean }) {
  const t = useTranslations("learner.lesson.stage.band.p7");
  const ref = React.useRef<HTMLElement>(null);
  const [scan, setScan] = React.useState("");
  const scanIndex = React.useRef(-1);
  const scanTarget = React.useRef<HTMLElement | null>(null);
  const next = () => {
    const targets = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)") ?? []).filter(e => !e.closest("[data-scan-controls]"));
    if (!targets.length) return;
    scanTarget.current?.removeAttribute("data-scanned");
    scanIndex.current = (scanIndex.current + 1) % targets.length;
    const target = targets[scanIndex.current];
    scanTarget.current = target;
    target.dataset.scanned = "true";
    setScan(target.getAttribute("aria-label") ?? target.textContent ?? "");
  };
  return <section ref={ref} className="p7-surface" aria-label={props.scene.title ?? props.scene.prompt} data-register={props.register} data-level={props.level ?? "STANDARD"} style={registerSurface(props.register)}>
<h3 className="p7-prompt">{props.scene.prompt}</h3>
    {props.register === "prek2" && props.readAloud && <Button register={props.register} onClick={() => props.readAloud?.(props.scene.prompt)}>{t("hear")}</Button>}
    {props.level === "PRE_SYMBOLIC" ? <p>{t("preSymbolic")}</p> : <>
      {props.level === "NON_VERBAL" && <div data-scan-controls><p>{t("partner")}</p><Button register={props.register} onClick={next}>{t("scanNext")}</Button><Button register={props.register} onClick={() => { if (scanTarget.current?.isConnected) { scanTarget.current.click(); if (scanTarget.current instanceof HTMLInputElement || scanTarget.current instanceof HTMLTextAreaElement) scanTarget.current.focus(); } }}>{t("scanSelect")}</Button><p role="status" aria-live="polite">{scan && t("highlighted", { label: scan })}</p></div>}
      <fieldset disabled={props.ladder.resolved || props.ladder.pending || props.awaitingNext} className="min-w-0 border-0 p-0" style={{ display: "grid", gap: "var(--space-3)", opacity: tried ? 0.7 : 1 }} onChange={() => scanTarget.current?.removeAttribute("data-scanned")}>
        {children}
      </fieldset>
    </>}
<p className={status ? "p7-feedback" : "sr-only"} role="status" aria-live="polite">{status}</p>
  </section>;
}
export type Option = { id: string; label: string; glyph?: string; value?: string | number };
export const patternGlyph = { dots: "⠿", stripes: "╱╱", grid: "▦", plain: "□" };
export function Options({ props, label, options, selected, onSelect, multi = false }: { props: P7Props; label: string; options: Option[]; selected?: string[]; onSelect: (option: Option) => void; multi?: boolean }) {
  const t = useTranslations("learner.lesson.stage.band.p7");
  const [page, setPage] = React.useState(0);
  const size = props.register === "prek2" || props.level === "SUPPORTED" ? 4 : 12;
  const start = Math.min(page * size, Math.max(0, Math.ceil(options.length / size) - 1) * size);
  const shown = options.slice(start, start + size);
  return <div><div role={multi ? "group" : "radiogroup"} aria-label={label} className="flex flex-wrap gap-2" onKeyDown={event => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  }}>
    {shown.map(option => <Button key={option.id} register={props.register} role={multi ? "checkbox" : "radio"} aria-checked={selected?.includes(option.id) ?? false} onClick={() => onSelect(option)} style={{ background: selected?.includes(option.id) ? "var(--brand-wash)" : "var(--card)" }}>
      {(option.glyph || props.level === "LOW_VERBAL" || props.register === "prek2") && <span aria-hidden="true">{option.glyph ?? "◆"} </span>}{option.label}
    </Button>)}
  </div><p className="sr-only" role="status" aria-live="polite">{selected?.some(Boolean) && t("selection", { value: options.filter(o => selected.includes(o.id)).map(o => o.label).join(", ") })}</p>{options.length > size && <div className="flex gap-2"><Button register={props.register} disabled={start === 0} onClick={() => setPage(Math.max(0, page - 1))}>{t("previous")}</Button><Button register={props.register} disabled={start + size >= options.length} onClick={() => setPage(page + 1)}>{t("next")}</Button></div>}</div>;
}
export interface Question { id: string; prompt: string; type: string; options?: string[]; multi?: boolean; help?: string }
export function Questions({ props, questions, assigned, setAssigned, choices }: { props: P7Props; questions: Question[]; assigned: Record<string, string | number>; setAssigned: React.Dispatch<React.SetStateAction<Record<string, string | number>>>; choices: (q: Question) => Option[] }) {
  const locale = useLocale();
  const t = useTranslations("learner.lesson.stage.band.p7");
  const [index, setIndex] = React.useState(0);
  const [numbers, setNumbers] = React.useState<Record<string, string>>({});
  const one = props.level === "SUPPORTED" || props.register === "prek2";
  const visible = one ? questions.slice(index, index + 1) : questions;
  const set = (id: string, value: string | number) => setAssigned(prev => ({ ...prev, [id]: value }));
  return <>{visible.map(q => <div key={q.id} className="grid gap-2">{q.help && <p>{q.help}</p>}{q.type === "number" ? null : <p>{q.prompt}</p>}{q.type === "number" ? <>
    <LocaleNumberInput register={props.register} locale={locale} label={q.prompt} value={numbers[q.id] ?? String(assigned[q.id] ?? "")} onChange={value => {
      setNumbers(p => ({ ...p, [q.id]: value }));
      const result = parseLocaleNumber(value, locale);
      setAssigned(p => { const next = { ...p }; if (value.trim() && result.ok) next[q.id] = result.value; else delete next[q.id]; return next; });
    }} />
    <div className="flex gap-2">{[-1, 1].map(delta => <Button key={delta} register={props.register} aria-label={t(delta < 0 ? "decrease" : "increase", { label: q.prompt })} onClick={() => { const value = Number(assigned[q.id] ?? 0) + delta; set(q.id, value); setNumbers(p => ({ ...p, [q.id]: new Intl.NumberFormat(locale).format(value) })); }}>{delta < 0 ? "−" : "+"}</Button>)}</div>
  </> : <Options key={q.id} props={props} label={q.prompt} multi={q.multi} options={q.type === "choice" ? (q.options ?? []).map((label, i) => ({ id: String(i), label, value: i })) : choices(q)} selected={q.multi ? String(assigned[q.id] ?? "").split(",") : [String(assigned[q.id] ?? "")]} onSelect={option => {
    if (q.multi) { const values = new Set(String(assigned[q.id] ?? "").split(",").filter(Boolean)); if (values.has(option.id)) values.delete(option.id); else values.add(option.id); set(q.id, [...values].sort().join(",")); }
    else set(q.id, option.value ?? option.id);
  }} />}</div>)}{one && questions.length > 1 && <div className="flex gap-2"><Button register={props.register} disabled={index === 0} onClick={() => setIndex(index - 1)}>{t("previous")}</Button><Button register={props.register} disabled={index >= questions.length - 1} onClick={() => setIndex(index + 1)}>{t("next")}</Button></div>}</>;
}
export function AssignmentBoard({ props, items, bins, extra, children }: { props: P7Props; items: Option[]; bins: Option[]; extra?: Question[]; children?: React.ReactNode }) {
  const ui = useP7(props);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const [selected, setSelected] = React.useState<Option | null>(null);
  const [itemIndex, setItemIndex] = React.useState(0);
  const [links, setLinks] = React.useState(false);
  const supported = props.level === "SUPPORTED";
  const sequence = props.scene.bandActivity?.kind === "timeline" && props.scene.bandActivity.mode !== "then-now";
  return <Surface props={props} status={ui.status} tried={ui.tried}>{children}{!links && <>
    <p>{ui.t("tapPlace")}</p>
    <div className="p7-tray"><Options props={props} label={ui.t("items")} options={selected ? [selected] : supported ? items.slice(itemIndex, itemIndex + 1) : items} selected={selected ? [selected.id] : []} onSelect={setSelected} /></div>
    <div className="p7-destinations" role={selected ? "radiogroup" : "group"} aria-label={ui.t("destination")}>
      {bins.map((bin, index) => <Button key={bin.id} register={props.register} role={selected ? "radio" : "button"} disabled={!selected} aria-label={bin.label} aria-checked={selected ? assigned[selected.id] === bin.id : undefined} className="p7-destination" style={{ minHeight: `calc(var(--register-${props.register}-target) * 2)`, border: "2px dashed var(--border-default)", padding: "var(--space-3)" }} onClick={() => {
        if (!selected) return;
        const next = { ...assigned, [selected.id]: bin.id }; setAssigned(next); ui.setStatus(ui.t("placed", { item: selected.label, place: bin.label })); setSelected(null);
        if (supported) { setItemIndex(Math.min(items.length - 1, itemIndex + 1)); if (extra && items.every(item => next[item.id] !== undefined)) setLinks(true); }
      }}>
        <span className="p7-destination-heading"><span aria-hidden="true">{sequence ? index + 1 : patternGlyph[(bin as Option & { pattern?: keyof typeof patternGlyph }).pattern ?? "plain"]}</span> {bin.label} <span>({items.filter(item => assigned[item.id] === bin.id).length})</span></span>
        <span className="p7-chips">{items.filter(item => assigned[item.id] === bin.id).map(item => <span className="p7-chip" key={item.id}>{item.glyph} {item.label}</span>)}</span>
      </Button>)}
    </div>
    {selected && <Button register={props.register} onClick={() => setSelected(null)}>{ui.t("back")}</Button>}
    {supported && !selected && <div className="flex gap-2"><Button register={props.register} disabled={itemIndex === 0} onClick={() => setItemIndex(itemIndex - 1)}>{ui.t("previous")}</Button><Button register={props.register} disabled={itemIndex === items.length - 1} onClick={() => setItemIndex(itemIndex + 1)}>{ui.t("next")}</Button></div>}
  </>}
    {extra && (!supported || links) && <><Questions props={props} questions={extra} assigned={assigned} setAssigned={setAssigned} choices={() => [{ id: "because", label: ui.t("because") }, { id: "so", label: ui.t("so") }]} />{supported && <Button register={props.register} onClick={() => setLinks(false)}>{ui.t("back")}</Button>}</>}
    <Button className="p7-primary" register={props.register} disabled={items.some(item => assigned[item.id] === undefined) || extra?.some(q => assigned[q.id] === undefined)} onClick={() => void ui.submit({ assigned })}>{ui.t("check")}</Button>
  </Surface>;
}
