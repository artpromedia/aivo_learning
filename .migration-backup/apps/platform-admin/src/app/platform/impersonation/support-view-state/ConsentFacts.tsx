import { useFormatter, useTranslations } from "next-intl";
import {
  classifySupportConsent,
  type SupportConsent,
  type SupportSession,
} from "@/lib/platform-api/d05-support-state";
import type { D05Read } from "@/lib/platform-api/d05-read-state";

export function ConsentFacts({
  session,
  read,
}: {
  session: SupportSession;
  read: D05Read<SupportConsent>;
}) {
  const t = useTranslations("d05Operations");
  const platformT = useTranslations("platformB.common");
  const copy = useTranslations("crossServiceReads");
  const format = useFormatter();
  const missing = copy("fields.notRecorded");
  const date = (value: string | null) => value && Number.isFinite(Date.parse(value))
    ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : missing;
  const result = classifySupportConsent(session, read);
  const noCurrentConsent =
    read.state === "ok" && read.data.consent === null && !session.consentId && !result.mismatch;
  return (
    <section className="my-3 space-y-2 break-words">
      <h4>{t("consentTitle")}</h4>
      <p role="status">
        {noCurrentConsent
          ? platformT("noConsent")
          : result.state === "unknown" || result.state === "unavailable"
            ? platformT("consentUnknown")
            : t(`consentStates.${result.state}`)}
      </p>
      {result.mismatch ? <p role="alert">{t("consentMismatch")}</p> : null}
      {read.state === "ok" ? (
        <>
          {read.data.consent ? <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {(["id", "subjectUserId", "tenantId", "policyVersion", "scope", "grantedAt", "expiresAt", "revokedAt"] as const).map((key) => (
              <div key={key}>
                <dt className="font-bold">{copy(`fields.${key === "id" ? "consentId" : key}`)}</dt>
                <dd>{["grantedAt", "expiresAt", "revokedAt"].includes(key)
                  ? date(read.data.consent![key]) : read.data.consent![key] ?? missing}</dd>
              </div>
            ))}
          </dl> : null}
          <h5>{t("revocations")}</h5>
          {read.data.revocations.length ? (
            <ul>
              {read.data.revocations.map((event, index) => {
                // Free-form text from the audit event's details, not a wire code.
                const auditedReason = event.reason ?? missing;
                return (
                  <li key={index} className="my-2">
                    {copy("fields.actorUnknown")} · {event.actorRole ?? missing} ·{" "}
                    {auditedReason} · {date(event.at)}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>{t("noEvidence")}</p>
          )}
          <p className="text-xs">{copy("fields.sourceAsOf")}: {date(read.data.asOf)}</p>
        </>
      ) : null}
    </section>
  );
}
