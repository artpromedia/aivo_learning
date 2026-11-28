"use client";

import * as React from "react";
import { AivoLogo } from "@/components/brand/AivoLogo";

export interface SponsorCohortOption {
  id: string;
  name: string;
  siteLabel: string;
  status: string;
}

export interface SponsorFacilitatorRow {
  assignmentId: string;
  cohortId: string;
  cohortName: string;
  siteLabel: string;
  facilitatorUserId: string;
  facilitatorName: string;
  facilitatorEmail: string;
  status: "active" | "revoked";
  createdAt: string;
  revokedAt: string | null;
}

interface SponsorFacilitatorsPayload {
  orgName: string;
  cohorts: SponsorCohortOption[];
  facilitators: SponsorFacilitatorRow[];
}

export function SponsorFacilitatorsConsole() {
  const [data, setData] = React.useState<SponsorFacilitatorsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [cohortId, setCohortId] = React.useState("");
  const [newCohortName, setNewCohortName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bff/family/api/family/sponsor/facilitators", {
        cache: "no-store",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || body?.error || `Failed to load facilitators (${res.status})`);
      }
      const json = (await res.json()) as SponsorFacilitatorsPayload;
      setData(json);
      if (json.cohorts.length > 0) {
        setCohortId((prev) => prev || json.cohorts[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load community facilitators.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const payload: Record<string, string> = {
        email: email.trim(),
        ...(name.trim() ? { name: name.trim() } : {}),
      };
      if (cohortId && cohortId !== "__new__") {
        payload.cohortId = cohortId;
      } else if (newCohortName.trim()) {
        payload.cohortName = newCohortName.trim();
      }
      const res = await fetch("/api/bff/family/api/family/sponsor/facilitators", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || body?.error || "Could not send scoped invitation.");
      }
      setEmail("");
      setName("");
      setNewCohortName("");
      setInviteOpen(false);
      setFeedback("Scoped community facilitator invitation sent and cohort assignment activated.");
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not send scoped invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(assignmentId: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/bff/family/api/family/sponsor/facilitators/${encodeURIComponent(assignmentId)}/revoke`,
        { method: "POST" },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || body?.error || "Could not revoke facilitator scope.");
      }
      setFeedback("Facilitator cohort scope revoked immediately.");
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not revoke facilitator scope.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#e5e1f2] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <AivoLogo className="h-8 w-auto" />
              <span className="inline-flex rounded-full bg-[#f0ecff] px-3 py-0.5 text-xs font-bold text-[#5b3df5]">
                Sponsor Org Console · {data?.orgName ?? "Organization"}
              </span>
            </div>
            <h1 className="text-xl font-extrabold text-[#1e1b38]">
              Manage Community Facilitators
            </h1>
            <p className="text-sm text-[#5c567a]">
              Invite, scope to specific cohorts, or immediately revoke least-privilege community facilitators. Facilitators cannot view billing, COPPA consents, or IEP legal records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setInviteOpen((v) => !v)}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#5b3df5] px-4 py-2.5 text-sm font-bold text-white"
          >
            + Invite Facilitator
          </button>
        </div>

        {feedback && (
          <p role="status" className="mt-4 rounded-xl bg-[#e6f7f5] px-3 py-2 text-sm font-semibold text-[#0f766e]">
            {feedback}
          </p>
        )}

        {inviteOpen && (
          <form
            onSubmit={handleInvite}
            className="mt-4 space-y-3 rounded-2xl border-2 border-[#5b3df5] bg-[#f0ecff] p-4"
          >
            <h2 className="text-sm font-extrabold text-[#1e1b38]">
              Invite Community Facilitator (Email-First V2)
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-bold text-[#1e1b38]">
                Work Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="facilitator@foundation.org"
                  className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-[#1e1b38]">
                Full Name
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Samira Patel"
                  className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-[#1e1b38]">
                Assigned Cohort
                <select
                  value={cohortId}
                  onChange={(e) => setCohortId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-normal"
                >
                  {(data?.cohorts ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="__new__">+ Create new cohort…</option>
                </select>
              </label>
            </div>
            {(cohortId === "__new__" || (data?.cohorts.length ?? 0) === 0) && (
              <label className="block text-xs font-bold text-[#1e1b38]">
                New Cohort Name
                <input
                  type="text"
                  value={newCohortName}
                  onChange={(e) => setNewCohortName(e.target.value)}
                  placeholder="After-School Discovery Fall 2026"
                  className="mt-1 w-full rounded-xl border border-[#e5e1f2] bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#5b3df5] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? "Sending…" : "Send Scoped Invitation"}
              </button>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-xl border border-[#e5e1f2] bg-white px-4 py-2 text-sm font-bold text-[#1e1b38]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading && (
          <p className="mt-5 text-sm text-[#5c567a]" role="status">
            Loading facilitator assignments…
          </p>
        )}
        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && data && (
          <div className="mt-5 overflow-x-auto">
            {data.facilitators.length === 0 ? (
              <p className="rounded-xl bg-[#fbfafe] p-4 text-sm text-[#5c567a]">
                No community facilitators have been assigned yet. Use &ldquo;Invite Facilitator&rdquo; to grant scoped cohort access.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e5e1f2] text-xs uppercase tracking-wide text-[#5c567a]">
                    <th className="px-3 py-2.5">Facilitator</th>
                    <th className="px-3 py-2.5">Cohort Scope</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {data.facilitators.map((f) => (
                    <tr key={f.assignmentId} className="border-b border-[#e5e1f2] last:border-0">
                      <td className="px-3 py-3">
                        <div className="font-bold text-[#1e1b38]">{f.facilitatorName}</div>
                        <div className="text-xs text-[#5c567a]">{f.facilitatorEmail}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div>{f.cohortName}</div>
                        {f.siteLabel && <div className="text-xs text-[#5c567a]">{f.siteLabel}</div>}
                      </td>
                      <td className="px-3 py-3">
                        {f.status === "active" ? (
                          <span className="inline-flex rounded-full bg-[#e6f7f5] px-2.5 py-0.5 text-xs font-bold text-[#0f766e]">
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                            Revoked
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {f.status === "active" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevoke(f.assignmentId)}
                            className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                          >
                            Revoke Scope
                          </button>
                        ) : (
                          <span className="text-xs text-[#5c567a]">Scope revoked</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
