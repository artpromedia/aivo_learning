"use client";
import { useState } from "react";
import { api, download, ensureRecentFactor, type Me, type Row } from "./api";
import { Feedback, Loading, Table, time, useAction, useRead } from "./shared";

export function Reports({ me }: { me: Me }) {
  const [version, refresh] = useState(0),
    [selection, select] = useState<{
      run: Row;
      catalog: Row;
      runId: string;
    } | null>(null);
  const catalog = useRead(
    "reports/released-catalog?workspace=" + encodeURIComponent(me.activeRole),
    version,
  );
  const schedules = useRead(
    me.permissions.includes("schedules.view") ? "report-schedules" : null,
    version,
  );
  const action = useAction(),
    [frequency, setFrequency] = useState("weekly");
  async function open(item: Row, existing?: string) {
    select(null);
    const id =
      existing ??
      (
        await api(
          "reports/" + encodeURIComponent(item.reportId) + "/snapshots",
          "POST",
          {
            definitionVersion: item.definitionVersion,
            requestedAudience: me.activeRole,
            scopeRef: item.scope,
            period: item.period,
            filters: item.filters,
          },
        )
      ).runId;
    const run = await api("report-runs/" + encodeURIComponent(id));
    select({ run, catalog: item, runId: id });
  }
  return (
    <>
      <Feedback value={action} />
      <section>
        <h2>Released reports</h2>
        {!catalog.data ? (
          <Loading error={catalog.error} />
        ) : (
          <Table
            head={["Report", "Scope", "Source updated", ""]}
            empty="No reports have been released to this assignment."
          >
            {catalog.data.items.map((r: Row) => (
              <tr key={r.reportId + r.scope}>
                <td>{r.reportId}</td>
                <td>{r.scope}</td>
                <td>{time(r.sourceWatermark)}</td>
                <td>
                  <button
                    disabled={action.busy}
                    onClick={() => action.run(() => open(r))}
                  >
                    Open report
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      {selection && (
        <section>
          <h2>{selection.catalog.reportId} report</h2>
          <p>
            {time(selection.run.window.start)} to{" "}
            {time(selection.run.window.end)} · {selection.run.window.timezone}
          </p>
          <Table head={["Metric", "Release status", "Value"]}>
            {selection.run.metrics.map((m: Row) => (
              <tr key={m.metricId}>
                <td>
                  {selection.catalog.metricDefinitions?.find(
                    (d: Row) => d.id === m.metricId,
                  )?.title ?? m.metricId}
                </td>
                <td>{m.status.replaceAll("_", " ")}</td>
                <td>
                  {m.status === "released"
                    ? String(m.value) + " " + m.unit
                    : "Withheld"}
                </td>
              </tr>
            ))}
          </Table>
          <div className="wf-actions">
            {me.permissions.includes("reports.export") &&
              ["csv", "pdf"].map((format) => (
                <button
                  key={format}
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      const purpose = "aggregate-report";
                      await ensureRecentFactor(me, {
                        purpose,
                        format,
                        snapshot: selection.run.lockedSnapshotId,
                      });
                      const j = await api("exports", "POST", {
                        snapshotId: selection.run.lockedSnapshotId,
                        format,
                        purpose,
                        recipients: [me.staffId],
                      });
                      const b = await api<Blob>(
                        "exports/" + j.jobId + "/download",
                        "POST",
                        { purpose, recipientRef: me.staffId },
                      );
                      download(b, format);
                      return "Download authorized.";
                    })
                  }
                >
                  Download {format.toUpperCase()}
                </button>
              ))}
          </div>
          {me.permissions.includes("schedules.create") && (
            <div className="wf-actions">
              <label>
                Check for new releases
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
              <button
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await api("report-schedules", "POST", {
                      runId: selection.runId,
                      frequency,
                    });
                    refresh((v) => v + 1);
                    return "Report scheduled to your staff inbox.";
                  })
                }
              >
                Schedule to my inbox
              </button>
            </div>
          )}
        </section>
      )}
      {me.permissions.includes("schedules.view") && (
        <section>
          <h2>My report schedules</h2>
          {!schedules.data ? (
            <Loading error={schedules.error} />
          ) : (
            <Table
              head={["Report", "Frequency", "Status", "Next check", "Actions"]}
              empty="You have no scheduled reports."
            >
              {schedules.data.items.map((r: Row) => (
                <tr key={r.id}>
                  <td>
                    {r.reportId}
                    <small>{r.scope}</small>
                  </td>
                  <td>{r.frequency}</td>
                  <td>{r.state}</td>
                  <td>{time(r.nextDue)}</td>
                  <td>
                    {r.runId && (
                      <button
                        disabled={action.busy}
                        onClick={() =>
                          action.run(() =>
                            open(
                              catalog.data?.items.find(
                                (c: Row) =>
                                  c.reportId === r.reportId &&
                                  c.scope === r.scope,
                              ) ?? r,
                              r.runId,
                            ),
                          )
                        }
                      >
                        Open latest
                      </button>
                    )}
                    {me.permissions.includes("schedules.edit") && (
                      <button
                        disabled={action.busy}
                        onClick={() =>
                          action.run(async () => {
                            await api("report-schedules/" + r.id, "PATCH", {
                              revision: r.revision,
                              enabled: !r.enabled,
                            });
                            refresh((v) => v + 1);
                          })
                        }
                      >
                        {r.enabled ? "Pause" : "Resume"}
                      </button>
                    )}
                    {me.permissions.includes("schedules.delete") && (
                      <button
                        disabled={action.busy}
                        onClick={() =>
                          action.run(async () => {
                            await api("report-schedules/" + r.id, "DELETE", {
                              revision: r.revision,
                            });
                            refresh((v) => v + 1);
                            return "Schedule removed.";
                          })
                        }
                      >
                        Remove schedule
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </section>
      )}
    </>
  );
}
