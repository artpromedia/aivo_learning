import Link from "next/link";
import { useTranslations } from "next-intl";
import { CoverageEvidence } from "../compliance/TutorReleaseEvidence";
import type {
  TutorCoverage,
  TutorEvidenceRead,
} from "@/lib/platform-api/tutor-release-evidence";

export function ContentActionLoop({
  coverage,
  readOnly = false,
}: {
  readOnly?: boolean;
  coverage?: TutorEvidenceRead<TutorCoverage>;
}) {
  const copy = useTranslations("paA.content");
  const t = useTranslations("d05Operations");
  return (
    <section
      aria-label={copy("contentActionLoop")}
      className="my-6 space-y-3 rounded-xl border border-ws-border bg-ws-surface p-4 text-sm"
    >
      <h2 className="text-lg font-bold text-ink">{copy("contentActionLoop")}</h2>
      <ol className="list-decimal space-y-3 pl-5">
        <li>
          <strong>{copy("missingCoverageCellAvailable")}</strong>{" "}
          <Link
            href="/platform/content/sufficiency"
            className="text-aivo-primary underline"
          >
            {" "}{copy("inspectContentSufficiency")}{" "}</Link>
          {" "}{copy("forecastCellsArePlanningInputsNotQualification")}{" "}</li>
        <li>{t("contentLoopWorkflow")}</li>
        {!readOnly ? (
          <>
            <li>
              <strong>{copy("reviewedVersionImportValidateAvailable")}</strong>{" "}
              {copy("useTheExistingImportPackDialogBelow")}
            </li>
            <li>{t("contentLoopPublish")}</li>
          </>
        ) : null}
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
