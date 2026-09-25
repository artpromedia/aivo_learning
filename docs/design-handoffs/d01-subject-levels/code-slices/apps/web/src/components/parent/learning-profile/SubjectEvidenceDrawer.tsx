"use client";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import type { FamilyAcademicPlacementV2, FamilyLearningProfileViewV2 } from "@/lib/api/family-learning-profile.v2";
import { asDisplay, elaSubdomainRows, placementFor, precisionFor, type Precision } from "@/lib/family/learning-profile-model.v2";
import { AREA_META, EYEBROW, GHOST_PILL } from "./area-meta";
import { PlacementPrecisionLabel } from "./PlacementPrecisionLabel";
import type { AcademicAreaKey } from "./SubjectPlacementCard";

export interface SubjectEvidenceDrawerProps {
  open: boolean;
  areaKey: AcademicAreaKey;
  view: FamilyLearningProfileViewV2;
  onClose: () => void;
}

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

function bigValue(p: Precision): string {
  return p.kind === "point" ? p.value.toFixed(1) : p.kind === "band" ? p.label : "—";
}

/**
 * Right-side evidence drawer (board 1d). Read-only by construction: it contains no form control other than Close.
 * Focus: moves to the title on open, is trapped inside, returns to the opener on close; Esc closes.
 */
export function SubjectEvidenceDrawer({ open, areaKey, view, onClose }: SubjectEvidenceDrawerProps) {
  const t = useTranslations("parent.learningProfile");
  const tSubjects = useTranslations("parent.learningProfile.subjects");
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "Tab" || !panelRef.current) return;
      const nodes = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [open, onClose]);

  if (!open) return null;

  const rows: Array<{ key: string; placement: FamilyAcademicPlacementV2 | null }> =
    areaKey === "ela" ? elaSubdomainRows(view) : [{ key: "math", placement: placementFor(view, "math") }];
  const subject = tSubjects(areaKey);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 motion-reduce:transition-none" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="evidence-drawer-title" className="flex h-full w-full max-w-[520px] flex-col gap-4 overflow-y-auto border-l border-default bg-card p-6 shadow-2xl md:rounded-l-[24px]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${AREA_META[areaKey].dotClass}`} aria-hidden="true" />
              <h2 id="evidence-drawer-title" ref={titleRef} tabIndex={-1} className="m-0 font-display text-lg font-bold text-ink focus:outline-none">{t("drawer.title", { subject })}</h2>
            </div>
            <p className="m-0 mt-1 text-[12.5px] text-muted">{t("drawer.meta", { version: view.profileVersion, date: view.assessment?.assessedRangeLabel ?? view.assessment?.assessedAt ?? "" })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("drawer.close")} className="grid h-9 w-9 place-items-center rounded-full border border-default text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className={`grid gap-2.5 ${rows.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {rows.map(({ key, placement }) => {
            const p = precisionFor(placement);
            return (
              <div key={key} className="flex flex-col gap-1.5 rounded-[14px] border border-default p-3">
                <div className="flex items-center justify-between"><span className="text-[13px] font-extrabold text-ink">{tSubjects(key)}</span><PlacementPrecisionLabel precision={p} size="short" /></div>
                <div className="font-display text-[28px] font-bold leading-none text-ink" aria-label={p.kind === "point" ? t("drawer.pointAria", { value: p.value.toFixed(1), uncertainty: p.uncertainty.toFixed(1) }) : undefined}>{bigValue(p)}</div>
                <div className="text-[11.5px] text-muted">
                  {p.kind === "point" ? t("drawer.pointDetail", { uncertainty: p.uncertainty.toFixed(1), count: placement?.estimate?.independentCount ?? 0 })
                    : p.kind === "band" ? t("drawer.bandDetail", { count: placement?.estimate?.independentCount ?? 0 })
                    : t("fourAreas.precision.none")}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className={EYEBROW}>{t("drawer.meaning")}</div>
          <p className="m-0 text-[12.5px] leading-relaxed text-ink">{t("drawer.meaningPoint")}</p>
          <p className="m-0 text-[12.5px] leading-relaxed text-ink">{t("drawer.meaningBand")}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className={EYEBROW}>{t("drawer.indVsSup")}</div>
          <table className="w-full border-separate border-spacing-0 rounded-[12px] bg-surface text-xs">
            <thead><tr><th scope="col" className="px-3 py-2 text-left font-bold text-muted"></th><th scope="col" className="px-3 py-2 text-left font-bold text-muted">{t("drawer.alone")}</th><th scope="col" className="px-3 py-2 text-left font-bold text-muted">{t("drawer.withSupport")}</th></tr></thead>
            <tbody>
              {rows.map(({ key, placement }) => {
                const p = precisionFor(placement);
                const supported = placement ? asDisplay((placement as Record<string, unknown>).currentSupportedLevel, p) : null;
                return (
                  <tr key={key}>
                    <th scope="row" className="px-3 py-1.5 text-left font-bold text-ink">{tSubjects(key)}</th>
                    <td className="px-3 py-1.5 font-extrabold text-ink">{bigValue(p)}</td>
                    <td className={`px-3 py-1.5 ${supported ? "font-extrabold text-ink" : "text-muted"}`}>{supported ?? t("drawer.notCompared")}{supported && placement?.supportedEvidence?.condition ? <span className="font-normal text-muted"> {placement.supportedEvidence.condition}</span> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="m-0 text-[11.5px] leading-snug text-muted-faint">{t("drawer.indVsSupNote")}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className={EYEBROW}>{t("fourAreas.evidence")}</div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px] text-ink">
            {rows.map(({ key, placement }) => placement?.estimate ? (
              <li key={key} className="flex justify-between gap-2">
                <span>{t("drawer.evidenceLine", { subject: tSubjects(key), independent: placement.estimate.independentCount, supported: placement.estimate.supportedCount })}</span>
                <span className="text-muted">{placement.evidence?.assessedAtLabel ?? ""}</span>
              </li>
            ) : <li key={key} className="text-muted">{t("drawer.noEvidence", { subject: tSubjects(key) })}</li>)}
            <li className="flex justify-between gap-2"><span>{t("drawer.skipped")}</span><span className="text-muted">{t("drawer.skippedNote")}</span></li>
          </ul>
        </div>

        <div className="mt-auto flex items-center gap-2.5">
          <button type="button" onClick={onClose} className={`${GHOST_PILL} min-h-[44px] px-4.5`}>{t("drawer.close")}</button>
          <span className="text-[11.5px] text-muted-faint">{t("drawer.footer")}</span>
        </div>
      </div>
    </div>
  );
}
