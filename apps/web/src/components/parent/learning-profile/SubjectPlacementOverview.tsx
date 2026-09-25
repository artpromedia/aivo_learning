"use client";

/**
 * SubjectPlacementOverview — the four Discovery areas as a 2×2 grid, in the
 * fixed contract order Math · ELA · Speech · SEL (D01 16). The four keys and
 * their order come from the contracts (`AREA_ORDER`); an extra area the wire
 * carries is never rendered as a fifth tile (the model's `discoveryAreasFor`
 * drops it with a warning). Math/ELA render the academic
 * `SubjectPlacementCard`; Speech/SEL render their own measured-or-pending
 * cards, which show the typed "not yet" state until a governed producer exists
 * — never simulated data.
 */
import { useTranslations } from "next-intl";
import type { DiscoveryAreaKey } from "@aivo/aivo-intelligence-contracts";
import { familyViewSections, type FamilyLearningProfileView } from "@/lib/api/family-learning-profile";
import {
  academicPlacementForArea,
  discoveryAreasFor,
  isEvidenceStale,
  subdomainRows,
} from "@/lib/family/learning-profile-model";
import { AREA_ORDER } from "./area-meta";
import { ElaPlacementCard, MathPlacementCard } from "./SubjectPlacementCard";
import { CommunicationProfileCard } from "./CommunicationProfileCard";
import { SELProfileCard } from "./SELProfileCard";

export function SubjectPlacementOverview({
  view,
  learnerName,
  onOpenEvidence,
}: {
  view: FamilyLearningProfileView;
  learnerName: string;
  onOpenEvidence: (areaKey: DiscoveryAreaKey) => void;
}) {
  const t = useTranslations("parent.learningProfile.fourAreas");
  const areas = discoveryAreasFor(view);
  const byKey = new Map(areas.map((a) => [a.key, a]));
  const sections = familyViewSections(view);
  const subdomains = subdomainRows(view);
  const mathPlacement = academicPlacementForArea(view, "math");

  return (
    <section aria-label={t("title")}>
      <h2 className="font-heading text-[15px] font-bold text-ink">{t("title")}</h2>
      <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{t("subtitle")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {AREA_ORDER.map((meta) => {
          const row = byKey.get(meta.key)!;
          switch (meta.key) {
            case "math":
              return (
                <MathPlacementCard
                  key="math"
                  placement={mathPlacement}
                  coverage={row}
                  stale={isEvidenceStale(mathPlacement)}
                  learnerName={learnerName}
                  onOpenEvidence={() => onOpenEvidence("math")}
                />
              );
            case "ela":
              return (
                <ElaPlacementCard
                  key="ela"
                  subdomains={subdomains}
                  coverage={row}
                  stale={subdomains.some((s) => isEvidenceStale(s.placement))}
                  learnerName={learnerName}
                  onOpenEvidence={() => onOpenEvidence("ela")}
                />
              );
            case "speech":
              return (
                <CommunicationProfileCard
                  key="speech"
                  profile={sections.communicationProfile}
                  coverage={row.state}
                  learnerName={learnerName}
                />
              );
            case "sel":
              return <SELProfileCard key="sel" profile={sections.selProfile} coverage={row.state} />;
            default:
              return null;
          }
        })}
      </div>
    </section>
  );
}
