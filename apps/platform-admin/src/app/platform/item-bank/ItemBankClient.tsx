"use client";

import { useEffect, useState } from "react";
import {
  listDomainItems, submitDomainItem, approveDomainItem, retireDomainItem,
  createDomainItem, type DomainItemRow,
} from "@/lib/platform-api";

const STATUS_TONE: Record<string, string> = {
  draft: "neutral",
  in_review: "warn",
  approved: "ok",
  retired: "muted",
};

export function ItemBankClient({ canManage, me }: { canManage: boolean; me: string }) {
  const [items, setItems] = useState<DomainItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [schema, setSchema] = useState("");
  const [status, setStatus] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState({ itemKey: "", schema: "", construct: "", scoringMode: "unscored", payload: "{}", answerKey: "" });

  async function load() {
    setLoading(true);
    const r = await listDomainItems({ schema: schema || undefined, status: status || undefined, flagged: flaggedOnly });
    setLoading(false);
    if (r.status === "success" || r.status === "empty") {
      setItems(r.status === "success" ? r.data.items : []);
      setUnavailable(false);
    } else {
      setUnavailable(true);
    }
  }
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(id: string, kind: "submit" | "approve" | "retire") {
    setBusy(`${id}:${kind}`);
    setError("");
    let r;
    if (kind === "submit") r = await submitDomainItem(id);
    else if (kind === "approve") r = await approveDomainItem(id);
    else {
      const reason = window.prompt("Retire reason (required)");
      if (!reason) { setBusy(""); return; }
      r = await retireDomainItem(id, reason);
    }
    setBusy("");
    if (r.status === "error") {
      setError(typeof r.error === "string" ? r.error : "action_failed");
    }
    await load();
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("create");
    setError("");
    let payload: unknown = {};
    try { payload = form.payload ? JSON.parse(form.payload) : {}; } catch { setBusy(""); setError("payload must be JSON"); return; }
    let answerKey: unknown = null;
    try { answerKey = form.answerKey ? JSON.parse(form.answerKey) : null; } catch { setBusy(""); setError("answerKey must be JSON"); return; }
    const r = await createDomainItem({ ...form, payload, answerKey });
    setBusy("");
    if (r.status === "error") setError(typeof r.error === "string" ? r.error : "create_failed");
    else setForm({ itemKey: "", schema: "", construct: "", scoringMode: "unscored", payload: "{}", answerKey: "" });
    await load();
  }

  if (unavailable) return <section className="rounded-2xl border border-default bg-card p-5 text-sm text-ink-2">The item bank is temporarily unavailable. Retry shortly.</section>;

  return (
    <section className="rounded-2xl border border-default bg-card p-5 shadow-card">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={schema} onChange={(e) => setSchema(e.target.value)} placeholder="Schema (e.g. CHR-SEQ@v1)" className="rounded-lg border border-default bg-surface px-3 py-1.5 text-sm" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-default bg-surface px-3 py-1.5 text-sm">
          <option value="">All statuses</option>
          {["draft", "in_review", "approved", "retired"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-ink-2">
          <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} /> flagged only
        </label>
        <button onClick={() => void load()} className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">Filter</button>
      </div>

      {canManage && (
        <form onSubmit={create} className="mb-5 grid gap-2 rounded-lg border border-default bg-surface p-4 text-sm">
          <div className="font-semibold text-ink">Create draft item</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input required value={form.itemKey} onChange={(e) => setForm({ ...form, itemKey: e.target.value })} placeholder="itemKey" className="rounded-lg border border-default px-3 py-1.5" />
            <input required value={form.schema} onChange={(e) => setForm({ ...form, schema: e.target.value })} placeholder="schema" className="rounded-lg border border-default px-3 py-1.5" />
            <input required value={form.construct} onChange={(e) => setForm({ ...form, construct: e.target.value })} placeholder="construct" className="rounded-lg border border-default px-3 py-1.5" />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select value={form.scoringMode} onChange={(e) => setForm({ ...form, scoringMode: e.target.value })} className="rounded-lg border border-default px-3 py-1.5">
              {["unscored", "auto", "adult_review"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} placeholder='payload JSON' className="rounded-lg border border-default px-3 py-1.5" />
            <input value={form.answerKey} onChange={(e) => setForm({ ...form, answerKey: e.target.value })} placeholder='answer_key JSON (server-held)' className="rounded-lg border border-default px-3 py-1.5" />
          </div>
          <button type="submit" disabled={busy === "create"} className="w-fit rounded-lg bg-ink px-4 py-1.5 font-semibold text-white disabled:opacity-50">Create draft</button>
        </form>
      )}

      {error && <div className="mb-3 rounded-lg bg-danger-wash px-3 py-2 text-sm text-danger">{error}</div>}
      {loading ? <div className="py-8 text-center text-sm text-muted">Loading item bank…</div> : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-default text-xs uppercase tracking-wide text-muted">
              <th className="py-2 pr-3">Item</th><th className="pr-3">Schema</th><th className="pr-3">Mode</th><th className="pr-3">Status</th><th className="pr-3">Author</th><th className="pr-3">Reviewer</th><th className="pr-3">Key</th>{canManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const selfApproval = Boolean(it.authoredBy && it.authoredBy === me);
              return (
                <tr key={it.itemId} className="border-b border-default last:border-0">
                  <td className="py-2 pr-3 font-medium text-ink">{it.itemKey} <span className="text-muted">v{it.version}</span></td>
                  <td className="pr-3 text-ink-2">{it.schema}</td>
                  <td className="pr-3 text-ink-2">{it.scoringMode}</td>
                  <td className="pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[it.status] === "ok" ? "bg-ok-wash text-ok" : STATUS_TONE[it.status] === "warn" ? "bg-warn-wash text-warn" : "bg-surface text-ink-2"}`}>{it.status}</span></td>
                  <td className="pr-3 text-muted">{it.authoredBy ?? "—"}</td>
                  <td className="pr-3 text-muted">{it.reviewedBy ?? "—"}</td>
                  <td className="pr-3 text-muted">{it.hasAnswerKey ? "held" : "none"}</td>
                  {canManage && (
                    <td className="py-2">
                      <div className="flex gap-1.5">
                        {it.status === "draft" && <button disabled={busy.startsWith(it.itemId)} onClick={() => void act(it.itemId, "submit")} className="rounded-md border border-default px-2 py-1 text-xs">Submit</button>}
                        {it.status === "in_review" && (
                          <button disabled={busy.startsWith(it.itemId) || selfApproval} title={selfApproval ? "Author cannot approve their own item" : undefined} onClick={() => void act(it.itemId, "approve")} className="rounded-md border border-default px-2 py-1 text-xs disabled:opacity-40">Approve</button>
                        )}
                        {it.status !== "retired" && <button disabled={busy.startsWith(it.itemId)} onClick={() => void act(it.itemId, "retire")} className="rounded-md border border-default px-2 py-1 text-xs text-danger">Retire</button>}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-muted">No items match the filters.</td></tr>}
          </tbody>
        </table>
      )}
    </section>
  );
}
