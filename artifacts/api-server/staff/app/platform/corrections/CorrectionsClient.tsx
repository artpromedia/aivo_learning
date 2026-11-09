"use client";
import { useTranslations } from "next-intl";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DialogTrap } from "@aivo/overlay-kit";
import { CircleAlert, Plus, ShieldAlert } from "lucide-react";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { StatStrip } from "@/components/ui/StatStrip";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { useSectionSource } from "@/components/ui/SectionState";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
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
  const copy = useTranslations("paA.corrections");
  const [asOf, setAsOf] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<CorrectionIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  useSectionSource(SOURCE_IDS.corrections, { kind: "list", status: loading ? "loading" : unavailable ? "failed" : "ready", freshness: unavailable || loading ? "unavailable" : "live" });

  async function load() {
    setLoading(true);
    const result = await getCorrectionIncidents();
    setLoading(false);
    if (result.status === "success" && Array.isArray(result.data.incidents)) {
      setIncidents(result.data.incidents);
      setAsOf(result.data.asOf ?? null);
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
    setError("");
    let payload: Parameters<typeof openCorrectionIncident>[0];
    try {
      const start = new Date(
        String(form.get("servingWindowStart")),
      ).toISOString();
      const rawEnd = String(form.get("servingWindowEnd"));
      payload = {
        incidentKey: String(form.get("incidentKey")),
        kind: String(form.get("kind")) as CorrectionKind,
        affectedRef: JSON.parse(String(form.get("affectedRef"))),
        servingWindowStart: start,
        servingWindowEnd: rawEnd ? new Date(rawEnd).toISOString() : undefined,
        reason: String(form.get("reason")),
        authoritativeRefs: JSON.parse(
          String(form.get("authoritativeRefs") || "{}"),
        ),
        adultExplanation: String(form.get("adultExplanation")) || undefined,
      };
    } catch {
      setError(copy("checkTheJSONReferencesAndServingWindow"));
      return;
    }
    setConfirm({
      operationKey: "correction.open",
      title: copy("openCorrectionIncident"),
      body: `${payload.incidentKey} · ${payload.kind} · ${payload.servingWindowStart} · ${payload.reason}`,
      confirmLabel: copy("openIncident"),
      tone: "neutral",
      onConfirm: async () => {
        setPending(true);
        const result = await openCorrectionIncident(payload);
        setPending(false);
        if (result.status === "success") {
          setDialog(false);
          setMessage(copy("incidentOpenedValue0", { value0: String(result.data.incident.id) }));
          await load();
          return { status: "succeeded" };
        }
        const message = result.status === "error" ? result.error : copy("theIncidentCouldNotBeOpened");
        setError(message);
        return { status: "failed", message };
      },
    });
  }

  const count = (status: string) => loading || unavailable ? null : String(incidents.filter((incident) => incident.status === status).length);

  return (
    <>
      <StatStrip sourceId={SOURCE_IDS.corrections} items={[
        { label: copy("identified"), value: count("identified") },
        { label: copy("impactPreviewed"), value: count("impact_previewed") },
        { label: copy("quarantined"), value: count("quarantined"), tone: "warn" },
        { label: copy("correcting"), value: count("correcting"), tone: "info" },
      ]} />
      <section className="rounded-xl border border-plane-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-plane-100 px-5 py-4">
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">
            {" "}{copy("incidents")}{" "}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {" "}{copy("incidentStateAndVersionAreOwnedBy")}{" "}</p>
        </div>
        {canManage ? (
          <button
            ref={trigger}
            type="button"
            onClick={() => setDialog(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-aivo-primary px-4 text-sm font-bold text-white hover:bg-aivo-primary/90"
          >
            <Plus className="h-4 w-4" aria-hidden /> {" "}{copy("openIncident")}{" "}</button>
        ) : null}
      </header>
      <div aria-live="polite" className="sr-only">
        {message}
      </div>
      {loading ? (
        <p className="p-6 text-sm text-slate-500" role="status">
          {" "}{copy("loadingIncidents")}{" "}</p>
      ) : unavailable ? (
        <div
          className="flex items-start gap-3 p-6 text-sm text-slate-600"
          role="alert"
        >
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <div>
            <strong className="block text-ink">
              {" "}{copy("correctionsAreUnavailable")}{" "}</strong>
            <p>
              {" "}{copy("learningSvcCouldNotBeReachedNo")}{" "}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 font-bold text-aivo-primary underline"
            >
              {" "}{copy("retry")}{" "}</button>
          </div>
        </div>
      ) : incidents.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">
          {" "}{copy("noCorrectionIncidentsYet")}{" "}</p>
      ) : (
        <SnapshotGrid sourceId={SOURCE_IDS.corrections} heading={copy("incidents")} rows={incidents} asOf={asOf} emptyTitle={copy("noCorrectionIncidents")} emptyBody={copy("learningSvcConfirmedThereAreNoIncidents")} columns={[
          { key: "incidentKey", label: copy("incident"), cardRole: "title", cell: (incident) => <Link className="font-semibold text-aivo-primary hover:underline" href={`/platform/corrections/${encodeURIComponent(incident.id)}`}>{incident.incidentKey}</Link> },
          { key: "kind", label: copy("type"), cell: (incident) => copy(`enums.${incident.kind}`) },
          { key: "status", label: copy("status"), cardRole: "badge", cell: (incident) => <StatusLabel status={incident.status} /> },
          { key: "version", label: copy("version"), align: "right", cell: (incident) => incident.version },
          { key: "updatedAt", label: copy("updated"), cell: (incident) => new Date(incident.updatedAt).toLocaleString() },
        ]} />
      )}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {dialog ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4"
          role="presentation"
        >
          <div
            role={confirm ? undefined : "dialog"}
            aria-hidden={!!confirm}
            inert={!!confirm}
            aria-modal="true"
            aria-labelledby="open-correction-title"
            className="my-8 w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl"
          >
            {!confirm && <DialogTrap onClose={() => setDialog(false)} />}
            <h2
              id="open-correction-title"
              className="font-heading text-xl font-semibold text-ink"
            >
              {" "}{copy("openCorrectionIncident")}{" "}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {" "}{copy("provideTheAffectedServingWindowAndAn")}{" "}</p>
            <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                {" "}{copy("incidentKey")}{" "}<input
                  required
                  name="incidentKey"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                {" "}{copy("kind")}{" "}<select
                  name="kind"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                >
                  {KIND_OPTIONS.map((kind) => (
                    <option key={kind} value={kind}>{copy(`enums.${kind}`)}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                {" "}{copy("affectedReferenceJSON")}{" "}<textarea
                  required
                  name="affectedRef"
                  defaultValue='{"contentVersion":"","itemIds":[]}'
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                {" "}{copy("servingWindowStart")}{" "}<input
                  required
                  type="datetime-local"
                  name="servingWindowStart"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                {" "}{copy("servingWindowEnd")}{" "}<input
                  type="datetime-local"
                  name="servingWindowEnd"
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                {" "}{copy("authoritativeReferencesJSON")}{" "}<textarea
                  name="authoritativeRefs"
                  defaultValue="{}"
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                {" "}{copy("reason")}{" "}<textarea
                  required
                  name="reason"
                  rows={2}
                  className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
                />
              </label>
              <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                {" "}{copy("adultExplanationOptional")}{" "}<textarea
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
                  {" "}{copy("cancel")}{" "}</button>
                <button
                  type="submit"
                  disabled={pending}
                  aria-busy={pending}
                  className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-60"
                >
                  {pending ? copy("opening") : copy("openIncident")}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
    </>
  );
}

export function StatusLabel({ status }: { status: string }) {
  const copy = useTranslations("paA.corrections");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-plane-200 px-2.5 py-1 text-xs font-bold text-slate-700">
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
      {copy.has(`enums.${status}`) ? copy(`enums.${status}`) : copy("unavailable")}
    </span>
  );
}
