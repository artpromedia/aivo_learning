"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { bffGet, bffMutate } from "@/lib/platform-api/client";

/**
 * Curriculum source registry (ADR 0013 — the write side of the curriculum-ops
 * console). Platform operators record the dated human verification decision
 * on each curriculum source (verify / dispute / revoke) and maintain its
 * licensing metadata. Rides identity-svc via the BFF:
 *
 *   GET   identity/api/platform/curriculum-sources?status=…
 *   PATCH identity/api/platform/curriculum-sources/:id/verification
 *   PATCH identity/api/platform/curriculum-sources/:id/licensing
 *
 * Domain rules surfaced here (enforced server-side):
 *   * dispute/revoke require a written reason;
 *   * revoking a source that still backs live assignments demands the
 *     explicit "end assignments" acknowledgement (server 409s otherwise);
 *   * every decision is stamped with the operator + timestamp and lands in
 *     the hash-chained audit log.
 */

export interface RegistrySource {
  id: string;
  tenantId: string | null;
  authorityType: string;
  authorityName: string;
  authorityRef: string | null;
  sourceType: string;
  sourceUrl: string | null;
  licensing: Record<string, string>;
  verificationStatus: string;
  verifiedAt: string | null;
  verifierEmail: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  documents: number;
  versions: number;
  publishedVersions: number;
  liveAssignments: number;
}

const BASE_PATH = "identity/api/platform/curriculum-sources";
const STATUS_FILTERS = ["all", "unverified", "verified", "disputed", "revoked"] as const;
const STATUS_TONE: Record<string, "neutral" | "ok" | "warn" | "danger" | "info"> = {
  unverified: "neutral",
  verified: "ok",
  disputed: "warn",
  revoked: "danger",
};

const LICENSING_FIELDS: Array<{ key: string; label: string; placeholder: string }> = [
  { key: "rightsHolder", label: "Rights holder", placeholder: "Publisher / authority that owns the content" },
  { key: "license", label: "Licence", placeholder: "e.g. District site licence 2026-27" },
  { key: "licenseUrl", label: "Licence URL", placeholder: "https://…" },
  { key: "attribution", label: "Attribution", placeholder: "Required attribution line" },
  { key: "expiresAt", label: "Expires", placeholder: "YYYY-MM-DD" },
  { key: "notes", label: "Notes", placeholder: "Renewal owner, verification caveats…" },
];

type Decision = "verified" | "disputed" | "revoked";

export function SourceRegistryClient({ canManage }: { canManage: boolean }) {
  const [sources, setSources] = useState<RegistrySource[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  // Decision form state (per open row).
  const [decision, setDecision] = useState<Decision>("verified");
  const [note, setNote] = useState("");
  const [endAssignments, setEndAssignments] = useState(false);
  const [licensing, setLicensing] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const qs = filter === "all" ? "" : `?status=${filter}`;
    const res = await bffGet<{ sources: RegistrySource[] }>(
      `${BASE_PATH}${qs}`,
      () => ({ sources: [] }),
    );
    if (res.status === "success") setSources(res.data.sources);
    else if (res.status === "empty") setSources([]);
    else {
      setSources(null);
      setLoadError(res.error);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openRow = (s: RegistrySource) => {
    setOpenId((cur) => (cur === s.id ? null : s.id));
    setDecision("verified");
    setNote("");
    setEndAssignments(false);
    setLicensing({ ...(s.licensing ?? {}) });
    setActionError(null);
    setActionOk(null);
  };

  const submitDecision = async (s: RegistrySource) => {
    setBusy(true);
    setActionError(null);
    setActionOk(null);
    const res = await bffMutate<{ source: RegistrySource; endedAssignments: number }>(
      "PATCH",
      `${BASE_PATH}/${s.id}/verification`,
      {
        status: decision,
        note: note.trim() || undefined,
        ...(decision === "revoked" && endAssignments ? { endActiveAssignments: true } : {}),
      },
    );
    setBusy(false);
    if (res.status !== "success") {
      setActionError(res.status === "error" ? res.error : "Request failed");
      return;
    }
    setActionOk(
      res.data.endedAssignments > 0
        ? `Recorded "${decision}" and ended ${res.data.endedAssignments} live assignment(s).`
        : `Recorded "${decision}".`,
    );
    await load();
  };

  const submitLicensing = async (s: RegistrySource) => {
    setBusy(true);
    setActionError(null);
    setActionOk(null);
    const res = await bffMutate<{ source: RegistrySource }>(
      "PATCH",
      `${BASE_PATH}/${s.id}/licensing`,
      { licensing },
    );
    setBusy(false);
    if (res.status !== "success") {
      setActionError(res.status === "error" ? res.error : "Request failed");
      return;
    }
    setActionOk("Licensing metadata saved.");
    await load();
  };

  return (
    <section className="mb-5 rounded-3xl border border-plane-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-sm font-semibold text-ink">Source registry</h2>
          <p className="mt-1 text-[12.5px] text-slate-500">
            Every curriculum source and its verification state. Verification is a dated human
            decision — it is never applied automatically, and dispute/revoke require a written
            reason that lands in the audit log.
          </p>
        </div>
        <div className="flex items-center gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={
                f === filter
                  ? "rounded-full bg-aivo-primary px-3 py-1 text-[12px] font-semibold text-white"
                  : "rounded-full px-3 py-1 text-[12px] font-semibold text-slate-500 hover:bg-plane-100"
              }
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loadError ? (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
          The source registry is unavailable ({loadError}). Nothing below is real data.{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : sources == null ? (
        <p className="mt-3 text-[13px] text-slate-400">Loading…</p>
      ) : sources.length === 0 ? (
        <p className="mt-3 text-[13px] text-slate-400">
          No curriculum sources{filter === "all" ? "" : ` with status "${filter}"`}.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-plane-200 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="py-2 pr-3">Authority</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Verification</th>
                <th className="py-2 pr-3">Decided by</th>
                <th className="py-2 pr-3">Docs / versions / live</th>
                <th className="py-2">Licence</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <Fragment key={s.id}>
                  <tr
                    className="cursor-pointer border-b border-plane-100 align-top hover:bg-plane-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary"
                    onClick={() => openRow(s)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open source details — ${s.authorityName}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openRow(s);
                      }
                    }}
                  >
                    <td className="py-2 pr-3 font-semibold text-ink">{s.authorityName}</td>
                    <td className="py-2 pr-3 text-slate-500">
                      {s.authorityType} · {s.sourceType}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={STATUS_TONE[s.verificationStatus] ?? "neutral"}>
                        {s.verificationStatus}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-[12px] text-slate-500">
                      {s.verifierEmail ? (
                        <>
                          {s.verifierEmail}
                          <span className="text-slate-400">
                            {" "}
                            · {s.verifiedAt ? s.verifiedAt.slice(0, 10) : ""}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">
                      {s.documents} / {s.versions} ({s.publishedVersions} pub) / {s.liveAssignments}
                    </td>
                    <td className="py-2 text-[12px] text-slate-500">
                      {s.licensing?.rightsHolder || s.licensing?.license || "—"}
                    </td>
                  </tr>
                  {openId === s.id ? (
                    <tr className="border-b border-plane-100 bg-plane-50/60">
                      <td colSpan={6} className="p-4">
                        {actionError ? (
                          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-semibold text-red-700">
                            {actionError}
                          </div>
                        ) : null}
                        {actionOk ? (
                          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] font-semibold text-emerald-700">
                            {actionOk}
                          </div>
                        ) : null}
                        {!canManage ? (
                          <p className="text-[12.5px] text-slate-500">
                            Your role can view the registry but not record decisions.
                          </p>
                        ) : (
                          <div className="grid gap-4 lg:grid-cols-2">
                            {/* Verification decision */}
                            <div className="rounded-2xl border border-plane-200 bg-white p-4">
                              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                                Verification decision
                              </h3>
                              <div className="mt-2 flex gap-2">
                                {(["verified", "disputed", "revoked"] as Decision[]).map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => setDecision(d)}
                                    className={
                                      decision === d
                                        ? "rounded-full bg-aivo-primary px-3 py-1 text-[12px] font-semibold text-white"
                                        : "rounded-full px-3 py-1 text-[12px] font-semibold text-slate-500 ring-1 ring-inset ring-plane-200 hover:bg-plane-100"
                                    }
                                  >
                                    {d}
                                  </button>
                                ))}
                              </div>
                              <textarea
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                rows={2}
                                maxLength={2000}
                                placeholder={
                                  decision === "verified"
                                    ? "Optional note (e.g. licence agreement on file)"
                                    : "Required: the reason for this decision"
                                }
                                className="mt-3 w-full rounded-xl border border-plane-200 px-3 py-2 text-[13px]"
                              />
                              {decision === "revoked" && s.liveAssignments > 0 ? (
                                <label className="mt-2 flex items-start gap-2 text-[12.5px] text-slate-600">
                                  <input
                                    type="checkbox"
                                    checked={endAssignments}
                                    onChange={(e) => setEndAssignments(e.target.checked)}
                                    className="mt-0.5"
                                  />
                                  <span>
                                    End the {s.liveAssignments} live assignment(s) backed by this
                                    source as part of the revocation. Without this the revocation is
                                    refused — learners are never silently left on a revoked source.
                                  </span>
                                </label>
                              ) : null}
                              <div className="mt-3">
                                <Button
                                  variant={decision === "revoked" ? "danger" : "primary"}
                                  disabled={
                                    busy || (decision !== "verified" && note.trim().length === 0)
                                  }
                                  onClick={() => void submitDecision(s)}
                                >
                                  Record {decision}
                                </Button>
                              </div>
                            </div>

                            {/* Licensing metadata */}
                            <div className="rounded-2xl border border-plane-200 bg-white p-4">
                              <h3 className="text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                                Licensing metadata
                              </h3>
                              <div className="mt-2 grid gap-2">
                                {LICENSING_FIELDS.map((f) => (
                                  <label key={f.key} className="text-[12px] font-semibold text-slate-500">
                                    {f.label}
                                    <input
                                      value={licensing[f.key] ?? ""}
                                      onChange={(e) =>
                                        setLicensing((cur) => ({ ...cur, [f.key]: e.target.value }))
                                      }
                                      placeholder={f.placeholder}
                                      className="mt-1 w-full rounded-xl border border-plane-200 px-3 py-1.5 text-[13px] font-normal"
                                    />
                                  </label>
                                ))}
                              </div>
                              <div className="mt-3">
                                <Button variant="secondary" disabled={busy} onClick={() => void submitLicensing(s)}>
                                  Save licensing
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
