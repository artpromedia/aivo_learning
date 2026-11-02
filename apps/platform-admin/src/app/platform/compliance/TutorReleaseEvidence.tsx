import Link from "next/link";
import { useTranslations } from "next-intl";
import type {
  TutorCertification,
  TutorCoverage,
  TutorEvidenceRead,
} from "@/lib/platform-api/tutor-release-evidence";

export function CoverageEvidence({
  source,
  retryHref = "/platform/compliance",
}: {
  source: TutorEvidenceRead<TutorCoverage>;
  retryHref?: string;
}) {
  const t = useTranslations("platformB.compliance.tutorEvidence");
  const wire = useTranslations("platformB.complianceWork.tutorWire");
  const missing = source.data?.cells.filter((cell) =>
    ["unresolvable", "starter_only"].includes(cell.resolution),
  );
  return (
    <section aria-label={t("coverage")} className="my-4 space-y-3 text-sm">
      <h3 className="font-bold">{t("coverage")}</h3>
      <p>{t("coverageNote")}</p>
      <p className="break-words">
        {source.source} · {source.readAt}
      </p>
      {source.data ? (
        <>
          <p>
            {source.data.generatedAt} · {wire("includesCmsCatalog")}:{" "}
            {source.data.includesCmsCatalog ? wire("yes") : wire("no")}
          </p>
          {!source.data.includesCmsCatalog ? (
            <p role="alert">{t("seedsOnly")}</p>
          ) : null}
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(source.data.summary, null, 2)}
          </pre>
          {source.state === "empty" ? <p role="status">{t("empty")}</p> : null}
          <h4 className="font-bold">{t("missing")}</h4>
          {missing?.length ? (
            <ul className="space-y-2">
              {missing.map((cell, index) => (
                <li key={index}>
                  <Link
                    href="/platform/content/sufficiency"
                    className="text-aivo-primary underline"
                  >
                    {cell.tutorKey} · {cell.subject} · {cell.gradeBand} ·{" "}
                  {wire.has(`declared.${cell.declared}`) ? wire(`declared.${cell.declared}`) : wire("unknown")} ·{" "}
                  {wire.has(`resolutions.${cell.resolution}`) ? wire(`resolutions.${cell.resolution}`) : wire("unknown")}
                  </Link>
                  <span className="block break-words">
                    {JSON.stringify(cell.candidateSources)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("noMissing")}</p>
          )}
        </>
      ) : (
        <>
          <p role="status">
            {t(source.state)} · {source.reasonCode}
          </p>
          {source.retryable ? (
            <a href={retryHref} className="text-aivo-primary underline">
              {t("retry")}
            </a>
          ) : null}
        </>
      )}
      <Link
        href="/platform/content/sufficiency"
        className="text-aivo-primary underline"
      >
        {t("sufficiency")}
      </Link>
    </section>
  );
}

export function TutorReleaseEvidence({
  certification,
  coverage,
}: {
  certification: TutorEvidenceRead<TutorCertification>;
  coverage: TutorEvidenceRead<TutorCoverage>;
}) {
  const t = useTranslations("platformB.compliance.tutorEvidence");
  const wire = useTranslations("platformB.complianceWork.tutorWire");
  return (
    <section
      aria-label={t("title")}
      className="my-6 space-y-3 rounded-card border border-ws-border bg-ws-surface p-4 text-sm"
    >
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p>{t("authorityNote")}</p>
      <p>{t("scopeLimit")}</p>
      <p className="break-words">
        {certification.source} · {certification.readAt}
      </p>
      {certification.data ? (
        <>
          <p role="status">
            {t("state")}: <strong>{certification.data.state}</strong>{" "}
            {wire.has(`certificationStates.${certification.data.state}`) ? (
              <span>
                ({wire(`certificationStates.${certification.data.state}`)})
              </span>
            ) : null}
          </p>
          <p className="break-words">
            {t("reason")}: {certification.data.gate.reason}
          </p>
          <p>{certification.data.authority}</p>
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(
              {
                rolloutFlagOn: certification.data.rolloutFlagOn,
                gate: certification.data.gate,
                asOf: certification.data.asOf,
              },
              null,
              2,
            )}
          </pre>
          <h3 className="font-bold">{t("lifecycles")}</h3>
          {certification.data.lifecycles.length === 0 ? (
            <p role="status">{t("lifecycleUnknown")}</p>
          ) : null}
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(certification.data.lifecycles, null, 2)}
          </pre>
        </>
      ) : (
        <>
          <p role="status">
            {t(certification.state)} · {certification.reasonCode}
          </p>
          {certification.retryable ? (
            <a
              href="/platform/compliance"
              className="text-aivo-primary underline"
            >
              {t("retry")}
            </a>
          ) : null}
        </>
      )}
      <p>{t("reviewNotExposed")}</p>
      <CoverageEvidence source={coverage} />
    </section>
  );
}
