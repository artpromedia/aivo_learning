"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DialogTrap } from "@aivo/overlay-kit";
import { CircleAlert, Plus, ShieldAlert } from "lucide-react";
import {
  getCorrectionIncidents,
  openCorrectionIncident,
  type CorrectionIncident,
  type CorrectionKind,
} from "@/lib/platform-api/corrections";

const KIND_OPTIONS: CorrectionKind[] = [
  "content_version",
  "generated_script",
  "rubric_version",
  "scorer_version",
];

export function CorrectionsClient({ canManage }: { canManage: boolean }) {
  const [incidents, setIncidents] = useState<CorrectionIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);

  async function load() {
    setLoading(true);
    const result = await getCorrectionIncidents();
    setLoading(false);
    if (result.status === "success") {
      setIncidents(result.data.incidents);
      setUnavailable(false);
    } else if (result.status === "empty") {
      setIncidents([]);
      setUnavailable(false);
    } else {
      setUnavailable(true);
    }
  }

  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!dialog) trigger.current?.focus();
  }, [dialog]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    let result;
    try {
      const start = new Date(
        String(form.get("servingWindowStart")),
      ).toISOString();
      const rawEnd = String(form.get("servingWindowEnd"));
      result = await openCorrectionIncident({
        incidentKey: String(form.get("incidentKey")),
        kind: String(form.get("kind")) as CorrectionKind,
        affectedRef: JSON.parse(String(form.get("affectedRef"))),
        servingWindowStart: start,
        servingWindowEnd: rawEnd ? new Date(rawEnd).toISOString() : undefined,
        tenantId: String(form.get("tenantId")) || undefined,
        reason: String(form.get("reason")),
        authoritativeRefs: JSON.parse(
          String(form.get("authoritativeRefs") || "{}"),
        ),
        adultExplanation: String(form.get("adultExplanation")) || undefined,
      });
    } catch {
      setPending(false);
      setError("Check the JSON references and serving-window dates.");
      return;
    }
    setPending(false);
    if (result.status === "success") {
      setDialog(false);
      setMessage(`Incident opened. ${result.data.incident.id}`);
      await load();
    } else {
      setError(
        result.status === "error"
          ? result.error
          : "The incident could not be opened.",
      );
    }
  }

  return (
    <section className="rounded-2xl border border-plane-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 px-5 py-4">
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">
            Incidents
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Incident state and version are owned by learning-svc.
          </p>
        </div>
        {canManage ? (
          <button
            ref={trigger}
            type="button"
            onClick={() => setDialog(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-aivo-primary px-4 text-sm font-bold text-white hover:bg-aivo-primary/90"
          >
            <Plus className="h-4 w-4" aria-hidden /> Open incident
          </button>
        ) : null}
      </header>
      <div aria-live="polite" className="sr-only">
        {message}
      </div>
      {loading ? (
        <p className="p-6 text-sm text-slate-500" role="status">
          Loading incidents…
        </p>
      ) : unavailable ? (
        <div
          className="flex items-start gap-3 p-6 text-sm text-slate-600"
          role="alert"
        >
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <div>
            <strong className="block text-ink">
              Corrections are unavailable
            </strong>
            <p>
              learning-svc could not be reached. No incidents are shown as zero.
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 font-bold text-aivo-primary underline"
            >
              Retry
            </button>
          </div>
        </div>
      ) : incidents.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">
          No correction incidents yet.
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-plane-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Incident</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Version</th>
                  <th className="px-5 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-plane-100">
                {incidents.map((incident) => (
                  <tr key={incident.id} className="hover:bg-plane-50/70">
                    <td className="px-5 py-4">
                      <Link
                        className="font-bold text-aivo-primary underline-offset-2 hover:underline"
                        href={`/platform/corrections/${encodeURIComponent(incident.id)}`}
                      >
                        {incident.incidentKey}
                      </Link>
                      <span className="mt-1 block font-mono text-xs text-slate-400">
                        {incident.id}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {incident.kind.replaceAll("_", " ")}
                    </td>
                    <td className="px-5 py-4">
                      <StatusLabel status={incident.status} />
                    </td>
                    <td className="px-5 py-4 tabular-nums">
                      {incident.version}
                    </td>
                    <td className="px-5 py-4 text-slate-500">
                      {new Date(incident.updatedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-plane-100 md:hidden">
            {incidents.map((incident) => (
              <li key={incident.id} className="p-4">
                <Link
                  href={`/platform/corrections/${encodeURIComponent(incident.id)}`}
                  className="font-bold text-aivo-primary underline-offset-2 hover:underline"
                >
                  {incident.incidentKey}
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600">
                  <span>{incident.kind.replaceAll("_", " ")}</span>
                  <StatusLabel status={incident.status} />
                  <span>Version {incident.version}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {dialog ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="open-correction-title"
            className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"
          >
            <DialogTrap onClose={() => setDialog(false)} />
            <h2
              id="open-correction-title"
              className="font-heading text-xl font-semibold text-ink"
            >
              Open correction incident
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Provide the affected serving window and an idempotent incident
              key.
            </p>
            <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                Incident key
                <input
                  required
                  name="incidentKey"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                Kind
                <select
                  name="kind"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                >
                  {KIND_OPTIONS.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                Tenant ID (optional)
                <input
                  name="tenantId"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                Affected reference (JSON)
                <textarea
                  required
                  name="affectedRef"
                  defaultValue='{"contentVersion":"","itemIds":[]}'
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                Serving window start
                <input
                  required
                  type="datetime-local"
                  name="servingWindowStart"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                Serving window end
                <input
                  type="datetime-local"
                  name="servingWindowEnd"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                Authoritative references (JSON)
                <textarea
                  name="authoritativeRefs"
                  defaultValue="{}"
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                Reason
                <textarea
                  required
                  name="reason"
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                Adult explanation (optional)
                <textarea
                  name="adultExplanation"
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              {error ? (
                <p
                  role="alert"
                  className="text-sm font-semibold text-red-700 sm:col-span-2"
                >
                  {error}
                </p>
              ) : null}
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setDialog(false)}
                  className="min-h-10 rounded-lg border border-plane-300 px-4 text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  aria-busy={pending}
                  className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-60"
                >
                  {pending ? "Opening…" : "Open incident"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function StatusLabel({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-plane-200 px-2.5 py-1 text-xs font-bold text-slate-700">
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
      {status.replaceAll("_", " ")}
    </span>
  );
}
