"use client";
import { useTranslations } from "next-intl";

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


type Decision = "verified" | "disputed" | "revoked";

export function SourceRegistryClient({ canManage }: { canManage: boolean }) {
  const copy = useTranslations("paA.curriculumOps");
  const common = useTranslations("platformB.common");
const LICENSING_FIELDS: Array<{ key: string; label: string; placeholder: string }> = [
  { key: "rightsHolder", label: copy("rightsHolder"), placeholder: copy("publisherAuthorityThatOwnsTheContent") },
  { key: "license", label: copy("licence"), placeholder: copy("eGDistrictSiteLicence202627") },
  { key: "licenseUrl", label: copy("licenceURL"), placeholder: "https://…" },
  { key: "attribution", label: copy("attribution"), placeholder: copy("requiredAttributionLine") },
  { key: "expiresAt", label: copy("expires"), placeholder: "YYYY-MM-DD" },
  { key: "notes", label: copy("notes"), placeholder: copy("renewalOwnerVerificationCaveats") },
];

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
    if (res.status === "success" && Array.isArray(res.data?.sources) && res.data.sources.every((row) => row && typeof row.id === "string" && [row.documents, row.versions, row.publishedVersions, row.liveAssignments].every((count) => typeof count === "number" && Number.isFinite(count) && count >= 0))) setSources(res.data.sources);
    else if (res.status === "empty") setSources([]);
    else {
      setSources(null);
      setLoadError(res.status === "error" ? res.error : copy("invalidSourceRegistryResponse"));
    }
  }, [filter, copy]);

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
      setActionError(res.status === "error" ? res.error : copy("requestFailed"));
      return;
    }
    setActionOk(
      res.data.endedAssignments > 0
        ? copy("recordedValue0AndEndedValue1LiveAssignment", { value0: copy(`statuses.${decision}`), value1: String(res.data.endedAssignments) })
        : copy("recordedValue0", { value0: copy(`statuses.${decision}`) }),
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
      setActionError(res.status === "error" ? res.error : copy("requestFailed"));
      return;
    }
    setActionOk(copy("licensingMetadataSaved"));
    await load();
  };

  return (
    <section className="mb-5 rounded-xl border border-plane-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-sm font-semibold text-ink">{copy("sourceRegistry")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {" "}{copy("everyCurriculumSourceAndItsVerificationState")}{" "}</p>
        </div>
        <div className="flex items-center gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={
                f === filter
                  ? "rounded-md bg-aivo-primary px-3 py-1 text-xs font-semibold text-white"
                  : "rounded-md px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-plane-100"
              }
            >
              {copy(`statuses.${f}`)}
            </button>
          ))}
        </div>
      </div>

      {loadError ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          {" "}{copy("theSourceRegistryIsUnavailable")}{loadError}{copy("nothingBelowIsRealData")}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            {" "}{copy("retry")}{" "}</button>
        </div>
      ) : sources == null ? (
        <p className="mt-3 text-sm text-slate-500">{copy("loading")}</p>
      ) : sources.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          {" "}{copy("noCurriculumSources")}{filter === "all" ? "" : copy("withStatusValue0", { value0: copy(`statuses.${filter}`) })}.
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-plane-200 text-xs font-extrabold text-slate-500">
                <th className="py-2 pr-3">{copy("authority")}</th>
                <th className="py-2 pr-3">{copy("type")}</th>
                <th className="py-2 pr-3">{copy("verification")}</th>
                <th className="py-2 pr-3">{copy("decidedBy")}</th>
                <th className="py-2 pr-3">{copy("docsVersionsLive")}</th>
                <th className="py-2">{copy("licence")}</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <Fragment key={s.id}>
                  <tr
                    className="cursor-pointer border-b border-plane-100 align-top hover:bg-plane-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                    onClick={() => openRow(s)}
                    role="button"
                    tabIndex={0}
                    aria-label={copy("openSourceDetailsValue0", { value0: String(s.authorityName) })}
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
                        {copy.has(`statuses.${s.verificationStatus}`) ? copy(`statuses.${s.verificationStatus}`) : copy("unavailable")}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {s.verifierEmail ? (
                        <>
                          {s.verifierEmail}
                          <span className="text-slate-500">
                            {" "}
                            · {s.verifiedAt ? s.verifiedAt.slice(0, 10) : ""}
                          </span>
                        </>
                      ) : (
                        copy("unavailable")
                      )}
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">
                      {copy("sourceCounts", { documents: s.documents, versions: s.versions, published: s.publishedVersions, live: s.liveAssignments })}
                    </td>
                    <td className="py-2 text-xs text-slate-500">
                      {s.licensing?.rightsHolder || s.licensing?.license || copy("unavailable")}
                    </td>
                  </tr>
                  {openId === s.id ? (
                    <tr className="border-b border-plane-100 bg-plane-50/60">
                      <td colSpan={6} className="p-4">
                        {actionError ? (
                          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                            {actionError}
                          </div>
                        ) : null}
                        {actionOk ? (
                          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                            {actionOk}
                          </div>
                        ) : null}
                        {!canManage ? (
                          <p className="text-xs text-slate-500">
                            {" "}{copy("yourRoleCanViewTheRegistryBut")}{" "}</p>
                        ) : (
                          <div className="grid gap-4 lg:grid-cols-2">
                            {/* Verification decision */}
                            <div className="rounded-xl border border-plane-200 bg-white p-4">
                              <h3 className="text-xs font-extrabold text-slate-500">
                                {" "}{copy("verificationDecision")}{" "}</h3>
                              <div className="mt-2 flex gap-2">
                                {(["verified", "disputed", "revoked"] as Decision[]).map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => setDecision(d)}
                                    className={
                                      decision === d
                                        ? "rounded-md bg-aivo-primary px-3 py-1 text-xs font-semibold text-white"
                                        : "rounded-md px-3 py-1 text-xs font-semibold text-slate-500 ring-1 ring-inset ring-plane-200 hover:bg-plane-100"
                                    }
                                  >
                                    {copy(`statuses.${d}`)}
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
                                    ? copy("optionalNoteEGLicenceAgreementOn")
                                    : copy("requiredTheReasonForThisDecision")
                                }
                                className="mt-3 w-full rounded-xl border border-plane-200 px-3 py-2 text-sm"
                              />
                              {decision === "revoked" && s.liveAssignments > 0 ? (
                                <label className="mt-2 flex items-start gap-2 text-xs text-slate-600">
                                  <input
                                    type="checkbox"
                                    checked={endAssignments}
                                    onChange={(e) => setEndAssignments(e.target.checked)}
                                    className="mt-0.5"
                                  />
                                  <span>
                                    {" "}{copy("endThe")}{" "}{s.liveAssignments} {" "}{copy("liveAssignmentSBackedByThisSource")}{" "}</span>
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
                                  {" "}{copy("record")}{" "}{copy(`statuses.${decision}`)}
                                </Button>
                              </div>
                            </div>

                            {/* Licensing metadata */}
                            <div className="rounded-xl border border-plane-200 bg-white p-4">
                              <h3 className="text-xs font-extrabold text-slate-500">
                                {" "}{copy("licensingMetadata")}{" "}</h3>
                              <div className="mt-2 grid gap-2">
                                {LICENSING_FIELDS.map((f) => (
                                  <label key={f.key} className="text-xs font-semibold text-slate-500">
                                    {f.label}
                                    <input
                                      value={licensing[f.key] ?? ""}
                                      onChange={(e) =>
                                        setLicensing((cur) => ({ ...cur, [f.key]: e.target.value }))
                                      }
                                      placeholder={f.placeholder}
                                      className="mt-1 w-full rounded-xl border border-plane-200 px-3 py-1.5 text-sm font-normal"
                                    />
                                  </label>
                                ))}
                              </div>
                              <div className="mt-3">
                                <Button variant="secondary" disabled={busy} onClick={() => void submitLicensing(s)}>
                                  {" "}{copy("saveLicensing")}{" "}</Button>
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
