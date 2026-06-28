"use client";

import { useEffect, useState, useCallback } from "react";
import { PageHeader, Card, Badge, Button, DataTable } from "@/components/primitives";
import { DataState } from "@/components/states";
import * as api from "@/lib/platform-api";
import type { Result, LearnerRow, LearnerProfile } from "@/lib/platform-api/types";

const LEVELS: Record<number, { name: string; tone: "ok" | "info" | "neutral" | "warn" | "danger" }> = {
  1: { name: "Standard", tone: "ok" },
  2: { name: "Supported", tone: "info" },
  3: { name: "Modified", tone: "neutral" },
  4: { name: "Foundational", tone: "warn" },
  5: { name: "Pre-symbolic", tone: "danger" },
};

function Avatar({ initials, color }: { initials: string; color: string }) {
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold"
      style={{ background: `${color}1A`, color, border: `1px solid ${color}33` }}
    >
      {initials}
    </span>
  );
}

/**
 * Read-only confirm dialog with a required audit reason — used to gate the
 * high-risk "log in to learner" impersonation (FERPA-logged, step-up'd backend).
 */
function ConfirmReason({
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-2xl border border-plane-200 bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{body}</p>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          Reason + ticket (required)
          <textarea
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="e.g. SUP-2240 — reproduce tutor issue"
            className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="danger" disabled={reason.trim().length < 4} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function LearnerDrawer({
  id,
  canImpersonate,
  onClose,
}: {
  id: string;
  canImpersonate: boolean;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<Result<LearnerProfile> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setProfile(null);
    // Each open triggers a fresh, server-audited PII read.
    api.getLearnerProfile(id).then((r) => alive && setProfile(r));
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const impersonate = useCallback(
    async (reason: string) => {
      setConfirming(false);
      setBusyMsg("Starting audited session…");
      const res = await api.startLearnerImpersonation(id, reason);
      setBusyMsg(res.status === "success" ? "Session started." : "Step-up required or denied by service.");
    },
    [id],
  );

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Learner profile"
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DataState result={profile}>
          {(p) => {
            const lv = LEVELS[p.level];
            return (
              <div>
                <header className="flex items-start justify-between border-b border-plane-200 px-6 py-5">
                  <div className="flex items-start gap-3">
                    <Avatar initials={p.initials} color={p.color} />
                    <div>
                      <div className="font-heading text-lg font-semibold text-ink">{p.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone={lv.tone}>L{p.level} {lv.name}</Badge>
                        <span className="text-xs font-semibold text-slate-400">{p.grade} · {p.tenant}</span>
                      </div>
                    </div>
                  </div>
                  <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-plane-100 hover:text-ink">✕</button>
                </header>

                <div className="flex flex-col gap-5 px-6 py-5">
                  <div className="flex flex-wrap gap-2.5">
                    <Button variant="danger" disabled={!canImpersonate} onClick={() => setConfirming(true)}>
                      Log in to learner
                    </Button>
                    {busyMsg ? <span className="self-center text-xs font-semibold text-slate-500">{busyMsg}</span> : null}
                  </div>

                  {/* Brain Clone */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#2E1065] via-[#4C1D95] to-aivo-primary p-5 text-white">
                    <div className="flex items-center gap-2.5">
                      <span aria-hidden className="text-lg">🧠</span>
                      <span className="font-heading text-sm font-semibold">Brain Clone</span>
                      <span className="ml-auto text-[11px] font-bold opacity-80">Living digital twin</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-snug opacity-80">{p.brainCloneSummary}</p>
                    <div className="mt-4 flex gap-2.5">
                      {[["Mastery", `${p.mastery}%`], ["Engagement", `${p.engagement}%`], ["Day streak", String(p.streak)]].map(([l, v]) => (
                        <div key={l} className="flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5">
                          <div className="text-[10px] font-extrabold uppercase tracking-wide opacity-75">{l}</div>
                          <div className="mt-0.5 font-heading text-xl font-semibold">{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <section>
                    <h3 className="mb-2 text-sm font-semibold text-slate-600">AI tutors &amp; progress</h3>
                    <div className="flex flex-col gap-3">
                      {p.tutors.map((t) => (
                        <div key={t.name}>
                          <div className="mb-1.5 flex items-center gap-2.5">
                            <span aria-hidden className="text-sm">{t.emoji}</span>
                            <span className="text-sm font-bold text-ink">{t.name}</span>
                            <span className="text-xs text-slate-400">{t.subject}</span>
                            <span className="ml-auto text-xs font-bold tabular-nums text-slate-600">{t.progress}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-plane-100">
                            <span className="block h-full rounded-full" style={{ width: `${t.progress}%`, background: `linear-gradient(90deg, ${t.color}aa, ${t.color})` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="mb-2 text-sm font-semibold text-slate-600">IEP goals</h3>
                    <div className="flex flex-col gap-2.5">
                      {p.iepGoals.map((g) => (
                        <div key={g.area} className="rounded-xl border border-plane-100 p-3.5">
                          <div className="mb-1.5 flex items-center gap-2.5">
                            <span className="flex-1 text-sm font-bold text-ink">{g.area}</span>
                            <Badge tone={g.status === "on track" ? "ok" : g.status === "needs support" ? "warn" : "danger"}>{g.status}</Badge>
                          </div>
                          <div className="mb-2 text-xs leading-snug text-slate-500">{g.description}</div>
                          <div className="flex items-center gap-2.5">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-plane-100"><span className="block h-full rounded-full bg-aivo-primary" style={{ width: `${g.progress}%` }} /></div>
                            <span className="text-xs font-bold tabular-nums text-slate-600">{g.progress}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <div className="rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-3 text-xs leading-snug text-slate-500">
                    Learner PII is FERPA/COPPA-protected. This view is read-only and every access is recorded in the audit log.
                  </div>
                </div>

                {confirming ? (
                  <ConfirmReason
                    title={`Log in to ${p.name}'s account?`}
                    body={`Opens the learner experience as ${p.name}. FERPA-logged; every action is recorded against you and requires a fresh step-up.`}
                    confirmLabel="Log in to learner"
                    onCancel={() => setConfirming(false)}
                    onConfirm={impersonate}
                  />
                ) : null}
              </div>
            );
          }}
        </DataState>
      </aside>
    </div>
  );
}

export function LearnersConsole({ canImpersonate }: { canImpersonate: boolean }) {
  const [result, setResult] = useState<Result<LearnerRow[]> | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.getLearners().then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div>
      <PageHeader
        title="Learners"
        subtitle="Cross-tenant learner directory. PII is FERPA/COPPA Tier-1 — minimised in the list, field-scoped and audited on view."
      />
      <Card className="mb-4 !p-4">
        <p className="text-xs text-slate-500">
          The directory shows minimised identifiers. Opening a profile performs an audited, field-scoped read; the
          record is read-only except via the gated, step-up impersonation flow.
        </p>
      </Card>
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Learner", "Tenant", "Grade", "Level", "Primary tutor", "Status", ""]}
            rows={rows.map((r) => [
              <span key="n" className="flex items-center gap-2.5">
                <Avatar initials={r.initials} color={r.color} />
                <span className="font-semibold text-ink">{r.name}</span>
              </span>,
              r.tenant,
              r.grade,
              <Badge key="l" tone={LEVELS[r.level].tone}>L{r.level} {LEVELS[r.level].name}</Badge>,
              r.primaryTutor,
              <Badge key="s" tone={r.status === "review" ? "warn" : "ok"}>{r.status}</Badge>,
              <Button key="v" variant="ghost" onClick={() => setOpenId(r.id)}>View</Button>,
            ])}
          />
        )}
      </DataState>
      {openId ? <LearnerDrawer id={openId} canImpersonate={canImpersonate} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}
