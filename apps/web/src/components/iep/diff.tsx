"use client";

import * as React from "react";

/**
 * Field-level textual diff over the immutable version-content document
 * (plaafp / goals / accommodations / services) — used by the Versions compare
 * view and the recommendation Current-vs-Proposed impact panel. Rendered with
 * semantic <ins>/<del> so the change survives without color.
 */

interface VersionGoal {
  id?: string; domain?: string; standard?: string; text?: string; baseline?: string;
  target?: string; measure?: string; criteria?: string; reviewCadence?: string; responsible?: string;
}
interface VersionAccom { id?: string; name?: string; detail?: string; kind?: string; enabled?: boolean }
interface VersionService {
  id?: string; name?: string; serviceType?: string; minutesPerWeek?: number;
  freq?: string; setting?: string; providerName?: string;
}
interface VersionPlaafp { area?: string; text?: string }

export interface VersionContentish {
  plaafp?: VersionPlaafp[];
  goals?: VersionGoal[];
  accommodations?: VersionAccom[];
  services?: VersionService[];
}

export interface FieldChange { label: string; from: string; to: string }
export interface ItemDiff { key: string; title: string; kind: "added" | "removed" | "changed"; changes: FieldChange[] }
export type ContentDiff = Record<"plaafp" | "goals" | "accommodations" | "services", ItemDiff[]>;

const GOAL_FIELD_LABELS: Array<[keyof VersionGoal, string]> = [
  ["text", "Goal"], ["baseline", "Baseline"], ["target", "Target"], ["measure", "Measure"],
  ["criteria", "Criteria"], ["standard", "Standard"], ["reviewCadence", "Review cadence"], ["responsible", "Responsible"],
];
const SERVICE_FIELD_LABELS: Array<[keyof VersionService, string]> = [
  ["serviceType", "Type"], ["freq", "Frequency"], ["setting", "Setting"], ["providerName", "Provider"],
];

const str = (v: unknown): string => (v == null ? "" : String(v));

function diffItems<T>(
  before: T[], after: T[],
  keyOf: (item: T, index: number) => string,
  titleOf: (item: T) => string,
  fieldsOf: (item: T) => FieldChange[],
  changesBetween: (a: T, b: T) => FieldChange[],
): ItemDiff[] {
  const out: ItemDiff[] = [];
  const beforeByKey = new Map(before.map((item, i) => [keyOf(item, i), item]));
  const afterKeys = new Set(after.map((item, i) => keyOf(item, i)));
  after.forEach((item, i) => {
    const key = keyOf(item, i);
    const prev = beforeByKey.get(key);
    if (!prev) {
      out.push({ key, title: titleOf(item), kind: "added", changes: fieldsOf(item) });
      return;
    }
    const changes = changesBetween(prev, item);
    if (changes.length > 0) out.push({ key, title: titleOf(item), kind: "changed", changes });
  });
  before.forEach((item, i) => {
    const key = keyOf(item, i);
    if (!afterKeys.has(key)) out.push({ key, title: titleOf(item), kind: "removed", changes: fieldsOf(item) });
  });
  return out;
}

export function diffContent(before: VersionContentish | null, after: VersionContentish | null): ContentDiff {
  const a = before ?? {};
  const b = after ?? {};
  return {
    plaafp: diffItems<VersionPlaafp>(
      a.plaafp ?? [], b.plaafp ?? [],
      (p, i) => p.area ?? `#${i}`,
      (p) => p.area ?? "Present level",
      (p) => (p.text ? [{ label: "Text", from: "", to: str(p.text) }] : []),
      (x, y) => (str(x.text) !== str(y.text) ? [{ label: "Text", from: str(x.text), to: str(y.text) }] : []),
    ),
    goals: diffItems<VersionGoal>(
      a.goals ?? [], b.goals ?? [],
      (g, i) => g.id ?? `${g.domain ?? ""}:${i}`,
      (g) => [g.domain, g.standard].filter(Boolean).join(" · ") || "Goal",
      (g) => GOAL_FIELD_LABELS.filter(([f]) => str(g[f])).map(([f, label]) => ({ label, from: "", to: str(g[f]) })),
      (x, y) => GOAL_FIELD_LABELS
        .filter(([f]) => str(x[f]) !== str(y[f]))
        .map(([f, label]) => ({ label, from: str(x[f]), to: str(y[f]) })),
    ),
    accommodations: diffItems<VersionAccom>(
      a.accommodations ?? [], b.accommodations ?? [],
      (x, i) => x.id ?? x.name ?? `#${i}`,
      (x) => x.name ?? "Accommodation",
      (x) => (x.detail ? [{ label: "Detail", from: "", to: str(x.detail) }] : []),
      (x, y) => {
        const changes: FieldChange[] = [];
        if (str(x.detail) !== str(y.detail)) changes.push({ label: "Detail", from: str(x.detail), to: str(y.detail) });
        if ((x.enabled ?? true) !== (y.enabled ?? true)) changes.push({ label: "Enabled", from: x.enabled ? "on" : "off", to: y.enabled ? "on" : "off" });
        return changes;
      },
    ),
    services: diffItems<VersionService>(
      a.services ?? [], b.services ?? [],
      (x, i) => x.id ?? x.name ?? `#${i}`,
      (x) => x.name ?? "Service",
      (x) => SERVICE_FIELD_LABELS.filter(([f]) => str(x[f])).map(([f, label]) => ({ label, from: "", to: str(x[f]) }))
        .concat(x.minutesPerWeek ? [{ label: "Minutes/week", from: "", to: str(x.minutesPerWeek) }] : []),
      (x, y) => {
        const changes = SERVICE_FIELD_LABELS
          .filter(([f]) => str(x[f]) !== str(y[f]))
          .map(([f, label]) => ({ label, from: str(x[f]), to: str(y[f]) }));
        if (str(x.minutesPerWeek) !== str(y.minutesPerWeek)) changes.push({ label: "Minutes/week", from: str(x.minutesPerWeek), to: str(y.minutesPerWeek) });
        return changes;
      },
    ),
  };
}

export const hasDiff = (d: ContentDiff): boolean =>
  d.plaafp.length + d.goals.length + d.accommodations.length + d.services.length > 0;

/** One changed field: <del> old value, <ins> new value (design tokens: no underline). */
export function InsDel({ label, from, to }: FieldChange) {
  return (
    <div className="text-[12.5px] leading-relaxed text-[#475569]">
      <span className="font-extrabold text-[#1E293B]">{label}:</span>{" "}
      {from && <del className="rounded-[3px] bg-[#FFE4E6] px-0.5 text-[#9F1239] no-underline">{from}</del>}
      {from && to && " "}
      {to && <ins className="rounded-[3px] bg-[#D1FAE5] px-0.5 text-[#065F46] no-underline">{to}</ins>}
    </div>
  );
}

const DIFF_KIND_CHIP: Record<ItemDiff["kind"], { label: string; cls: string }> = {
  added: { label: "Added", cls: "bg-[#D1FAE5] text-[#065F46]" },
  removed: { label: "Removed", cls: "bg-[#FFE4E6] text-[#9F1239]" },
  changed: { label: "Changed", cls: "bg-[#FEF7E6] text-[#B45309]" },
};

export function DiffSection({ title, items }: { title: string; items: ItemDiff[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mb-3.5 last:mb-0">
      <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">{title}</div>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <div key={`${item.kind}:${item.key}`} className="rounded-[12px] border border-[#EEF0F4] bg-[#F8FAFC] px-3.5 py-2.5">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-extrabold text-[#1E293B]">{item.title}</span>
              <span className={`rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold ${DIFF_KIND_CHIP[item.kind].cls}`}>{DIFF_KIND_CHIP[item.kind].label}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              {item.changes.map((c, i) => (
                <InsDel key={`${c.label}:${i}`} label={c.label}
                  from={item.kind === "removed" ? c.to : c.from}
                  to={item.kind === "removed" ? "" : c.to} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
