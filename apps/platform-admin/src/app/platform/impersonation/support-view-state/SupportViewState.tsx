import Link from "next/link";
import {
  classifySupportSession,
  supportHistoryForDisplay,
  type SupportConsent,
  type SupportSession,
} from "@/lib/platform-api/d05-support-state";
import { ConsentFacts } from "./ConsentFacts";
import { textField, type D05Read } from "@/lib/platform-api/d05-read-state";

const dependency =
  "Needs operator-scoped consent-state and revocation-history reads via the BFF. GET /api/impersonation/consents is caller-owned and not BFF-proxied.";
export function SupportSessionFacts({
  session,
  now,
  consent,
}: {
  session: SupportSession;
  now: number;
  consent?: D05Read<SupportConsent>;
}) {
  const state = classifySupportSession(session, now);
  return (
    <article className="my-4 rounded-xl border p-4">
      <h3>
        Session {textField(session.id)} — {state}
      </h3>
      {state === "expired-unrecorded" ? (
        <p>Past endsAt; server did not record end.</p>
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
            <dt>{key}</dt>
            <dd>{textField(session[key])}</dd>
          </div>
        ))}
      </dl>
      <p>
        Support view: read-only. allowWrites:{" "}
        {session.allowWrites === undefined
          ? "not recorded"
          : String(session.allowWrites)}
      </p>
      {session.allowWrites === true ? (
        <p role="alert">
          Warning: wire allowWrites is true; this does not establish permission
          to write.
        </p>
      ) : null}
      {consent ? (
        <ConsentFacts session={session} read={consent} />
      ) : (
        <>
          <p>
            Current consent state: Unknown — not readable by operators.
            consentBasis is not current validity.
          </p>
          <p>{dependency}</p>
        </>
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
  return (
    <section>
      <h1>Support-view state</h1>
      <p>Read-only observations — server-scoped to caller&apos;s authority.</p>
      <p>identity-svc · /api/impersonation/active · read at {active.readAt}</p>
      <h2>Caller&apos;s active-session read</h2>
      {active.state !== "ok" ? (
        <p>
          {active.state === "permission_limited"
            ? "Permission-limited"
            : "Unavailable"}{" "}
          — active-session state unknown.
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
        <p>Server returned no active session for this caller.</p>
      )}
      <h2>Session history</h2>
      <p>
        identity-svc · /api/impersonation/history · read at {history.readAt}
      </p>
      {history.state !== "ok" ? (
        <p>
          {history.state === "permission_limited"
            ? "Permission-limited"
            : "Unavailable"}{" "}
          — session history unknown.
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
        <p>No sessions returned in the server-scoped history.</p>
      )}
      {!consents ? (
        <>
          <h2>Revocation history — Unavailable</h2>
          <p>
            {dependency} support.consent.revoked audit events exist; this page
            cannot read their history.
          </p>
        </>
      ) : null}
      {canAudit ? (
        <p>
          <Link href="/platform/audit">Audit console</Link>
        </p>
      ) : null}
      <Link href="/platform/impersonation">
        Manage sessions on the existing console
      </Link>
    </section>
  );
}
