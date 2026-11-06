"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useSectionSource } from "@/components/ui/SectionState";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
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

export function ItemBankClient({ canManage, me, operator }: { canManage: boolean; me: string; operator: Operator }) {
  const t = useTranslations("platformB.itemBank");
  const common = useTranslations("platformB.common");
  const [items, setItems] = useState<DomainItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [schema, setSchema] = useState("");
  const [status, setStatus] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run: runStepUp, node } = useStepUp(operator);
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
  useSectionSource(
    SOURCE_IDS.domainItems,
    { kind: "list", status: loading ? "loading" : unavailable ? "failed" : "ready", freshness: "live" },
    () => { void load(); },
  );

  async function act(id: string, kind: "submit" | "approve") {
    setBusy(`${id}:${kind}`);
    setError("");
    let r;
    if (kind === "submit") r = await submitDomainItem(id);
    else r = await approveDomainItem(id);
    setBusy("");
    if (r.status === "error") {
      setError(t("actionFailed"));
    }
    await load();
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("create");
    setError("");
    let payload: unknown = {};
    try { payload = form.payload ? JSON.parse(form.payload) : {}; } catch { setBusy(""); setError(t("payloadInvalid")); return; }
    let answerKey: unknown = null;
    try { answerKey = form.answerKey ? JSON.parse(form.answerKey) : null; } catch { setBusy(""); setError(t("answerKeyInvalid")); return; }
    const r = await createDomainItem({ ...form, payload, answerKey });
    setBusy("");
    if (r.status === "error") setError(t("createFailed"));
    else setForm({ itemKey: "", schema: "", construct: "", scoringMode: "unscored", payload: "{}", answerKey: "" });
    await load();
  }

  if (unavailable) return null;

  return (
    <section className="rounded-xl border border-default bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input aria-label={t("schema")} value={schema} onChange={(e) => setSchema(e.target.value)} placeholder={t("schemaPlaceholder")} className="rounded-lg border border-default bg-surface px-3 py-1.5 text-sm" />
        <select aria-label={t("allStatuses")} value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-default bg-surface px-3 py-1.5 text-sm">
          <option value="">{t("allStatuses")}</option>
          {["draft", "in_review", "approved", "retired"].map((s) => <option key={s} value={s}>{t(`statuses.${s}`)}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-ink-2">
          <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} /> {t("flaggedOnly")}
        </label>
        <button onClick={() => void load()} className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">{t("filter")}</button>
      </div>

      {canManage && (
        <form onSubmit={create} className="mb-5 grid gap-2 rounded-lg border border-default bg-surface p-4 text-sm">
          <div className="font-semibold text-ink">{t("createDraftItem")}</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input required aria-label={t("itemKey")} value={form.itemKey} onChange={(e) => setForm({ ...form, itemKey: e.target.value })} placeholder={t("itemKey")} className="rounded-lg border border-default px-3 py-1.5" />
            <input required aria-label={t("schema")} value={form.schema} onChange={(e) => setForm({ ...form, schema: e.target.value })} placeholder={t("schema")} className="rounded-lg border border-default px-3 py-1.5" />
            <input required aria-label={t("construct")} value={form.construct} onChange={(e) => setForm({ ...form, construct: e.target.value })} placeholder={t("construct")} className="rounded-lg border border-default px-3 py-1.5" />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select aria-label={t("scoringMode")} value={form.scoringMode} onChange={(e) => setForm({ ...form, scoringMode: e.target.value })} className="rounded-lg border border-default px-3 py-1.5">
              {["unscored", "auto", "adult_review"].map((m) => <option key={m} value={m}>{t(`scoringModes.${m}`)}</option>)}
            </select>
            <input aria-label={t("payload")} value={form.payload} onChange={(e) => setForm({ ...form, payload: e.target.value })} placeholder={t("payloadPlaceholder")} className="rounded-lg border border-default px-3 py-1.5" />
            <input aria-label={t("answerKey")} value={form.answerKey} onChange={(e) => setForm({ ...form, answerKey: e.target.value })} placeholder={t("answerKeyPlaceholder")} className="rounded-lg border border-default px-3 py-1.5" />
          </div>
          <button type="submit" disabled={busy === "create"} className="w-fit rounded-lg bg-ink px-4 py-1.5 font-semibold text-white disabled:opacity-50">{t("createDraft")}</button>
        </form>
      )}

      {error && <div className="mb-3 rounded-lg bg-danger-wash px-3 py-2 text-sm text-danger">{error}</div>}
        {loading ? <div className="py-8 text-center text-sm text-muted">{t("loading")}</div> : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-default text-xs text-muted">
              <th className="py-2 pr-3">{t("columns.item")}</th><th className="pr-3">{t("columns.schema")}</th><th className="pr-3">{t("columns.mode")}</th><th className="pr-3">{t("columns.status")}</th><th className="pr-3">{t("columns.author")}</th><th className="pr-3">{t("columns.reviewer")}</th><th className="pr-3">{t("columns.key")}</th>{canManage && <th>{t("columns.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const selfApproval = Boolean(it.authoredBy && it.authoredBy === me);
              const retirable = it.status !== "retired";
              return (
                <tr key={it.itemId} className="border-b border-default last:border-0">
                  <td className="py-2 pr-3 font-medium text-ink">{it.itemKey} <span className="text-muted">v{it.version}</span></td>
                  <td className="pr-3 text-ink-2">{it.schema}</td>
                  <td className="pr-3 text-ink-2">{t.has(`scoringModes.${it.scoringMode}`) ? t(`scoringModes.${it.scoringMode}`) : common("unknown")}</td>
                  <td className="pr-3"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[it.status] === "ok" ? "bg-ok-wash text-ok" : STATUS_TONE[it.status] === "warn" ? "bg-warn-wash text-warn" : "bg-surface text-ink-2"}`}>{t(`statuses.${it.status}`)}</span></td>
                  <td className="pr-3 text-muted">{it.authoredBy ?? "—"}</td>
                  <td className="pr-3 text-muted">{it.reviewedBy ?? "—"}</td>
                  <td className="pr-3 text-muted">{it.hasAnswerKey ? t("held") : t("none")}</td>
                  {canManage && (
                    <td className="py-2">
                      <div className="flex gap-1.5">
                        {it.status === "draft" && <button disabled={busy.startsWith(it.itemId)} onClick={() => void act(it.itemId, "submit")} className="rounded-md border border-default px-2 py-1 text-xs">{t("submit")}</button>}
                        {it.status === "in_review" && (
                          <button disabled={busy.startsWith(it.itemId) || selfApproval} title={selfApproval ? t("selfApprovalBlocked") : undefined} onClick={() => void act(it.itemId, "approve")} className="rounded-md border border-default px-2 py-1 text-xs disabled:opacity-40">{t("approve")}</button>
                        )}
                        {retirable && <button disabled={busy.startsWith(it.itemId)} onClick={() => setConfirm({
                          operationKey: `domain-item.retire:${it.itemId}`,
                          title: t("retireTitle", { item: it.itemKey }),
                          body: t("retireBody", { item: it.itemKey }),
                          confirmLabel: t("retire"),
                          tone: "danger",
                          needReason: true,
                          onConfirm: async (reason) => {
                            return runStepUp(
                              "content.publish",
                              t("retireTitle", { item: it.itemKey }),
                              async (stepUpToken) => {
                                const result = await retireDomainItem(it.itemId, reason ?? "", stepUpToken);
                                if (result.status === "success") await load();
                                return result;
                              },
                            );
                          },
                        })} className="rounded-md border border-default px-2 py-1 text-xs text-danger">{t("retire")}</button>}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-muted">{t("empty")}</td></tr>}
          </tbody>
        </table>
      )}
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </section>
  );
}
