"use client";

import { CrossServiceRead, SupportConsentRead } from "@/components/platform-admin-b/CrossServiceRead";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";
import {
  classifySupportSession,
  supportHistoryForDisplay,
  type SupportConsent,
  type SupportSession,
} from "@/lib/platform-api/d05-support-state";
import { ConsentFacts } from "./ConsentFacts";
import { textField, type D05Read } from "@/lib/platform-api/d05-read-state";

export function SupportSessionFacts({
  session,
  now,
  consent,
}: {
  session: SupportSession;
  now: number;
  consent?: D05Read<SupportConsent>;
}) {
  const t = useTranslations("platformB.common");
  const copy = useTranslations("platformB.supportViewState");
  const state = classifySupportSession(session, now);
  return (
    <article className="my-4 rounded-xl border p-4">
      <h3>{copy("sessionHeading", { id: textField(session.id), state: copy(`sessionStates.${state}`) })}</h3>
      {state === "expired-unrecorded" ? (
        <p>{copy("expiredUnrecorded")}</p>
      ) : null}
      <dl>
        {(
          [
            "actorId",
            "subjectId",
            "tenantId",
            "startedAt",
            "endsAt",
            "endedAt",
            "reason",
            "justificationTicketId",
            "consentBasis",
            "consentId",
          ] as const
        ).map((key) => (
          <div key={key}>
            <dt>{copy(`fields.${key}`)}</dt>
            <dd>{textField(session[key])}</dd>
          </div>
        ))}
      </dl>
      <p>
        {copy("supportView")}{" "}
        {session.allowWrites === undefined
          ? copy("notRecorded")
          : session.allowWrites
            ? copy("yes")
            : copy("no")}
      </p>
      <p className="text-sm">{copy("consentPermissionNotice")}</p>
      {session.allowWrites === true ? (
        <p role="alert">
          {copy("writesWarning")}
        </p>
      ) : null}
      {consent ? (
        <ConsentFacts session={session} read={consent} />
      ) : (
        <SupportConsentRead session={session} />
      )}
    </article>
  );
}
export function SupportViewState({
  active,
  history,
  canAudit,
  consents,
}: {
  active: D05Read<SupportSession | null>;
  history: D05Read<SupportSession[]>;
  canAudit: boolean;
  consents?: Record<string, D05Read<SupportConsent>>;
}) {
  const t = useTranslations("platformB.supportViewState");
  return (
    <section>
      <h1>{t("title")}</h1>
      <ConsoleNote tone="readOnly">{t("subtitle")}</ConsoleNote>
      <p>{t("activeSource", { readAt: active.readAt })}</p>
      <h2>{t("activeRead")}</h2>
      {active.state !== "ok" ? (
        <p>
          {t(active.state === "permission_limited" ? "permissionLimited" : "unavailable")} {t("activeUnknown")}
        </p>
      ) : active.data ? (
        <SupportSessionFacts
          session={active.data}
          now={Date.parse(active.readAt)}
          consent={
            consents
              ? (consents[active.data.id ?? ""] ?? {
                  state: "unavailable",
                  data: null,
                  readAt: active.readAt,
                })
              : undefined
          }
        />
      ) : (
        <p>{t("noActiveSession")}</p>
      )}
      <h2>{t("history")}</h2>
      <p>{t("historySource", { readAt: history.readAt })}</p>
      {history.state !== "ok" ? (
        <p>
          {t(history.state === "permission_limited" ? "permissionLimited" : "unavailable")} {t("historyUnknown")}
        </p>
      ) : history.data.length ? (
        supportHistoryForDisplay(active, history).map((session, i) => (
          <SupportSessionFacts
            key={session.id ?? i}
            session={session}
            now={Date.parse(history.readAt)}
            consent={
              consents
                ? (consents[session.id ?? ""] ?? {
                    state: "unavailable",
                    data: null,
                    readAt: history.readAt,
                  })
                : undefined
            }
          />
        ))
      ) : (
        <p>{t("noSessions")}</p>
      )}
      <CrossServiceRead kind="revocations" />
      {!consents ? (
        <>
          <h2>{t("revocationsUnavailable")}</h2>
          <p>
            {t("consentDependency")} {t("revocationReadUnavailable")}
          </p>
        </>
      ) : null}
      {canAudit ? (
        <p>
          <Link href="/platform/audit">{t("auditConsole")}</Link>
        </p>
      ) : null}
      <Link href="/platform/impersonation">
        {t("manageSessions")}
      </Link>
    </section>
  );
}
