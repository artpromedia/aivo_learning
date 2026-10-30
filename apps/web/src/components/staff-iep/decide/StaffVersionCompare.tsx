"use client";

/**
 * W4 §7.5 — Version comparison, over the REAL canonical version reads:
 * `GET /plans/:id/versions` for the picker and `GET /versions/:id` (twice)
 * for the two assembled content payloads. No canonical diff renderer exists
 * in this repo, so this screen computes a minimal, truthful FIELD-LEVEL
 * compare from the two real payloads:
 *
 *   - rows are matched by their server `id` within each content section;
 *   - a field counts as changed only when the two payloads' values differ;
 *   - added/removed rows are presence facts, not summaries;
 *   - the "N sections changed" headline is derived from that computation,
 *     never asserted independently of it;
 *   - audit/scope columns (tenant ids, created/updated stamps) are excluded
 *     from the field diff — they differ by construction and are not plan
 *     content.
 *
 * Nothing here fabricates a narrative of what changed — every rendered
 * difference is two verbatim wire values side by side.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getVersion, type CanonicalVersionDetailWire, type CanonicalVersionSummaryWire } from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { usePlanVersions } from "./usePlanVersions";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";

/* ------------------------- pure diff computation ------------------------- */

/** Identity/audit/scope columns — excluded from the content field diff. */
const NON_CONTENT_FIELDS = new Set([
  "id",
  "tenantId",
  "districtId",
  "schoolId",
  "learnerId",
  "planId",
  "versionId",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "source",
]);

type RawRow = Record<string, unknown>;

function displayValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

export interface RowDiff {
  id: string;
  kind: "added" | "removed" | "changed";
  /** A short verbatim label for the row (its first non-empty text field). */
  label: string;
  changes: FieldChange[];
  /** Full field snapshots for added/removed rows. */
  snapshot: FieldChange[];
}

export interface SectionDiff {
  section: string;
  fromCount: number;
  toCount: number;
  rows: RowDiff[];
}

function rowLabel(row: RawRow): string {
  for (const key of ["statement", "narrative", "area", "description", "serviceType", "name", "title"]) {
    const v = row[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  return "";
}

function contentFields(row: RawRow): string[] {
  return Object.keys(row).filter((k) => !NON_CONTENT_FIELDS.has(k));
}

/** Field-level diff of one content section's rows, matched by server id. */
export function diffSection(section: string, fromRows: RawRow[], toRows: RawRow[]): SectionDiff {
  const fromById = new Map(fromRows.filter((r) => typeof r.id === "string").map((r) => [r.id as string, r]));
  const toById = new Map(toRows.filter((r) => typeof r.id === "string").map((r) => [r.id as string, r]));
  const rows: RowDiff[] = [];

  for (const [id, fromRow] of fromById) {
    const toRow = toById.get(id);
    if (!toRow) {
      rows.push({
        id,
        kind: "removed",
        label: rowLabel(fromRow),
        changes: [],
        snapshot: contentFields(fromRow).map((f) => ({ field: f, from: displayValue(fromRow[f]), to: "—" })),
      });
      continue;
    }
    const fields = Array.from(new Set([...contentFields(fromRow), ...contentFields(toRow)]));
    const changes: FieldChange[] = [];
    for (const field of fields) {
      const a = displayValue(fromRow[field]);
      const b = displayValue(toRow[field]);
      if (a !== b) changes.push({ field, from: a, to: b });
    }
    if (changes.length > 0) rows.push({ id, kind: "changed", label: rowLabel(toRow) || rowLabel(fromRow), changes, snapshot: [] });
  }

  for (const [id, toRow] of toById) {
    if (fromById.has(id)) continue;
    rows.push({
      id,
      kind: "added",
      label: rowLabel(toRow),
      changes: [],
      snapshot: contentFields(toRow).map((f) => ({ field: f, from: "—", to: displayValue(toRow[f]) })),
    });
  }

  return { section, fromCount: fromRows.length, toCount: toRows.length, rows };
}

/** Diff every array-valued content section present in either payload. */
export function diffVersionContent(
  from: CanonicalVersionDetailWire,
  to: CanonicalVersionDetailWire,
): SectionDiff[] {
  const fromContent = (from.content ?? {}) as Record<string, unknown>;
  const toContent = (to.content ?? {}) as Record<string, unknown>;
  const sections = Array.from(new Set([...Object.keys(fromContent), ...Object.keys(toContent)])).sort();
  const out: SectionDiff[] = [];
  for (const section of sections) {
    const a = fromContent[section];
    const b = toContent[section];
    if (!Array.isArray(a) && !Array.isArray(b)) continue;
    out.push(diffSection(section, Array.isArray(a) ? (a as RawRow[]) : [], Array.isArray(b) ? (b as RawRow[]) : []));
  }
  return out;
}

const SECTION_LABEL_KEYS: Record<string, string> = {
  goals: "goals",
  presentLevels: "presentLevels",
  servicePrescriptions: "services",
  accommodations: "accommodations",
  modifications: "modifications",
  supplementaryAids: "supplementaryAids",
  assistiveTechnology: "assistiveTechnology",
  assessmentParticipation: "assessmentParticipation",
  placements: "placements",
  transitionPlans: "transitionPlans",
  behaviorSupports: "behaviorSupports",
  esyDecisions: "esyDecisions",
  transportation: "transportation",
  specialFactors: "specialFactors",
  objectives: "objectives",
  measurementPlans: "measurementPlans",
};

/* --------------------------------- screen --------------------------------- */

export function StaffVersionCompare({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.compare");
  const { state } = usePlanVersions(learnerId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "no_plan") return <div className="p-6"><EmptyState title={t("noPlan")} body={t("noPlanBody")} /></div>;
  if (state.status === "error") return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} /></div>;

  if (state.versions.length < 2) {
    return <div className="p-6"><EmptyState title={t("needTwo")} body={t("needTwoBody", { count: state.versions.length })} /></div>;
  }

  return <CompareBody versions={state.versions} activeVersionId={state.plan.activeVersionId} />;
}

function CompareBody({
  versions,
  activeVersionId,
}: {
  versions: CanonicalVersionSummaryWire[];
  activeVersionId: string | null;
}) {
  const t = useTranslations("staffIep.author.compare");
  // Versions arrive newest-first from the wire. Default: active (or the
  // second-newest) → newest.
  const newest = versions[0]!;
  const defaultFrom = versions.find((v) => v.id === activeVersionId && v.id !== newest.id) ?? versions[1]!;
  const [fromId, setFromId] = React.useState(defaultFrom.id);
  const [toId, setToId] = React.useState(newest.id);
  const [pair, setPair] = React.useState<{ from: CanonicalVersionDetailWire; to: CanonicalVersionDetailWire } | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const [fromResult, toResult] = await Promise.all([getVersion(fromId), getVersion(toId)]);
      if (!alive) return;
      if (fromResult.status !== "success" || !fromResult.data || toResult.status !== "success" || !toResult.data) {
        const err = fromResult.status === "error" ? fromResult.error : toResult.status === "error" ? toResult.error : undefined;
        setLoadMessage(err?.message ?? null);
        setLoadState("error");
        return;
      }
      setPair({ from: fromResult.data, to: toResult.data });
      setLoadState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [fromId, toId]);

  const versionLabel = (v: CanonicalVersionSummaryWire) => t("versionOption", { version: v.versionNumber, state: v.state });

  const diffs = pair ? diffVersionContent(pair.from, pair.to) : [];
  const changedSections = diffs.filter((d) => d.rows.length > 0);

  return (
    <div className="mx-auto flex max-w-[1020px] flex-col gap-4 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-extrabold text-ink">{t("title")}</h1>
          {loadState === "ready" && pair && (
            <p className="mt-1 text-[13px] text-muted">
              {t("summary", {
                fromVersion: pair.from.versionNumber,
                fromState: pair.from.state,
                toVersion: pair.to.versionNumber,
                toState: pair.to.state,
                changed: changedSections.length,
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[12px] font-bold text-muted">
            {t("fromLabel")}{" "}
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="ml-1 rounded-[10px] border border-subtle bg-surface px-2.5 py-2 text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>{versionLabel(v)}</option>
              ))}
            </select>
          </label>
          <label className="text-[12px] font-bold text-muted">
            {t("toLabel")}{" "}
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className="ml-1 rounded-[10px] border border-subtle bg-surface px-2.5 py-2 text-[12.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>{versionLabel(v)}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {loadState === "loading" && <Loading label={t("loadingVersions")} />}
      {loadState === "error" && <ErrorState title={t("loadFailed")} body={loadMessage ?? undefined} />}

      {loadState === "ready" && pair && fromId === toId && (
        <EmptyState title={t("samePick")} body={t("samePickBody")} variant="compact" />
      )}

      {loadState === "ready" && pair && fromId !== toId && (
        <>
          {changedSections.length === 0 && (
            <EmptyState title={t("noChanges")} body={t("noChangesBody")} />
          )}
          {changedSections.map((section) => {
            const labelKey = SECTION_LABEL_KEYS[section.section];
            const sectionLabel = labelKey ? t(`sections.${labelKey}`) : section.section;
            return (
              <section key={section.section} className="overflow-hidden rounded-[14px] border border-default bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-surface px-4 py-2.5">
                  <h2 className="text-[12.5px] font-extrabold text-ink">{sectionLabel}</h2>
                  <span className="text-[11px] font-bold text-muted">
                    {t("sectionCounts", { fromCount: section.fromCount, toCount: section.toCount })}
                  </span>
                </div>
                <div className="flex flex-col divide-y divide-hairline">
                  {section.rows.map((row) => (
                    <div key={row.id} className="p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold"
                          style={
                            row.kind === "added"
                              ? { color: "#047857", background: "#ECFDF5" }
                              : row.kind === "removed"
                                ? { color: "#B91C1C", background: "#FEF2F2" }
                                : { color: "var(--brand-800)", background: "var(--brand-100)" }
                          }
                        >
                          {t(`rowKind.${row.kind}`)}
                        </span>
                        {row.label && <span className="text-[12.5px] font-bold text-ink-2">{row.label}</span>}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left text-[12px]">
                          <thead>
                            <tr className="text-[10.5px] font-extrabold uppercase tracking-wide">
                              <th className="w-[140px] py-1 pr-3 text-muted">{t("fieldHeader")}</th>
                              <th className="py-1 pr-3 text-muted">{t("fromHeader", { version: pair.from.versionNumber })}</th>
                              <th className="py-1 text-emerald-700">{t("toHeader", { version: pair.to.versionNumber })}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(row.kind === "changed" ? row.changes : row.snapshot).map((change) => (
                              <tr key={change.field} className="border-t border-hairline align-top">
                                <td className="py-1.5 pr-3 font-mono text-[11px] text-muted">{change.field}</td>
                                <td className="whitespace-pre-wrap py-1.5 pr-3 text-ink-2">{change.from}</td>
                                <td className="whitespace-pre-wrap bg-[#F5FBF7] py-1.5 pl-2 text-ink">{change.to}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
