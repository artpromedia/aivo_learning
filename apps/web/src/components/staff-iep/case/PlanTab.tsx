"use client";

/**
 * W4 §5.6 Plan tab — five section cards over the rendered version's
 * assembled typed content (present levels, goals, accommodations, services,
 * placement & transition). `VersionBanner` is MANDATORY chrome on every
 * version-bearing view — it renders before any section card.
 *
 * No edit affordances here: authoring lives on its own routes (another
 * workstream owns them) and a dead "Edit section" button is worse than no
 * button (w4-spec §11: every control is a real state/action or dies).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { VersionBanner } from "@/components/iep-canonical/VersionBanner";
import type { CanonicalServicePrescriptionWire, CanonicalVersionSummaryWire } from "@/lib/api/iepCanonical";
import { ErrorState } from "@/components/states/ErrorState";
import type { CaseRecord } from "./caseRecord";
import type { CaseTabId } from "./nextAction";

interface PresentLevelRow {
  id?: string;
  area?: string;
  narrative?: string;
  evidence?: unknown[];
}
interface AccommodationRow {
  id?: string;
  name?: string;
  description?: string;
}
interface PlacementRow {
  id?: string;
  placementDescription?: string;
  lreStatement?: string;
  generalEducationPercent?: number | null;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function SectionCard({
  title,
  countLabel,
  children,
  action,
}: {
  title: string;
  countLabel?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-default bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-ink">
          {title}
          {countLabel ? <span className="ml-2 text-xs font-bold text-muted">{countLabel}</span> : null}
        </h2>
        {action}
      </div>
      <div className="mt-2 text-xs font-semibold leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

/** The version that supersedes/amends the rendered one, when the versions read names it. */
function successorNumber(record: CaseRecord, versionId: string): number | null {
  if (!record.versions.ok) return null;
  const next: CanonicalVersionSummaryWire | undefined = record.versions.data.find(
    (v) => v.amendmentOfVersionId === versionId,
  );
  return next?.versionNumber ?? null;
}

export function PlanTab({
  record,
  onSwitchTab,
  onRetry,
}: {
  record: CaseRecord;
  onSwitchTab: (tab: CaseTabId) => void;
  onRetry: () => void;
}) {
  const t = useTranslations("staffIep.case.plan");

  if (record.renderedVersion === null) {
    return (
      <p className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted" role="status">
        {t("noVersion")}
      </p>
    );
  }
  if (!record.renderedVersion.ok) {
    return <ErrorState title={t("versionLoadFailed")} onRetry={onRetry} />;
  }

  const v = record.renderedVersion.data;
  const impl = record.implementation.ok ? record.implementation.data : null;
  const allVersions = record.versions.ok ? record.versions.data : [];
  const activeVersion = impl?.version ?? allVersions.find((ver) => ver.state === "active" && ver.id !== impl?.scheduledVersion?.id) ?? null;
  const scheduledVersion = impl?.scheduledVersion ?? null;
  const draftVersion = allVersions.find((ver) => ver.state === "draft") ?? null;
  const liveResponsibilities = impl
    ? impl.responsibilities.filter((r) => r.state !== "superseded" && r.state !== "reassigned")
    : [];
  const missingAckCount = liveResponsibilities.filter((r) => !r.acknowledgedAt).length;
  const blockedCount = liveResponsibilities.filter((r) => r.state === "blocked").length;

  const bannerState =
    scheduledVersion && v.id === scheduledVersion.id
      ? "scheduled"
      : impl?.planStatus === "lapsed" && impl.version?.id === v.id
        ? "lapsed"
        : v.state;

  const content = v.content ?? {};
  const presentLevels = asArray<PresentLevelRow>((content as Record<string, unknown>).presentLevels);
  const accommodations = asArray<AccommodationRow>((content as Record<string, unknown>).accommodations);
  const services: CanonicalServicePrescriptionWire[] = asArray(
    (content as Record<string, unknown>).servicePrescriptions,
  );
  const placements = asArray<PlacementRow>((content as Record<string, unknown>).placements);
  const transitionPlans = asArray<unknown>((content as Record<string, unknown>).transitionPlans);

  return (
    <div className="flex flex-col gap-3.5">
      <VersionBanner
        state={bannerState}
        versionNumber={v.versionNumber}
        effectiveStart={v.effectiveStart}
        effectiveEnd={v.effectiveEnd}
        supersededByVersionNumber={successorNumber(record, v.id)}
      />

      {scheduledVersion && scheduledVersion.id !== v.id && (
        <VersionBanner
          state="scheduled"
          versionNumber={scheduledVersion.versionNumber}
          effectiveStart={scheduledVersion.effectiveStart}
          effectiveEnd={scheduledVersion.effectiveEnd}
        />
      )}

      {(activeVersion || scheduledVersion || draftVersion) && (
        <section
          aria-label="Plan versions summary"
          className="grid grid-cols-1 gap-2 rounded-card border border-default bg-surface p-3 text-xs sm:grid-cols-3"
        >
          <div>
            <div className="font-extrabold uppercase tracking-wide text-muted">In-force version</div>
            <div className="mt-0.5 font-bold text-ink">
              {activeVersion
                ? `Version ${activeVersion.versionNumber}${impl?.planStatus === "lapsed" ? " (lapsed)" : ""}`
                : "None in force"}
            </div>
          </div>
          <div>
            <div className="font-extrabold uppercase tracking-wide text-sky-900">Scheduled amendment</div>
            <div className="mt-0.5 font-bold text-sky-950">
              {scheduledVersion
                ? `Version ${scheduledVersion.versionNumber} · takes effect ${scheduledVersion.effectiveStart ?? "—"}`
                : "None scheduled"}
            </div>
          </div>
          <div>
            <div className="font-extrabold uppercase tracking-wide text-amber-900">Proposed (draft)</div>
            <div className="mt-0.5 font-bold text-amber-950">
              {draftVersion ? `Version ${draftVersion.versionNumber} (draft)` : "No open draft"}
            </div>
          </div>
          {impl && liveResponsibilities.length > 0 && (
            <div className="border-t border-default pt-2 text-ink-2 sm:col-span-3">
              Implementation status: <strong>{liveResponsibilities.length}</strong> assigned{" "}
              {liveResponsibilities.length === 1 ? "duty" : "duties"} ·{" "}
              <strong className={missingAckCount > 0 ? "text-amber-800" : "text-emerald-700"}>
                {missingAckCount} missing {missingAckCount === 1 ? "acknowledgment" : "acknowledgments"}
              </strong>{" "}
              ·{" "}
              <strong className={blockedCount > 0 ? "text-red-700" : "text-emerald-700"}>
                {blockedCount} open {blockedCount === 1 ? "blocker" : "blockers"}
              </strong>
            </div>
          )}
        </section>
      )}

      <SectionCard title={t("presentLevels")} countLabel={t("countItems", { count: presentLevels.length })}>
        {presentLevels.length === 0 ? (
          <p className="text-muted">{t("presentLevelsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {presentLevels.map((pl, i) => (
              <li key={pl.id ?? i}>
                <span className="font-extrabold text-ink">{pl.area ?? t("areaUnlabeled")}</span>
                {pl.narrative ? <span> — {pl.narrative}</span> : null}
                {Array.isArray(pl.evidence) && pl.evidence.length > 0 ? (
                  <span className="ml-1 text-xs font-semibold text-muted">
                    {t("evidenceCitations", { count: pl.evidence.length })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard
        title={t("goals")}
        countLabel={t("countItems", { count: v.goals.length })}
        action={
          <button
            type="button"
            className="rounded-pill border border-default bg-card px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface"
            onClick={() => onSwitchTab("progress")}
          >
            {t("openGoals")}
          </button>
        }
      >
        {v.goals.length === 0 ? (
          <p className="text-muted">{t("goalsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {v.goals.map((g) => (
              <li key={g.id}>
                <span className="text-xs font-extrabold uppercase tracking-wide text-muted">{g.domain}</span>{" "}
                {g.statement}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={t("accommodations")} countLabel={t("countItems", { count: accommodations.length })}>
        {accommodations.length === 0 ? (
          <p className="text-muted">{t("accommodationsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {accommodations.map((a, i) => (
              <li key={a.id ?? i}>
                <span className="font-extrabold text-ink">{a.name ?? t("areaUnlabeled")}</span>
                {a.description ? <span> — {a.description}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={t("services")} countLabel={t("countItems", { count: services.length })}>
        {services.length === 0 ? (
          <p className="text-muted">{t("servicesEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead className="text-xs font-extrabold uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-1.5 pr-3">{t("serviceCol")}</th>
                  <th className="py-1.5 pr-3">{t("frequencyCol")}</th>
                  <th className="py-1.5 pr-3">{t("minutesCol")}</th>
                </tr>
              </thead>
              <tbody>
                {services.map((sp) => (
                  <tr key={sp.id} className="border-t border-default">
                    <td className="py-1.5 pr-3 font-bold text-ink">{sp.serviceType}</td>
                    <td className="py-1.5 pr-3">
                      {sp.frequency ? `${sp.frequency.count}× / ${sp.frequency.period}` : t("frequencyUnrecorded")}
                    </td>
                    <td className="py-1.5 pr-3">{sp.sessionMinutes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title={t("placementTransition")}>
        {placements.length === 0 ? (
          <p className="text-muted">{t("placementEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {placements.map((p, i) => (
              <li key={p.id ?? i}>
                <div>{p.placementDescription ?? t("areaUnlabeled")}</div>
                {p.lreStatement ? <div className="text-xs text-muted">{p.lreStatement}</div> : null}
                {typeof p.generalEducationPercent === "number" ? (
                  <div className="text-xs text-muted">
                    {t("genEdPercent", { percent: p.generalEducationPercent })}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs font-semibold text-muted">
          {transitionPlans.length > 0
            ? t("transitionRecorded", { count: transitionPlans.length })
            : t("transitionNone")}
        </p>
      </SectionCard>
    </div>
  );
}
