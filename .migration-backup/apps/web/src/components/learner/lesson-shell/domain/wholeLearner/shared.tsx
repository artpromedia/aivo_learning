"use client";

import * as React from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import type { DomainTaskCtx } from "../index";
import { DomainFrame, ScanControls, useDomainVariant } from "../domainKit";
import { controlStyle, targetStyle } from "../../../stage/kit/kitStyles";

const WholeContext = React.createContext<DomainTaskCtx | null>(null);
export function useWhole() {
  const ctx = React.useContext(WholeContext);
  if (!ctx) throw new Error("Whole learner context required");
  const derived = useDomainVariant(ctx);
  const variant = ctx.variant ?? derived;
  const t = useTranslations("domain.wholeLearner");
  const locale = useLocale();
  return { ctx, variant, t, locale };
}
export function WholeFrame({ ctx, children }: { ctx: DomainTaskCtx; children: React.ReactNode }) {
  return <WholeContext.Provider value={ctx}><Frame>{children}</Frame></WholeContext.Provider>;
}
function Frame({ children }: { children: React.ReactNode }) {
  const { ctx, variant, t } = useWhole();
  const schema = ctx.step.domainTask!.schema;
  const payload = ctx.step.domainTask!.payload as { sensitivity?: string; districtApproved?: boolean };
  const blocked = schema === "VIG-LIT@v1" && payload.sensitivity === "sensitive" && payload.districtApproved !== true;
  const unscored = schema.startsWith("HAR-") || schema.startsWith("MUSE-") || !ctx.step.domainTask!.scored;
  const [hint, setHint] = React.useState(0);
  return (
    <DomainFrame variant={variant} title={t(`titles.${schema.split("@")[0]}`)} prompt={blocked ? undefined : ctx.step.prompt} testId="whole-learner">
      <div data-whole-schema={schema} data-register-layout={variant.register} data-reduced-motion={ctx.reducedMotion ?? false} style={{ display: "grid", gap: `var(--register-${variant.register}-gap)` }}>
        <style>{`[data-whole-schema] .whole-board { display:grid; gap:var(--register-${variant.register}-gap); grid-template-columns:${variant.register === "g912" ? "repeat(auto-fit,minmax(min(100%,18rem),1fr))" : variant.register === "g68" ? "repeat(auto-fit,minmax(min(100%,22rem),1fr))" : "1fr"}; } [data-whole-schema] button:focus-visible,[data-whole-schema] textarea:focus-visible,[data-whole-schema] select:focus-visible { outline:var(--focus-ring-width) solid var(--focus-ring-color); outline-offset:var(--focus-ring-offset); } [data-whole-schema] * { animation:none !important; transition:none !important; } html[data-sensory="calm"] [data-whole-schema] .whole-decoration { display:none; }`}</style>
        <p role="note">{t(`register.${variant.register}`)}</p>
        {variant.level !== "STANDARD" ? <p role="note">{t(variant.level === "PRE_SYMBOLIC" ? "participation" : "accessSupport")}</p> : null}
        {unscored ? <p role="note">{t(schema.startsWith("HAR-") || schema.startsWith("MUSE-") ? "private" : "unscored")}</p> : null}
        {children}
        <details>
          <summary>{t("support")}</summary>
          <p>{t("keepWork")}</p>
          <Button onClick={() => setHint(n => Math.min(3, n + 1))}>{t(hint < 3 ? "nextHint" : "hintReady")}</Button>
          {hint > 0 ? <p role="status" aria-live="polite">{t(`hint${hint}`)}</p> : null}
        </details>
      </div>
    </DomainFrame>
  );
}
export function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { variant } = useWhole();
  return <button {...props} type="button" data-register-target={variant.register} style={{ ...targetStyle(variant.register), ...controlStyle, ...props.style }} />;
}
export function Save({ value, disabled = false }: { value: unknown; disabled?: boolean }) {
  const { ctx, t } = useWhole();
  return <Button data-testid="whole-save" disabled={disabled} onClick={() => ctx.onRespond(value)}>{t("save")}</Button>;
}
export function Describe({ children }: { children: React.ReactNode }) {
  return <p data-testid="whole-state" role="status" aria-live="polite" aria-atomic="true">{children}</p>;
}
export function TextField({ label, value, onChange, multiline = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  const id = React.useId();
  return <div><label htmlFor={id}>{label}</label>{multiline ? <textarea id={id} value={value} onChange={e => onChange(e.target.value)} style={{ display: "block", width: "100%" }} /> : <input id={id} type="text" value={value} onChange={e => onChange(e.target.value)} style={{ display: "block", width: "100%" }} />}</div>;
}
export function Share({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const { ctx, t } = useWhole();
  const router = useRouter();
  return <div><label style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{t("share")}</label>{ctx.step.domainTask!.schema.startsWith("HAR-") ? <Button onClick={() => router.push("/learner/calm?from=harmony")}>{t("talkSupport")}</Button> : null}</div>;
}
export interface WholeOption { id: string; label: string; glyph?: string }
export function Paged<T>({ items, label, children }: { items: T[]; label: string; children: (items: T[]) => React.ReactNode }) {
  const { variant, t } = useWhole();
  const [page, setPage] = React.useState(0);
  const size = variant.level === "PRE_SYMBOLIC" ? 1 : variant.level !== "STANDARD" ? 2 : variant.register === "prek2" ? 4 : variant.register === "g35" ? 6 : 8;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages - 1);
  return <div>{children(items.slice(current * size, (current + 1) * size))}{pages > 1 ? <nav aria-label={label}><Button disabled={current === 0} onClick={() => setPage(current - 1)}>{t("back")}</Button><span>{t("page", { current: current + 1, total: pages })}</span><Button disabled={current === pages - 1} onClick={() => setPage(current + 1)}>{t("next")}</Button></nav> : null}</div>;
}
export function Choices({ options, selected, onSelect, label, multiple = false, disabled = false }: { options: WholeOption[]; selected: string[]; onSelect: (id: string) => void; label: string; multiple?: boolean; disabled?: boolean }) {
  const { ctx, variant, t } = useWhole();
  const [page, setPage] = React.useState(0);
  const size = variant.level === "PRE_SYMBOLIC" ? 1 : variant.level !== "STANDARD" ? 2 : variant.register === "prek2" ? 4 : variant.register === "g35" ? 6 : 8;
  const pages = Math.max(1, Math.ceil(options.length / size));
  const shown = options.slice(Math.min(page, pages - 1) * size, (Math.min(page, pages - 1) + 1) * size);
  const select = (id: string) => {
    if (disabled) return;
    if (variant.audioFirst) ctx.readAloud?.(options.find(o => o.id === id)?.label ?? "");
    onSelect(id);
  };
  return <fieldset style={{ border: 0, margin: 0, padding: 0 }} disabled={disabled}>
    <legend>{label}</legend>
    <div className="whole-board" role="group" aria-label={label}>
      {shown.map((option, index) => <Button key={option.id} aria-pressed={selected.includes(option.id)} data-whole-choice={option.id} onClick={() => select(option.id)} onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[data-whole-choice]");
        buttons?.[(index + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length]?.focus();
      }}>
        {variant.register === "prek2" ? <span aria-hidden="true" className="whole-decoration">{option.glyph ?? index + 1} · </span> : null}
        {option.label}{selected.includes(option.id) ? <span> — {t(multiple ? "included" : "selected")}</span> : null}
      </Button>)}
    </div>
    {variant.singleSwitch ? <ScanControls register={variant.register} labels={shown.map(o => o.label)} onSelect={i => select(shown[i].id)} /> : null}
    {pages > 1 ? <nav aria-label={t("choicesPages")}><Button disabled={page === 0} onClick={() => setPage(n => n - 1)}>{t("back")}</Button><span>{t("page", { current: page + 1, total: pages })}</span><Button disabled={page >= pages - 1} onClick={() => setPage(n => n + 1)}>{t("next")}</Button></nav> : null}
  </fieldset>;
}
