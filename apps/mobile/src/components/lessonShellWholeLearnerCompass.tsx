import * as React from "react";
import { View } from "react-native";
import { SequencerNative } from "./stage/kit/SequencerNative";
import { SortBinsNative } from "./stage/kit/SortBinsNative";
import { Button, Choices, Describe, Paged, Save, Text, theme, useWhole, type Payload, type Value } from "./lessonShellWholeLearnerShared";

export function RoutineSequence({ items, order, onOrderChange }: { items: { id: string; label: string }[]; order: string[]; onOrderChange: (order: string[]) => void }) {
  const { variant, t } = useWhole();
  return <Paged items={order} label={t("routine")}>{ids => <SequencerNative register={variant.register} items={items} order={order} visibleIds={ids} acceptedOrders={[]} showCheck={false} initiallySelected={false} singleSwitch={variant.singleSwitch} onOrderChange={onOrderChange} />}</Paged>;
}
export function RoutineBuilder({ payload }: { payload: Payload<"COMP-ROUT@v1"> }) {
  const { t } = useWhole();
  const checklist = payload.mode === "checklist" || payload.mode === "chunk";
  const [order, setOrder] = React.useState(checklist ? [] as string[] : payload.steps.map(s => s.id));
  return <><Text>{t(checklist ? "checklistHelp" : "routineHelp")}</Text>
    {checklist ? <Choices options={payload.steps} multiple selected={order} onSelect={id => setOrder(o => o.includes(id) ? o.filter(v => v !== id) : [...o, id])} label={t("routine")} /> : <RoutineSequence items={payload.steps} order={order} onOrderChange={setOrder} />}
    <Describe>{t("orderState", { value: order.map(id => payload.steps.find(s => s.id === id)?.label).join(" → ") || t("none") })}</Describe><Save value={{ order }} />
  </>;
}
export function TimeBar({ payload }: { payload: Payload<"COMP-TIME@v1"> }) {
  const { t, size } = useWhole();
  const [planned, setPlanned] = React.useState<Record<string, number>>(() => Object.fromEntries(payload.blocks.map(b => [b.id, 0])));
  const total = Object.values(planned).reduce((a, b) => a + b, 0);
  return <><Text>{t("available", { total: payload.available })}</Text><Text>{t("timeHelp")}</Text>
    <Paged items={payload.blocks} label={t("allocate")}>{blocks => <View>{blocks.map(b => <View key={b.id} accessibilityLabel={b.label} style={{ gap: size.gap }}><Text>{b.label}: {planned[b.id]}</Text>
      <Button accessibilityLabel={t("removeFrom", { value: b.label })} disabled={!planned[b.id]} onPress={() => setPlanned(p => ({ ...p, [b.id]: p[b.id] - 1 }))}>−</Button>
      <Button accessibilityLabel={t("addTo", { value: b.label })} onPress={() => setPlanned(p => ({ ...p, [b.id]: p[b.id] + 1 }))}>+</Button>
      <View accessible={false} style={{ height: size.gap, width: `${Math.min(100, planned[b.id] / Math.max(1, payload.available) * 100)}%`, backgroundColor: theme.primary }} />
    </View>)}</View>}</Paged>
    <Describe>{t("plannedState", { total, available: payload.available })} {payload.blocks.map(b => `${b.label}: ${planned[b.id]}`).join("; ")}</Describe><Save value={{ planned }} />
  </>;
}
export function useMoney() {
  const { locale } = useWhole();
  return (amount: number, currency: string) => {
    try { const formatter = new Intl.NumberFormat(locale, { style: "currency", currency }); return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2)); }
    catch { return `${currency} ${amount}`; }
  };
}
export function Allocator({ payload }: { payload: Payload<"COMP-PLAN@v1"> }) {
  const { t } = useWhole();
  const money = useMoney();
  const format = (n: number) => payload.unit === "money" ? money(n, payload.currency ?? "USD") : t("blocks", { total: n });
  const [selectedIds, setSelected] = React.useState<string[]>([]);
  const total = payload.items.filter(i => selectedIds.includes(i.id)).reduce((s, i) => s + i.cost, 0);
  return <><Text>{t("limit", { value: format(payload.limit) })}</Text>
    {payload.minTotal !== undefined ? <Text>{t("minimum", { value: format(payload.minTotal) })}</Text> : null}
    {payload.requireCategories?.length ? <Text>{t("categories", { value: payload.requireCategories.join(", ") })}</Text> : null}
    <Choices options={payload.items.map(i => ({ id: i.id, label: `${i.label} · ${format(i.cost)}${i.category ? ` · ${i.category}` : ""}${i.required ? ` · ${t("required")}` : ""}` }))} multiple selected={selectedIds} onSelect={id => setSelected(s => s.includes(id) ? s.filter(i => i !== id) : [...s, id])} label={t("allocate")} />
    <Describe>{t("allocationState", { value: payload.items.filter(i => selectedIds.includes(i.id)).map(i => i.label).join(", ") || t("none"), total: format(total) })}</Describe><Save value={{ selectedIds }} />
  </>;
}
export function ChangeTray({ payload }: { payload: Payload<"COMP-CHANGE@v1"> }) {
  const { t } = useWhole();
  const money = useMoney();
  const [selected, setSelected] = React.useState<number[]>([]);
  return <><Text>{t("transaction", { price: money(payload.price, payload.currency), paid: money(payload.paid, payload.currency) })}</Text>
    <Choices options={payload.denominations.map(n => ({ id: String(n), label: money(n, payload.currency) }))} selected={[]} onSelect={id => setSelected(s => [...s, Number(id)])} label={t("addMoney")} />
    <View accessibilityLabel={t("tray")}>{selected.map((n, index) => <Button key={index} accessibilityLabel={t("removeMoney", { value: money(n, payload.currency), n: index + 1 })} onPress={() => setSelected(s => s.filter((_, i) => i !== index))}>{money(n, payload.currency)} · {t("remove")}</Button>)}</View>
    <Describe>{t("moneyState", { total: money(selected.reduce((a, b) => a + b, 0), payload.currency), count: selected.length })}</Describe><Save value={{ selected } satisfies Value<"COMP-CHANGE@v1">} />
  </>;
}
export function SortBins({ payload }: { payload: Payload<"COMP-SORT@v1"> }) {
  const { variant, t } = useWhole();
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  return <><Paged items={payload.items} label={t("choicesPages")}>{items => <Paged items={payload.bins} label={t("placeGroup")}>{bins => <SortBinsNative register={variant.register} singleSwitch={variant.singleSwitch} items={items.map(i => ({ ...i, label: `${i.label} · ${i.description}` }))} bins={bins} acceptedAssignments={[]} showCheck={false} onAssignmentsChange={setAssignments} />}</Paged>}</Paged>
    <Describe>{t("sortState", { value: payload.items.map(i => `${i.label}: ${payload.bins.find(b => b.id === assignments[i.id])?.label ?? t("unplaced")}`).join("; ") })}</Describe><Save value={{ assignments }} />
  </>;
}
