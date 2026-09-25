"use client";

/**
 * SubjectEvidenceDrawer — a read-only, right-side dialog that opens the
 * evidence and precision behind one area (D01 16 / 1d). It is a real modal
 * dialog: focus is trapped inside it, the background is inert and scroll is
 * locked, Escape closes it, and focus returns to the control that opened it —
 * all through @aivo/overlay-kit's `useFocusTrap` (the repo standard), never a
 * hand-rolled trap.
 *
 * Nothing here is editable — there is no input, and the footer says so
 * explicitly. Every value is a server value, shown through the same honest
 * rules as the cards (precision from the contracts' point rule; skipped /
 * inaccessible items are named as "not counted as wrong").
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations, useFormatter } from "next-intl";
import { X } from "lucide-react";
import { useFocusTrap, focusTrapDialogLabelledBy } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import type { DiscoveryAreaKey } from "@aivo/aivo-intelligence-contracts";
import type { FamilyLearningProfileView } from "@/lib/api/family-learning-profile";
import {
  academicPlacementForArea,
  precisionLabelFor,
  subdomainRows,
  type PrecisionLabel,
} from "@/lib/family/learning-profile-model";
import type { FamilyAcademicPlacement } from "@/lib/api/family-learning-profile";
import { PlacementPrecisionLabel } from "./PlacementPrecisionLabel";

const TITLE_ID = "subject-evidence-drawer-title";

function MeasuredRow({
  label,
  placement,
  precision,
}: {
  label: string;
  placement: FamilyAcademicPlacement | null;
  precision: PrecisionLabel;
}) {
  const t = useTranslations("parent.learningProfile");
  let value: React.ReactNode = t("levelUnknown");
  if (precision.kind === "point" && precision.value !== null) value = precision.value;
  else if (precision.kind === "band" && precision.bandLabel) value = t("bandLevel", { band: precision.bandLabel });
  return (
    <div className="flex items-center justify-between gap-3 border-b border-subtle py-2 last:border-0">
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-bold text-muted">{label}</span>
        <PlacementPrecisionLabel placement={placement} size="short" />
      </div>
      <span className="font-heading text-[18px] font-extrabold text-ink">{value}</span>
    </div>
  );
}

function AcademicBody({ view, areaKey }: { view: FamilyLearningProfileView; areaKey: DiscoveryAreaKey }) {
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const format = useFormatter();

  const rows: Array<{ label: string; placement: FamilyAcademicPlacement | null; precision: PrecisionLabel }> = [];
  if (areaKey === "ela") {
    for (const row of subdomainRows(view)) {
      rows.push({ label: t(`subjects.${row.key}`), placement: row.placement, precision: row.precision });
    }
  } else {
    const placement = academicPlacementForArea(view, "math");
    rows.push({ label: tf("independent"), placement, precision: precisionLabelFor(placement) });
  }
  const primary = rows.find((r) => r.placement)?.placement ?? null;
  const bandNote = rows.some((r) => r.precision.kind === "band");

  return (
    <>
      <section className="mt-4">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">{tf("drawer.measured")}</h3>
        <dl className="mt-1.5">
          {rows.map((r) => (
            <MeasuredRow key={r.label} label={r.label} placement={r.placement} precision={r.precision} />
          ))}
        </dl>
      </section>

      <section className="mt-4">
        <h3 className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">{tf("drawer.meaning")}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          {areaKey === "ela" ? tf("precision.elaNote") : bandNote ? tf("precision.bandNote") : tf("precision.none")}
        </p>
      </section>

      {primary?.estimate && (
        <section className="mt-4">
          <h3 className="text-[12px] font-extrabold uppercase tracking-wide text-muted-faint">{tf("drawer.evidenceList")}</h3>
          <p className="mt-1.5 text-[12.5px] text-muted">
            {tf("evidenceCounts", {
              independent: primary.estimate.independentCount,
              supported: primary.estimate.supportedCount,
              total: primary.estimate.evidenceCount,
            })}
            {primary.evidence?.assessedAt && (
              <>
                {" · "}
                {tf("assessed", { date: format.dateTime(new Date(primary.evidence.assessedAt), { dateStyle: "medium" }) })}
              </>
            )}
          </p>
          <p className="mt-1 text-[11.5px] text-muted-faint">{tf("notCounted")}</p>
        </section>
      )}
    </>
  );
}

export function SubjectEvidenceDrawer({
  areaKey,
  view,
  open,
  onClose,
}: {
  areaKey: DiscoveryAreaKey | null;
  view: FamilyLearningProfileView;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const ref = useFocusTrap<HTMLDivElement>({ active: open && areaKey !== null, onClose });

  if (!open || !areaKey) return null;
  // Every DiscoveryAreaKey is a subjects.* leaf (math · ela · speech · sel).
  const areaName = t(`subjects.${areaKey}`);

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <div
        ref={ref}
        {...focusTrapDialogLabelledBy(TITLE_ID)}
        className={cn(
          "flex h-full w-full max-w-[520px] flex-col overflow-y-auto bg-card p-5 shadow-2xl",
          "motion-safe:animate-in motion-safe:slide-in-from-right",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={TITLE_ID} className="font-heading text-[16px] font-bold text-ink">
            {tf("drawer.title", { area: areaName })}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tf("drawer.close")}
            className="inline-flex size-11 items-center justify-center rounded-full text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {(areaKey === "math" || areaKey === "ela") && <AcademicBody view={view} areaKey={areaKey} />}

        <p className="mt-auto border-t border-subtle pt-3 text-[11.5px] leading-relaxed text-muted-faint">
          {tf("drawer.footer")}
        </p>
      </div>
    </div>,
    document.body,
  );
}
