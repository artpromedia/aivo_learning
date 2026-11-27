"use client";

import * as React from "react";
import Link from "next/link";

interface DistrictSetupPayload {
  district: { id: string; name: string };
  setupComplete: boolean;
  canComplete: boolean;
  counts: {
    schools: number;
    staff: number;
    learners: number;
    pendingInvites: number;
  };
  checklist: {
    schools: boolean;
    staff: boolean;
    branding: boolean;
    sso: boolean;
    rostering: boolean;
    dataAgreement: boolean;
    seats: boolean;
    learnerCredentials: boolean;
  };
}

interface ChecklistRow {
  key: keyof DistrictSetupPayload["checklist"];
  label: string;
  href: string;
  cta: string;
}

const CHECKLIST_ITEMS: readonly ChecklistRow[] = [
  { key: "sso", label: "Single Sign-On (SAML / OIDC / Clever / ClassLink)", href: "/admin/district/sso", cta: "Configure SSO" },
  { key: "rostering", label: "Class & SIS Rostering", href: "/admin/district/integrations", cta: "Set up rostering" },
  { key: "dataAgreement", label: "Data Privacy Agreement (FERPA / COPPA)", href: "/admin/district/compliance-packs", cta: "Review agreement" },
  { key: "seats", label: "Seat Pool Allocation", href: "/admin/district/usage", cta: "Manage seats" },
  { key: "schools", label: "Schools Created", href: "/admin/district/schools", cta: "Add schools" },
  { key: "staff", label: "Staff Invited (Admins, Teachers, Specialists)", href: "/admin/district/staff", cta: "Invite staff" },
  { key: "learnerCredentials", label: "Learner Sign-In (SSO / Classroom QR Badges)", href: "/admin/district/devices", cta: "Configure learner login" },
];

/**
 * Prompt J2.5 — District First-Run Setup Checklist wired directly to
 * `GET /api/bff/identity/api/district/setup` and
 * `PATCH /api/bff/identity/api/district/settings/complete`.
 */
export function DistrictFirstRunChecklist() {
  const [data, setData] = React.useState<DistrictSetupPayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [completing, setCompleting] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/bff/identity/api/district/setup", { cache: "no-store" });
      if (!res.ok) {
        setError("Could not load district setup status.");
        return;
      }
      setData((await res.json()) as DistrictSetupPayload);
    } catch {
      setError("Could not reach district setup service.");
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function handleCompleteSetup() {
    if (!data?.canComplete || completing) return;
    setCompleting(true);
    setError(null);
    try {
      const res = await fetch("/api/bff/identity/api/district/settings/complete", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Could not complete district setup.");
        return;
      }
      await load();
    } catch {
      setError("Network error while completing district setup.");
    } finally {
      setCompleting(false);
    }
  }

  if (error) {
    return (
      <section role="alert" data-testid="district-setup-error" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
        {error}
      </section>
    );
  }
  if (!data || data.setupComplete) return null;

  const doneCount = CHECKLIST_ITEMS.filter((item) => data.checklist[item.key]).length;

  return (
    <section
      data-testid="district-first-run-checklist"
      aria-label="District first-run setup checklist"
      className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
            First-run district setup · {doneCount} of {CHECKLIST_ITEMS.length} ready
          </span>
          <h2 className="text-lg font-bold text-slate-900">
            Finish setting up {data.district.name}
          </h2>
        </div>
        <button
          type="button"
          data-testid="district-complete-setup-button"
          disabled={!data.canComplete || completing}
          onClick={() => void handleCompleteSetup()}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {completing ? "Saving..." : "Mark setup complete"}
        </button>
      </div>

      <ul className="divide-y divide-slate-100">
        {CHECKLIST_ITEMS.map((item) => {
          const ready = data.checklist[item.key];
          return (
            <li key={item.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                    ready ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {ready ? "✓" : "•"}
                </span>
                <span className={`text-sm ${ready ? "text-slate-600 line-through" : "font-medium text-slate-900"}`}>
                  {item.label}
                </span>
              </div>
              <Link
                href={item.href}
                className="text-xs font-semibold text-indigo-700 hover:underline"
              >
                {ready ? "Review" : item.cta}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
