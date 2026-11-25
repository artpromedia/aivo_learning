"use client";
import { useState } from "react";
import {
  api,
  hash,
  verifyAction,
  ensureRecentFactor,
  download,
  type Me,
  type Row,
} from "./api";
import {
  Feedback,
  Field,
  Fields,
  Loading,
  Table,
  short,
  strings,
  time,
  useAction,
  useRead,
} from "./shared";

export function Policies({ me, model }: { me: Me; model: boolean }) {
  const base = model ? "operations/ai" : "operations/connectors",
    [v, refresh] = useState(0);
  const list = useRead(base, v),
    action = useAction(),
    [selected, choose] = useState<Row | null>(null);
  return (
    <section>
      <h2>{model ? "Model serving" : "Connector access"}</h2>
      <p>
        Changes require an independent reviewer. Removing a hold restores the
        underlying eligibility checks.
      </p>
      <Feedback value={action} />
      {!list.data ? (
        <Loading error={list.error} />
      ) : (
        <>
          <p>Environment · {list.data.environment}</p>
          <Table head={["Resource", "Workforce hold", "Revision", ""]}>
            {list.data.items.map((r: Row) => (
              <tr key={r.target}>
                <td>{r.target}</td>
                <td>{r.held ? "On hold" : "No workforce hold"}</td>
                <td>{r.revision}</td>
                <td>
                  {me.permissions.includes(
                    (model ? "modelOversight" : "integrations") + ".edit",
                  ) && <button onClick={() => choose(r)}>Review change</button>}
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}
      {selected && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const b = strings(e.currentTarget);
            void action.run(async () => {
              const r = await api(
                base + (model ? "/holds" : "/changes"),
                "POST",
                {
                  target: selected.target,
                  revision: selected.revision,
                  held: !selected.held,
                  reason: b.reason,
                },
              );
              choose(null);
              refresh((x) => x + 1);
              return "Sent for independent review. Approval " + r.approvalId;
            });
          }}
        >
          <h3>
            {selected.held ? "Remove hold on " : "Place hold on "}
            {selected.target}
          </h3>
          <label>
            Reason
            <select name="reason">
              <option value="incident-containment">Incident containment</option>
              <option value="approved-remediation">Remediation reviewed</option>
              <option value="policy-review">Policy review</option>
            </select>
          </label>
          <button type="submit" disabled={action.busy}>Request review</button>
          <button type="button" onClick={() => choose(null)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}
export function Spend() {
  const q = useRead("finance/spend");
  const money = (v: string | number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(Number(v) / 100);
  return (
    <section>
      <h2>Hosted AI spending</h2>
      <p>
        Settled charges and open reservations by accounting book and UTC day.
      </p>
      {!q.data ? (
        <Loading error={q.error} />
      ) : (
        <Table
          head={[
            "Tenant / book",
            "UTC day",
            "Settled",
            "Reserved",
            "Policy cap",
            "Policy expiry",
          ]}
          empty="No commissioned spend policy is visible in your accounting books."
        >
          {q.data.items.map((r: Row) => (
            <tr key={r.tenant}>
              <td>
                {r.tenant}
                <small>{r.book}</small>
              </td>
              <td>{r.day}</td>
              <td>{money(r.settledCents)}</td>
              <td>{money(r.reservedCents)}</td>
              <td>{money(r.policyCapCents)}</td>
              <td>{time(r.validUntil)}</td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}
export function Audience({ me }: { me: Me }) {
  const [query, setQuery] = useState(""),
    [next, setNext] = useState(""),
    [terms, setTerms] = useState<Row | null>(null);
  const [key, setKey] = useState(""),
    action = useAction(),
    page = useRead(query ? "adult-audiences?" + query + next : null);
  return (
    <section>
      <h2>Consenting adult audience</h2>
      <p>
        Preview eligible records, then freeze the purpose, destination and
        contact field for independent review.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const b = strings(e.currentTarget);
          setTerms({ ...b, channel: "email" });
          setKey(crypto.randomUUID());
          setNext("");
          setQuery(
            new URLSearchParams({
              campaignRef: b.campaignRef,
              period: b.period,
              purpose: b.purpose,
              channel: "email",
            }).toString(),
          );
        }}
      >
        <Field name="campaignRef" title="Campaign reference" />
        <Field name="purpose" title="Approved purpose code" />
        <Field name="period" type="month" title="Consent period (UTC)" />
        <label>
          Assignment scope
          <select name="scope">
            {me.scopeKeys.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <Field
          name="recipientEndpointRef"
          title="Approved destination reference"
        />
        <label>
          Delivery format
          <select name="format">
            <option value="csv">CSV</option>
            <option value="pdf">PDF</option>
          </select>
        </label>
        <button type="submit">Preview audience</button>
      </form>
      <Feedback value={action} />
      {query &&
        (!page.data ? (
          <Loading error={page.error} />
        ) : (
          <>
            <h3>Masked preview</h3>
            <Table
              head={[
                "Adult reference",
                "Contact",
                "Consent recorded",
                "Policy version",
              ]}
            >
              {page.data.items.map((r: Row) => (
                <tr key={r.adultContactRef}>
                  <td>{short(r.adultContactRef)}</td>
                  <td>Hidden for this role</td>
                  <td>{time(r.consentAt)}</td>
                  <td>{r.policyVersion}</td>
                </tr>
              ))}
            </Table>
            {page.data.nextCursor && (
              <button
                onClick={() =>
                  setNext(
                    "&cursor=" + encodeURIComponent(page.data!.nextCursor),
                  )
                }
              >
                Next page
              </button>
            )}
            {terms &&
              key &&
              page.data.items.length > 0 &&
              me.permissions.includes("consentContacts.export") && (
                <>
                  <Fields
                    obj={{
                      campaign: terms.campaignRef,
                      purpose: terms.purpose,
                      destination: terms.recipientEndpointRef,
                      contactField: "Email address",
                      scope: terms.scope,
                      period: terms.period,
                      format: terms.format,
                    }}
                  />
                  <button
                    disabled={action.busy}
                    onClick={() =>
                      action.run(async () => {
                        await ensureRecentFactor(me, terms);
                        const r = await api(
                          "adult-audiences/exports/prepare",
                          "POST",
                          terms,
                          { "idempotency-key": key },
                        );
                        setKey("");
                        return (
                          r.memberCount +
                          " eligible contacts frozen until " +
                          time(r.expiresAt) +
                          ". Review reference " +
                          r.approvalId
                        );
                      })
                    }
                  >
                    Freeze for independent review
                  </button>
                </>
              )}
          </>
        ))}
    </section>
  );
}
export function Audit({ me }: { me: Me }) {
  const [outcome, setOutcome] = useState(""),
    [cursor, setCursor] = useState(""),
    [v, refresh] = useState(0),
    [detail, setDetail] = useState<Row | null>(null);
  const page = useRead(
      "audit/events?" +
        new URLSearchParams({
          limit: "25",
          ...(outcome ? { outcome } : {}),
          ...(cursor ? { cursor } : {}),
        }),
      v,
    ),
    action = useAction();
  return (
    <>
      <section>
        <h2>Audit events</h2>
        <label>
          Decision outcome
          <select
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              setCursor("");
              setDetail(null);
            }}
          >
            <option value="">All outcomes</option>
            {["allowed", "denied", "failed"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Feedback value={action} />
        {!page.data ? (
          <Loading error={page.error} />
        ) : (
          <>
            <Table head={["Time", "Action", "Decision", ""]}>
              {page.data.items.map((r: Row) => (
                <tr key={r.eventId}>
                  <td>{time(r.time)}</td>
                  <td>{r.action}</td>
                  <td>{r.outcome}</td>
                  <td>
                    <button
                      disabled={action.busy}
                      onClick={() =>
                        action.run(async () => {
                          setDetail(null);
                          setDetail(await api("audit/events/" + r.eventId));
                        })
                      }
                    >
                      Inspect event
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
            {page.data.nextCursor && (
              <button
                onClick={() => {
                  setDetail(null);
                  setCursor(String(page.data!.nextCursor));
                }}
              >
                Next page
              </button>
            )}
            {cursor && (
              <button onClick={() => setCursor("")}>First page</button>
            )}
          </>
        )}
        {detail && (
          <>
            <h3>Event evidence</h3>
            <Fields
              obj={{
                ...detail.maskedEvent,
                priorHash: detail.priorHash,
                eventHash: detail.eventHash,
                checkpoint: detail.chainCheckpoint,
                reason: detail.reasonCode,
              }}
            />
          </>
        )}
      </section>
      {me.permissions.includes("auditEvents.export") && (
        <section>
          <h2>Download redacted evidence</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = strings(e.currentTarget);
              void action.run(async () => {
                const after = new Date(f.start).toISOString(),
                  before = new Date(f.end).toISOString(),
                  filter = outcome ? { outcome } : {},
                  purpose = f.purpose,
                  format = f.format,
                  recipient = me.staffId;
                const handle = await verifyAction(
                  hash([
                    "staff-evidence/v1",
                    { filter, after, before, purpose, format, recipient },
                  ]),
                );
                const j = await api(
                  "audit/evidence",
                  "POST",
                  {
                    filterSpec: filter,
                    period: { after, before },
                    purpose,
                    format,
                    recipientRef: recipient,
                  },
                  {
                    "x-step-up-handle": handle,
                    "idempotency-key": crypto.randomUUID(),
                  },
                );
                const blob = await api<Blob>(
                  "exports/" + j.jobId + "/download",
                  "POST",
                  { purpose, recipientRef: recipient },
                );
                download(blob, format);
                refresh((n) => n + 1);
                return "Evidence download authorized. Job " + j.jobId;
              });
            }}
          >
            <Field
              title="Window start (local time)"
              name="start"
              type="datetime-local"
            />
            <Field
              title="Window end (local time)"
              name="end"
              type="datetime-local"
            />
            <Field title="Certified purpose" name="purpose" />
            <label>
              Format
              <select name="format">
                <option value="csv">CSV</option>
                <option value="pdf">PDF</option>
              </select>
            </label>
            <button type="submit" disabled={action.busy}>Verify and download</button>
          </form>
        </section>
      )}
    </>
  );
}
