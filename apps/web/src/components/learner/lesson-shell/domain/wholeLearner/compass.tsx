"use client";

import * as React from "react";
import { Sequencer } from "../../../stage/kit/Sequencer";
import { SortBins as KitSortBins } from "../../../stage/kit/SortBins";
import { Button, Choices, Describe, Paged, Save, useWhole } from "./shared";
import type { Payload, Value } from "./types";

export function RoutineBuilder({ payload }: { payload: Payload<"COMP-ROUT@v1"> }) {
  const { variant, t } = useWhole();
  const checklist = payload.mode === "checklist" || payload.mode === "chunk";
  const [order, setOrder] = React.useState(checklist ? [] as string[] : payload.steps.map(s => s.id));
  return <>
    <p>{t(checklist ? "checklistHelp" : "routineHelp")}</p>
    {checklist ? <Choices options={payload.steps} multiple selected={order} onSelect={id => setOrder(o => o.includes(id) ? o.filter(v => v !== id) : [...o, id])} label={t("routine")} /> : <Paged items={order} label={t("routine")}>{ids => <Sequencer register={variant.register} items={payload.steps.filter(s => ids.includes(s.id))} order={order} acceptedOrders={[]} showCheck={false} onOrderChange={setOrder} />}</Paged>}
    <Describe>{t("orderState", { value: order.map(id => payload.steps.find(s => s.id === id)?.label).join(" → ") || t("none") })}</Describe>
    <Save value={{ order } satisfies Value<"COMP-ROUT@v1">} />
  </>;
}

export function TimeBar({ payload }: { payload: Payload<"COMP-TIME@v1"> }) {
  const { t } = useWhole();
  const [planned, setPlanned] = React.useState<Record<string, number>>(() => Object.fromEntries(payload.blocks.map(b => [b.id, 0])));
  const total = Object.values(planned).reduce((a, b) => a + b, 0);
  return <>
    <p>{t("available", { total: payload.available })}</p>
    <p>{t("timeHelp")}</p>
    <div className="whole-board">{payload.blocks.map(block => <div key={block.id} role="group" aria-label={block.label}>
      <p>{block.label}: {planned[block.id]}</p>
      <Button aria-label={t("removeFrom", { value: block.label })} disabled={!planned[block.id]} onClick={() => setPlanned(p => ({ ...p, [block.id]: p[block.id] - 1 }))}>−</Button>
      <Button aria-label={t("addTo", { value: block.label })} onClick={() => setPlanned(p => ({ ...p, [block.id]: p[block.id] + 1 }))}>+</Button>
      <div aria-hidden="true" style={{ borderBlockEnd: "var(--space-2) solid var(--brand-600)", inlineSize: `${Math.min(100, planned[block.id] / Math.max(1, payload.available) * 100)}%` }} />
    </div>)}</div>
    <Describe>{t("plannedState", { total, available: payload.available })} {payload.blocks.map(b => `${b.label}: ${planned[b.id]}`).join("; ")}</Describe>
    <Save value={{ planned } satisfies Value<"COMP-TIME@v1">} />
  </>;
}

export function useMoney() {
  const { locale } = useWhole();
  return (amount: number, currency: string) => {
    try {
      const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
      const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
      return formatter.format(amount / 10 ** digits);
    } catch {
      return `${currency} ${amount}`;
    }
  };
}

export function Allocator({ payload }: { payload: Payload<"COMP-PLAN@v1"> }) {
  const { t } = useWhole();
  const money = useMoney();
  const format = (n: number) => payload.unit === "money" ? money(n, payload.currency ?? "USD") : t("blocks", { total: n });
  const [selectedIds, setSelected] = React.useState<string[]>([]);
  const total = payload.items.filter(i => selectedIds.includes(i.id)).reduce((s, i) => s + i.cost, 0);
  return <>
    <p>{t("limit", { value: format(payload.limit) })}</p>
    {payload.minTotal !== undefined ? <p>{t("minimum", { value: format(payload.minTotal) })}</p> : null}
    {payload.requireCategories?.length ? <p>{t("categories", { value: payload.requireCategories.join(", ") })}</p> : null}
    <Choices options={payload.items.map(i => ({ id: i.id, label: `${i.label} · ${format(i.cost)}${i.category ? ` · ${i.category}` : ""}${i.required ? ` · ${t("required")}` : ""}` }))} multiple selected={selectedIds} onSelect={id => setSelected(s => s.includes(id) ? s.filter(i => i !== id) : [...s, id])} label={t("allocate")} />
    <Describe>{t("allocationState", { value: payload.items.filter(i => selectedIds.includes(i.id)).map(i => i.label).join(", ") || t("none"), total: format(total) })}</Describe>
    <Save value={{ selectedIds } satisfies Value<"COMP-PLAN@v1">} />
  </>;
}

export function ChangeTray({ payload }: { payload: Payload<"COMP-CHANGE@v1"> }) {
  const { t } = useWhole();
  const money = useMoney();
  const [selected, setSelected] = React.useState<number[]>([]);
  return <>
    <p>{t("transaction", { price: money(payload.price, payload.currency), paid: money(payload.paid, payload.currency) })}</p>
    <Choices options={payload.denominations.map(n => ({ id: String(n), label: money(n, payload.currency) }))} selected={[]} onSelect={id => setSelected(s => [...s, Number(id)])} label={t("addMoney")} />
    <ol aria-label={t("tray")}>{selected.map((n, index) => <li key={index}>{money(n, payload.currency)} <Button aria-label={t("removeMoney", { value: money(n, payload.currency), n: index + 1 })} onClick={() => setSelected(s => s.filter((_, i) => i !== index))}>{t("remove")}</Button></li>)}</ol>
    <Describe>{t("moneyState", { total: money(selected.reduce((a, b) => a + b, 0), payload.currency), count: selected.length })}</Describe>
    <Save value={{ selected } satisfies Value<"COMP-CHANGE@v1">} />
  </>;
}

export function SortBins({ payload }: { payload: Payload<"COMP-SORT@v1"> }) {
  const { variant, t } = useWhole();
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  return <>
    <Paged items={payload.items} label={t("choicesPages")}>{items => <Paged items={payload.bins} label={t("placeGroup")}>{bins => <KitSortBins register={variant.register} singleSwitch={variant.singleSwitch} items={items.map(i => ({ ...i, label: `${i.label} · ${i.description}` }))} bins={bins} acceptedAssignments={[]} showCheck={false} onAssignmentsChange={setAssignments} />}</Paged>}</Paged>
    <Describe>{t("sortState", { value: payload.items.map(i => `${i.label}: ${payload.bins.find(b => b.id === assignments[i.id])?.label ?? t("unplaced")}`).join("; ") })}</Describe>
    <Save value={{ assignments } satisfies Value<"COMP-SORT@v1">} />
  </>;
}
