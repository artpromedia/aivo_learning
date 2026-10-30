import Link from "next/link";
import { useTranslations } from "next-intl";
import { CoverageEvidence } from "../compliance/TutorReleaseEvidence";
import type {
  TutorCoverage,
  TutorEvidenceRead,
} from "@/lib/platform-api/tutor-release-evidence";

export function ContentActionLoop({
  coverage,
}: {
  coverage?: TutorEvidenceRead<TutorCoverage>;
}) {
  const t = useTranslations("d05Operations");
  return (
    <section
      aria-label="Content action loop"
      className="my-6 space-y-3 rounded-card border border-ws-border bg-ws-surface p-4 text-sm"
    >
      <h2 className="text-lg font-bold text-ink">Content action loop</h2>
      <ol className="list-decimal space-y-3 pl-5">
        <li>
          <strong>Missing coverage cell — available:</strong>{" "}
          <Link
            href="/platform/content/sufficiency"
            className="text-aivo-primary underline"
          >
            Inspect content sufficiency
          </Link>
          . Forecast cells are planning inputs, not qualification.
        </li>
        <li>{t("contentLoopWorkflow")}</li>
        <li>
          <strong>Reviewed version — import + validate available:</strong> use
          the existing Import pack dialog below (content managers only).
          Structural validation and any pack-declared review are not independent
          approval.
        </li>
        <li>{t("contentLoopPublish")}</li>
        <li>{t("contentLoopServing")}</li>
        <li>
          <Link
            href="/platform/corrections"
            className="text-aivo-primary underline"
          >
            {t("corrections")}
          </Link>
        </li>
      </ol>
      {coverage ? (
        <CoverageEvidence source={coverage} retryHref="/platform/content" />
      ) : null}
    </section>
  );
}
