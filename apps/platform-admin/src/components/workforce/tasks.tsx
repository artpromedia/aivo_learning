"use client";
import { useState } from "react";
import { api, textError, type Me, type Row } from "./api";
import type { AdditionalWorkspace } from "./console";
import { Feedback, Fields, Loading, Table, time, useAction, useRead } from "./shared";
import catalog from "./workflows.json";

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanId = (value: FormDataEntryValue | null) => String(value ?? "").trim();

function formValues(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries());
}

/** SYS5 — Live identity-svc access review campaigns (API029-API031). */
function AccessReviewCampaignPanel({ me }: { me: Me }) {
  const [version, bump] = useState(0);
  const reviews = useRead("reviews" + (version ? "?v=" + version : ""));
  const action = useAction();
  const canCreate = me.permissions.includes("reviews.create");
  const canEdit = me.permissions.includes("reviews.edit");

  return (
    <>
      <Feedback value={action} />
      <section>
        <h2>Access review campaigns</h2>
        {!reviews.data ? (
          <Loading error={reviews.error} />
        ) : !reviews.data.items?.length ? (
          <p>No access review campaigns in your authorized scope.</p>
        ) : (
          <Table head={["Campaign", "Scope", "Snapshot as of", "Due", "Snapshot hash"]}>
            {reviews.data.items.map((r: Row) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.scope_key ?? r.scopeKey}</td>
                <td>{time(r.as_of ?? r.asOf)}</td>
                <td>{time(r.due_at ?? r.dueAt)}</td>
                <td>
                  <code>{String(r.snapshot_hash ?? r.snapshotHash ?? "").slice(0, 16)}</code>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      {canCreate && (
        <section>
          <h2>Open certification campaign</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const raw = formValues(e.currentTarget);
              const reviewers = String(raw.reviewers ?? "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              void action.run(async () => {
                const res = await api(
                  "reviews",
                  "POST",
                  {
                    scopeKey: String(raw.scopeKey ?? "platform").trim(),
                    dueAt: new Date(String(raw.dueAt ?? "")).toISOString(),
                    reviewers,
                  },
                  { "idempotency-key": crypto.randomUUID() },
                );
                bump((n) => n + 1);
                return "Campaign created · " + (res.id ?? "recorded");
              });
            }}
          >
            <label>
              Scope key
              <select name="scopeKey" defaultValue={me.scopeKeys[0] ?? "platform"}>
                {me.scopeKeys.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Due date
              <input required name="dueAt" type="date" />
            </label>
            <label>
              Independent reviewer IDs (comma-separated UUIDs)
              <input required name="reviewers" type="text" maxLength={240} />
            </label>
            <button type="submit" disabled={action.busy}>Open certification</button>
          </form>
        </section>
      )}
      {canEdit && (
        <section>
          <h2>Record independent disposition</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const raw = formValues(e.currentTarget);
              const campaignId = cleanId(raw.campaignId);
              const itemId = cleanId(raw.itemId);
              void action.run(async () => {
                if (!uuidRe.test(campaignId) || !uuidRe.test(itemId)) {
                  throw new Error("Enter valid campaign and item UUIDs.");
                }
                const res = await api(
                  `reviews/${encodeURIComponent(campaignId)}/items/${encodeURIComponent(itemId)}`,
                  "PATCH",
                  {
                    disposition: String(raw.disposition ?? "retain"),
                    reason: String(raw.reason ?? "").trim(),
                  },
                  { "idempotency-key": crypto.randomUUID() },
                );
                bump((n) => n + 1);
                return "Disposition recorded · " + (res.status ?? res.disposition ?? "decided");
              });
            }}
          >
            <label>
              Campaign ID
              <input required name="campaignId" type="text" maxLength={80} />
            </label>
            <label>
              Review item ID
              <input required name="itemId" type="text" maxLength={80} />
            </label>
            <label>
              Disposition
              <select name="disposition">
                <option value="retain">Retain</option>
                <option value="revoke">Request revocation</option>
                <option value="escalate">Escalate</option>
              </select>
            </label>
            <label>
              Reason
              <input required name="reason" type="text" maxLength={240} />
            </label>
            <button type="submit" disabled={action.busy}>Record independent disposition</button>
          </form>
        </section>
      )}
    </>
  );
}

/** AUD3 — Scoped access-review evidence receipt (API028 / API032). */
function ReviewEvidencePanel({ me }: { me: Me }) {
  const action = useAction();
  const [receipt, setReceipt] = useState<Row | null>(null);
  const canExport = me.permissions.includes("reviews.export");

  return (
    <>
      <Feedback value={action} />
      <section>
        <h2>Access review evidence receipt</h2>
        <p>
          Evidence receipts require an attested campaign and an independent checkpoint from the
          audit ledger owner.
        </p>
        {canExport ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const raw = formValues(e.currentTarget);
              const campaignId = cleanId(raw.campaignId);
              void action.run(async () => {
                if (!uuidRe.test(campaignId)) {
                  throw new Error("Enter a valid campaign UUID.");
                }
                const res = await api(
                  `reviews/${encodeURIComponent(campaignId)}/evidence`,
                  "POST",
                  { reason: String(raw.reason ?? "").trim() },
                  { "idempotency-key": crypto.randomUUID() },
                );
                setReceipt(res);
                return "Receipt issued · " + (res.id ?? res.exportId ?? "recorded");
              });
            }}
          >
            <label>
              Campaign ID
              <input required name="campaignId" type="text" maxLength={80} />
            </label>
            <label>
              Reason
              <select name="reason">
                <option>Scheduled access review</option>
                <option>Authorized case review</option>
                <option>Documented operational need</option>
              </select>
            </label>
            <button type="submit" disabled={action.busy}>Create redacted evidence receipt</button>
          </form>
        ) : (
          <p>Your current assignment does not permit exporting access review evidence.</p>
        )}
        {receipt && (
          <>
            <h3>Owner evidence receipt</h3>
            <Fields obj={receipt} />
          </>
        )}
      </section>
    </>
  );
}

/** PRV2 — Live assigned privacy cases + disposition submission (API069, API072, API078). */
function PrivacyDispositionPanel({ me }: { me: Me }) {
  const cases = useRead("privacy/cases");
  const action = useAction();
  const canEdit = me.permissions.includes("privacyCases.edit");
  const canApprove = me.permissions.includes("privacyCases.approve");

  return (
    <>
      <Feedback value={action} />
      <section>
        <h2>Assigned privacy requests</h2>
        {!cases.data ? (
          <Loading error={cases.error} />
        ) : !cases.data.items?.length ? (
          <p>No rights requests currently assigned to your scope.</p>
        ) : (
          <Table head={["Case", "Type", "Status", "Fulfillment due", "Identity verified"]}>
            {cases.data.items.map((r: Row) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.type}</td>
                <td>{String(r.status).replaceAll("_", " ")}</td>
                <td>{r.due ? time(r.due) : "Unassigned"}</td>
                <td>{r.verified ? "Verified" : "Pending"}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      {canEdit && (
        <section>
          <h2>Prepare disposition</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const raw = formValues(e.currentTarget);
              const caseId = cleanId(raw.caseId);
              void action.run(async () => {
                if (!uuidRe.test(caseId)) throw new Error("Enter a valid case UUID.");
                const res = await api(
                  `privacy/cases/${encodeURIComponent(caseId)}`,
                  "PATCH",
                  {
                    disposition: String(raw.resolution ?? ""),
                    reason: String(raw.reason ?? ""),
                  },
                  { "idempotency-key": crypto.randomUUID() },
                );
                return "Disposition submitted · " + (res.status ?? res.id ?? "recorded");
              });
            }}
          >
            <label>
              Assigned case ID
              <input required name="caseId" type="text" maxLength={80} />
            </label>
            <label>
              Disposition
              <select name="resolution">
                <option value="release_redacted">Release redacted response</option>
                <option value="request_erasure_review">Request erasure review</option>
              </select>
            </label>
            <label>
              Reason
              <select name="reason">
                <option>Authorized case review</option>
                <option>Documented operational need</option>
              </select>
            </label>
            <button type="submit" disabled={action.busy}>Prepare disposition</button>
          </form>
        </section>
      )}
      {canApprove && (
        <section>
          <h2>Execute approved disposition</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const raw = formValues(e.currentTarget);
              const caseId = cleanId(raw.caseId);
              void action.run(async () => {
                if (!uuidRe.test(caseId)) throw new Error("Enter a valid case UUID.");
                const res = await api(
                  `privacy/cases/${encodeURIComponent(caseId)}/execute`,
                  "POST",
                  { approvalId: cleanId(raw.approvalId) },
                  { "idempotency-key": crypto.randomUUID() },
                );
                return "Disposition executed · " + (res.receiptId ?? res.id ?? "recorded");
              });
            }}
          >
            <label>
              Assigned case ID
              <input required name="caseId" type="text" maxLength={80} />
            </label>
            <label>
              Independent approval ID
              <input required name="approvalId" type="text" maxLength={80} />
            </label>
            <button type="submit" disabled={action.busy}>Approve disposition</button>
          </form>
        </section>
      )}
    </>
  );
}

type FieldSpec =
  | { key: string; label: string; type: "text" | "number" | "date" }
  | { key: string; label: string; type: "choice"; choices: readonly string[] };

interface OwnerCommandSpec {
  heading: string;
  readPath?: string;
  submitLabel: string;
  submitPermission: string;
  method: "POST" | "PATCH" | "DELETE";
  buildPath: (values: Record<string, FormDataEntryValue>) => string;
  buildBody: (values: Record<string, FormDataEntryValue>) => Record<string, unknown> | undefined;
  fields: readonly FieldSpec[];
}

const reasonChoices = [
  "Authorized case review",
  "Documented operational need",
  "Scheduled access review",
] as const;

const ownerSpecs: Record<string, OwnerCommandSpec> = {
  trials: {
    heading: "Activate district pilot trial",
    readPath: "commercial/districts",
    submitLabel: "Activate trial",
    submitPermission: "trials.create",
    method: "POST",
    buildPath: () => "commercial/trials",
    buildBody: (v) => ({
      districtId: cleanId(v.districtId),
      seatLimit: Number(v.seats),
      endsAt: String(v.end ?? ""),
    }),
    fields: [
      { key: "districtId", label: "District ID", type: "text" },
      { key: "seats", label: "Seat limit", type: "number" },
      { key: "end", label: "Trial end date", type: "date" },
    ],
  },
  handoffs: {
    heading: "Submit signed order handoff",
    readPath: "commercial/districts",
    submitLabel: "Submit signed handoff",
    submitPermission: "handoffs.create",
    method: "POST",
    buildPath: (v) => `commercial/orders/${encodeURIComponent(cleanId(v.orderId))}/handoff`,
    buildBody: (v) => ({ reference: cleanId(v.reference) }),
    fields: [
      { key: "orderId", label: "Signed order ID", type: "text" },
      { key: "reference", label: "Implementation reference", type: "text" },
    ],
  },
  support: {
    heading: "Reissue failed staff invitation",
    readPath: "support/cases",
    submitLabel: "Reissue invitation",
    submitPermission: "invites.edit",
    method: "POST",
    buildPath: (v) => `support/cases/${encodeURIComponent(cleanId(v.caseId))}/invite-resends`,
    buildBody: (v) => ({ reason: cleanId(v.reason) }),
    fields: [
      { key: "caseId", label: "Assigned support case ID", type: "text" },
      { key: "reason", label: "Reason", type: "choice", choices: reasonChoices },
    ],
  },
  viewas: {
    heading: "Start bounded read-only support view",
    readPath: "support/cases",
    submitLabel: "Start five-minute view",
    submitPermission: "viewAs.create",
    method: "POST",
    buildPath: (v) => `support/cases/${encodeURIComponent(cleanId(v.caseId))}/view-sessions`,
    buildBody: (v) => ({ reason: cleanId(v.reason), durationMinutes: 5 }),
    fields: [
      { key: "caseId", label: "Assigned support case ID", type: "text" },
      { key: "reason", label: "Reason", type: "choice", choices: reasonChoices },
    ],
  },
  contracts: {
    heading: "Record seat reconciliation",
    readPath: "finance/accounts",
    submitLabel: "Record seat reconciliation",
    submitPermission: "contracts.edit",
    method: "POST",
    buildPath: (v) =>
      `finance/contracts/${encodeURIComponent(cleanId(v.contractId))}/renewal-review`,
    buildBody: (v) => ({ reference: cleanId(v.reference) }),
    fields: [
      { key: "contractId", label: "Contract ID", type: "text" },
      { key: "reference", label: "Reconciliation reference", type: "text" },
    ],
  },
  announcements: {
    heading: "Draft staff-only operational announcement",
    submitLabel: "Send notice for review",
    submitPermission: "announcements.create",
    method: "POST",
    buildPath: () => "operations/announcements",
    buildBody: (v) => ({ audience: "staff_only", notice: cleanId(v.notice) }),
    fields: [{ key: "notice", label: "Notice text", type: "text" }],
  },
  settings: {
    heading: "Propose configuration change",
    readPath: "operations/config",
    submitLabel: "Propose reminder frequency",
    submitPermission: "settings.edit",
    method: "POST",
    buildPath: () => "operations/config/changes",
    buildBody: (v) => ({
      settingKey: "staff.approval_reminders.frequency",
      value: cleanId(v.frequency),
    }),
    fields: [
      { key: "frequency", label: "Frequency", type: "choice", choices: ["Daily", "Weekly"] },
    ],
  },
  emergency: {
    heading: "Request bounded incident observation",
    submitLabel: "Request incident observation",
    submitPermission: "emergency.create",
    method: "POST",
    buildPath: () => "emergency-access",
    buildBody: (v) => ({
      incidentId: cleanId(v.incidentId),
      reason: cleanId(v.reason),
      durationMinutes: 15,
    }),
    fields: [
      { key: "incidentId", label: "Open incident ID", type: "text" },
      { key: "reason", label: "Reason", type: "choice", choices: reasonChoices },
    ],
  },
  learner: {
    heading: "Open reason-bound learner projection",
    submitLabel: "Open permitted fields",
    submitPermission: "learnerEvidence.view",
    method: "POST",
    buildPath: () => "progress/learner-views",
    buildBody: (v) => ({ caseId: cleanId(v.caseId), reason: cleanId(v.reason) }),
    fields: [
      { key: "caseId", label: "Verified case ID", type: "text" },
      { key: "reason", label: "Reason", type: "choice", choices: reasonChoices },
    ],
  },
};

function OwnerWorkflowPanel({ kind, me }: { kind: string; me: Me }) {
  const spec = ownerSpecs[kind];
  const current = useRead(spec?.readPath ?? "");
  const action = useAction();
  const [receipt, setReceipt] = useState<Row | null>(null);
  const [readError, setReadError] = useState("");

  if (!spec) return <p>Workflow owner specification unavailable.</p>;
  const canSubmit = me.permissions.includes(spec.submitPermission);

  return (
    <>
      <Feedback value={action} />
      {spec.readPath && (
        <section>
          <h2>Owner records</h2>
          {!current.data ? (
            <Loading error={current.error} />
          ) : Array.isArray(current.data.items) && current.data.items.length === 0 ? (
            <p>No records in your assignment.</p>
          ) : (
            <Fields obj={current.data} />
          )}
        </section>
      )}
      <section>
        <h2>{spec.heading}</h2>
        {canSubmit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setReadError("");
              const values = formValues(e.currentTarget);
              void action.run(async () => {
                try {
                  const res = await api(
                    spec.buildPath(values),
                    spec.method,
                    spec.buildBody(values),
                    { "idempotency-key": crypto.randomUUID() },
                  );
                  setReceipt(res);
                  return "Recorded · " + String(res.state ?? res.status ?? res.id ?? "submitted");
                } catch (err) {
                  setReadError(textError(err));
                  throw err;
                }
              });
            }}
          >
            {spec.fields.map((f) => (
              <label key={f.key}>
                {f.label}
                {f.type === "choice" ? (
                  <select name={f.key}>
                    {f.choices.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    name={f.key}
                    type={f.type}
                    min={f.type === "number" ? 1 : undefined}
                    max={f.type === "number" ? 10000 : undefined}
                    maxLength={240}
                  />
                )}
              </label>
            ))}
            <button type="submit" disabled={action.busy}>{spec.submitLabel}</button>
          </form>
        ) : (
          <p>Your current assignment does not hold permission to submit this action.</p>
        )}
        {readError && <p role="status">{readError}</p>}
        {receipt && (
          <>
            <h3>Owner receipt</h3>
            <Fields obj={receipt} />
          </>
        )}
      </section>
    </>
  );
}

export const additionalWorkspaces: readonly AdditionalWorkspace[] = catalog.map((w) => {
  const kind = w.id.slice(5);
  return {
    id: w.id,
    title: w.title,
    roles: w.roles,
    permission: w.permission,
    description: w.description,
    render: (me: Me) => {
      if (kind === "review") return <AccessReviewCampaignPanel me={me} />;
      if (kind === "evidence") return <ReviewEvidencePanel me={me} />;
      if (kind === "privacy") return <PrivacyDispositionPanel me={me} />;
      return <OwnerWorkflowPanel kind={kind} me={me} />;
    },
  };
});
