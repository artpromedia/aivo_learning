import { useTranslations } from "next-intl";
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
          <pre className="whitespace-pre-wrap break-words">
            {JSON.stringify(read.data.consent, null, 2)}
          </pre>
          <h5>{t("revocations")}</h5>
          {read.data.revocations.length ? (
            <ul>
              {read.data.revocations.map((event, index) => (
                <li key={index} className="my-2">
                  {event.event} · {event.actorId} · {event.actorRole} ·{" "}
                  {event.reason ?? "—"} · {event.at}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("noEvidence")}</p>
          )}
          <p>{read.data.asOf}</p>
        </>
      ) : null}
    </section>
  );
}
