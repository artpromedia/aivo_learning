"use client";
import { useState } from "react";
import type { Me, Row } from "./api";
import { api } from "./api";
import { Field, Feedback, Fields, Table, useAction, strings } from "./shared";
export function Progress({ me }: { me: Me }) {
  const [rows, setRows] = useState<Row[] | null>(null),
    action = useAction();
  return (
    <section>
      <h2>Published learning progress</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = strings(e.currentTarget);
          setRows(null);
          void action.run(async () => {
            const month = new Date(f.period + "-01T00:00:00Z"),
              end = new Date(month);
            end.setUTCMonth(end.getUTCMonth() + 1);
            const query = new URLSearchParams({
              level: f.level,
              period: JSON.stringify({
                start: month.toISOString(),
                end: end.toISOString(),
                timezone: "UTC",
              }),
              ...(f.level !== "platform" ? { parentRef: f.parent } : {}),
            });
            const r = await api("progress?" + query);
            setRows(r.items);
          });
        }}
      >
        <label>
          Reporting level
          <select name="level">
            {["platform", "district", "school", "class"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <Field title="Parent scope reference" name="parent" value="platform" />
        <Field title="Reporting month (UTC)" type="month" name="period" />
        <button type="submit" disabled={action.busy}>Open published progress</button>
      </form>
      <Feedback value={action} />
      {rows?.map((r) => (
        <div key={r.snapshotId}>
          <h3>{r.aggregateLabel}</h3>
          <p>Source updated {new Date(r.asOf).toLocaleString()}</p>
          <Table head={["Metric", "Status", "Value"]}>
            {r.releasedMetrics.map((m: Row) => (
              <tr key={m.metricId}>
                <td>{m.metricId}</td>
                <td>{m.status}</td>
                <td>{m.status === "released" ? m.value : "Withheld"}</td>
              </tr>
            ))}
          </Table>
        </div>
      ))}
    </section>
  );
}
export function MyAccess({ me }: { me: Me }) {
  return (
    <section>
      <h2>Current assignment</h2>
      <Fields
        obj={{
          staff: me.staffId,
          assignment: me.assignment.id,
          role: me.activeRole,
          kind: me.assignment.kind,
          scopes: me.scopeKeys,
          expires: new Date(me.principal.expiresAtMs).toLocaleString(),
        }}
      />
      <h3>Granted permissions</h3>
      <ul>
        {[...me.permissions].sort().map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </section>
  );
}
