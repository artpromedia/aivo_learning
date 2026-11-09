"use client";
import { Lock } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { DISCOVERY_AREA_ORDER, type DiscoveryAreaKey } from "@/lib/api/family-learning-profile.v2";
import type { OmittedGroup, RoleScopedAreaSummary, RoleScopedPlacementSummaryDTO } from "@/lib/brain-clone/team.v2";
import { Card } from "@/components/primitives/Card";
import { AREA_META } from "@/components/parent/learning-profile/area-meta";

export interface RoleScopedPlacementSummaryProps {
  summary: RoleScopedPlacementSummaryDTO;
  inputHref: string;
}

const STATE_TONE: Record<string, string> = { sufficient: "text-emerald-700", provisional: "text-amber-700", insufficient: "text-amber-700", deferred: "text-orange-700", inaccessible: "text-orange-700", unsupported: "text-orange-700" };
const orderAreas = (areas: RoleScopedAreaSummary[]) => DISCOVERY_AREA_ORDER.map((k) => areas.find((a) => a.key === k)).filter((a): a is RoleScopedAreaSummary => !!a);

function LockedRow({ group }: { group: OmittedGroup }) {
  const t = useTranslations("careTeam.placementSummary");
  return (
    <div className="flex justify-between gap-2 text-[12.5px] text-slate-500" data-omitted={group}>
      <span className="flex items-center gap-1.5"><Lock className="h-3 w-3" aria-hidden="true" />{t(`omitted.${group}`)}</span>
      <span>{t("notInGrant")}</span>
    </div>
  );
}

function Header({ title, approved }: { title: string; approved: string }) {
  const t = useTranslations("careTeam.placementSummary");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="m-0 font-display text-sm font-bold text-slate-900">{title}</h2>
      <span className="flex items-center gap-1 rounded-pill bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600"><Lock className="h-3 w-3" aria-hidden="true" />{t("readOnly")}</span>
      <span className="ml-auto rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{approved}</span>
    </div>
  );
}

/**
 * Teacher / therapist / caregiver placement summary (boards 1h–1j). Renders ONLY the server projection:
 * no field is derived from the parent payload, and `omitted[]` is what produces the locked rows.
 */
export function RoleScopedPlacementSummary({ summary, inputHref }: RoleScopedPlacementSummaryProps) {
  const t = useTranslations("careTeam.placementSummary");
  const tSubjects = useTranslations("parent.learningProfile.subjects");
  const approved = t("approved", { version: summary.profileVersion, date: summary.approvedAtLabel });
  const areas = orderAreas(summary.areas);
  const footerHref = <Link href={inputHref} className="inline-flex h-10 items-center rounded-2xl border border-slate-200 bg-white px-4 text-sm font-extrabold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2">{summary.role === "caregiver" ? t("addNotice") : t("addInput")}</Link>;

  if (summary.role === "teacher") {
    return (
      <Card className="flex flex-col gap-3 p-6" data-role="teacher">
        <Header title={t("title")} approved={approved} />
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="text-left text-[10.5px] font-extrabold uppercase tracking-[.07em] text-slate-500">
              <th scope="col" className="pb-2 font-extrabold">{t("col.area")}</th><th scope="col" className="pb-2 font-extrabold">{t("col.classTarget")}</th><th scope="col" className="pb-2 font-extrabold">{t("col.startAt")}</th><th scope="col" className="pb-2 font-extrabold">{t("col.supports")}</th><th scope="col" className="pb-2 font-extrabold">{t("col.evidence")}</th>
            </tr>
          </thead>
          <tbody>
            {areas.map((a) => {
              const academic = a.key === "math" || a.key === "ela";
              return (
                <tr key={a.key} className="border-t border-slate-100 align-top">
                  <th scope="row" className="flex items-center gap-1.5 py-2 pr-3 text-left font-extrabold text-slate-900"><span className={`h-2 w-2 rounded-full ${AREA_META[a.key].dotClass}`} aria-hidden="true" />{tSubjects(a.key)}</th>
                  <td className="py-2 pr-3 font-bold text-slate-900">{academic ? a.classTarget ?? "—" : <span className="text-slate-500">{t("noGrade")}</span>}</td>
                  <td className="py-2 pr-3 text-slate-900">{academic ? (<>{a.instructionalStart ?? t("notServed")}{a.instructionalStartNote ? <><br /><span className="text-slate-500">{a.instructionalStartNote}</span></> : null}</>) : <span className="text-slate-500">{a.key === "speech" ? t("communicationProfile") : t("skillsSupports")}</span>}</td>
                  <td className="py-2 pr-3 text-slate-700">{a.supports.join(" · ") || "—"}</td>
                  <td className="py-2 text-slate-500">{a.evidence.assessedAtLabel} · <span className={`font-bold ${STATE_TONE[a.evidence.state] ?? "text-slate-600"}`}>{t(`state.${a.evidence.state}`)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {summary.omitted.map((g) => <LockedRow key={g} group={g} />)}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">{footerHref}<p className="m-0 text-[11.5px] text-slate-500">{t("teacherFooter")}</p></div>
      </Card>
    );
  }

  if (summary.role === "therapist") {
    const speech = areas.find((a) => a.key === "speech");
    const sel = areas.find((a) => a.key === "sel");
    return (
      <Card className="flex flex-col gap-3 p-6" data-role="therapist">
        <Header title={t("communicationTitle")} approved={approved} />
        {summary.communication ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {summary.communication.dimensions.map((d) => (
              <div key={d.key} className="rounded-[10px] border border-slate-100 bg-slate-50 px-2.5 py-2"><div className="text-[10.5px] font-extrabold uppercase tracking-wide text-slate-500">{d.label}</div><div className="mt-0.5 text-[13px] font-bold text-slate-900">{d.level}</div></div>
            ))}
            <div className="rounded-[10px] border border-slate-100 bg-slate-50 px-2.5 py-2"><div className="text-[10.5px] font-extrabold uppercase tracking-wide text-slate-500">{t("accessMode")}</div><div className="mt-0.5 text-[13px] font-bold text-slate-900">{summary.communication.accessMode}</div></div>
          </div>
        ) : <LockedRow group="communication_dimensions" />}
        {summary.communication?.measureNote ? <p className="m-0 text-[12.5px] leading-snug text-slate-700"><b className="text-slate-900">{t("measure")}</b> {summary.communication.measureNote}</p> : null}
        <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-2.5">
          <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-slate-800">{t("accessContext")}</div>
          {summary.readingDemand ? <div className="flex justify-between gap-2 text-[12.5px]"><span className="text-slate-500">{t("readingDemand")}</span><span className="font-bold text-slate-900">{summary.readingDemand}</span></div> : null}
          {summary.omitted.map((g) => <LockedRow key={g} group={g} />)}
          {sel?.supports.length ? <div className="flex justify-between gap-2 text-[12.5px]"><span className="text-slate-500">{t("selSupports")}</span><span className="font-bold text-slate-900">{sel.supports.join(" · ")}</span></div> : null}
          {speech?.supports.length ? <div className="flex justify-between gap-2 text-[12.5px]"><span className="text-slate-500">{t("speechSupports")}</span><span className="font-bold text-slate-900">{speech.supports.join(" · ")}</span></div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">{footerHref}<p className="m-0 text-[11.5px] text-slate-500">{t("therapistFooter")}</p></div>
      </Card>
    );
  }

  // caregiver — supports, strengths and coverage only. No level field exists on this branch.
  return (
    <Card className="flex flex-col gap-3 p-6" data-role="caregiver">
      <div className="flex flex-wrap items-center gap-2"><h2 className="m-0 font-display text-sm font-bold text-slate-900">{t("supportsTitle")}</h2><span className="ml-auto rounded-pill bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{approved}</span></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {areas.map((a) => (
          <div key={a.key} className="flex flex-col gap-1 rounded-[12px] bg-slate-50 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900"><span className={`h-2 w-2 rounded-full ${AREA_META[a.key].dotClass}`} aria-hidden="true" />{t(`caregiverArea.${a.key as DiscoveryAreaKey}`)}</div>
            <div className="text-xs text-slate-700">{a.supports.join(" · ") || t("noSupportsYet")}</div>
            <span className={`self-start rounded-pill px-1.5 py-0.5 text-[10px] font-extrabold ${a.evidence.state === "sufficient" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{t(`state.${a.evidence.state}`)}</span>
          </div>
        ))}
      </div>
      {summary.sel?.strengths?.length ? (
        <div className="flex flex-col gap-1.5"><div className="text-[11.5px] font-extrabold uppercase tracking-wide text-slate-800">{t("strengths")}</div><ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">{summary.sel.strengths.map((s) => <li key={s} className="rounded-pill bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{s}</li>)}</ul></div>
      ) : null}
      <div className="border-t border-slate-100 pt-2.5">{summary.omitted.map((g) => <LockedRow key={g} group={g} />)}</div>
      <div className="flex flex-wrap items-center gap-2">{footerHref}<p className="m-0 text-[11.5px] text-slate-500">{t("caregiverFooter")}</p></div>
    </Card>
  );
}
