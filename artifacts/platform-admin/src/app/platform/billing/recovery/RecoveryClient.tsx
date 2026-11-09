"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, RotateCw } from "lucide-react";
import { Badge, Button, Card } from "@/components/primitives";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { ConfirmDialog, outcomeFromResult, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { StatStrip, ReadOnlyPill } from "@/components/ui/StatStrip";
import { useSectionSource } from "@/components/ui/SectionState";
import { SnapshotGrid, RECOVERY_SOURCE } from "@/components/platform-admin-a/SnapshotGrid";

interface RailView {
  rail: string;
  counts: Record<string, number>;
  staleLeases: number;
  oldestUnappliedAt: string | null;
  replay: { canReplay: boolean; note: string };
}

interface RecoveryView {
  ok: boolean;
  /** B15: the rail picture alone — ok additionally requires a KNOWN
   *  reconciliation cursor, so railsOk true + ok false means degraded
   *  cursor durability, not payment backlog. */
  railsOk?: boolean;
  rails: RailView[];
  reconciliation: {
    state: "unknown" | "never_ran" | "mid_sweep" | "tail_reached";
    degraded?: boolean;
    sweepEpoch?: number;
    resumeCursorPresent?: boolean;
    updatedAt?: string;
  };
  generatedAt: string;
}

interface ReplayOutcome {
  ok: boolean;
  replayed: number;
  failed: number;
  unrecoverable: number;
  /** B15: domain effect ran but the durable applied transition was another
   *  worker's — pending, never counted as this pass's success. */
  leaseLost?: number;
  rails: Array<{
    rail: string;
    due: number;
    replayed: number;
    failed: number;
    unrecoverable: number;
    leaseLost?: number;
    skipped?: string;
  }>;
}


const getRecovery = () => bffGet<RecoveryView | null>(
  "billing/api/billing/ops/recovery", () => null,
  (wire) => {
    const v = wire as RecoveryView;
    if (!v || !Array.isArray(v.rails) || !v.reconciliation || typeof v.ok !== "boolean" || typeof v.railsOk !== "boolean" || !["unknown", "never_ran", "mid_sweep", "tail_reached"].includes(v.reconciliation.state) || !v.generatedAt ||
      !v.rails.every((r) => r && typeof r.rail === "string" && r.counts && Object.values(r.counts).every((n) => Number.isFinite(n) && n >= 0) && Number.isFinite(r.staleLeases) && r.replay && typeof r.replay.canReplay === "boolean")) throw new Error("invalid_recovery_view");
    return v;
  },
);

export function RecoveryClient({ canManage = false }: { canManage?: boolean }) {
  const t = useTranslations("paA.recovery");
  const tc = useTranslations("confirmDialog");
  const [view, setView] = useState<RecoveryView | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [replaying, setReplaying] = useState(false);
  const [outcome, setOutcome] = useState<ReplayOutcome | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [limit, setLimit] = useState(50);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getRecovery();
    if (result.status === "success" && result.data) { setView(result.data); setFailed(false); }
    else setFailed(true);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useSectionSource(RECOVERY_SOURCE, { kind: "summary", status: loading ? "loading" : failed ? "failed" : "ready", freshness: failed ? "unavailable" : "live" }, load);

  const rails = view?.rails ?? [];
  const replayable = rails.filter((rail) => rail.replay.canReplay).map((rail) => rail.rail).join(", ");
  const sum = (key: string) => rails.reduce((n, rail) => n + (rail.counts[key] ?? 0), 0);
  const rows = rails.map((rail) => ({ ...rail, id: rail.rail }));
  const validLimit = Number.isInteger(limit) && limit >= 1 && limit <= 200;
  function review() {
    if (!canManage || !view || failed || loading || !validLimit) return;
    const requestedLimit = limit;
    setConfirm({
      operationKey: "recovery.replay", title: t("run"),
      body: t("confirmScope", { rails: replayable || t("none"), limit: requestedLimit }),
      confirmLabel: t("run"),
      onConfirm: async () => {
        setReplaying(true); setOutcome(null);
        const result = await bffMutate<ReplayOutcome>("POST", "billing/api/billing/ops/recovery/replay", { limit: requestedLimit });
        if (result.status === "success") {
          const data = result.data;
          if (!data || !Array.isArray(data.rails) || typeof data.ok !== "boolean" || ![data.replayed, data.failed, data.unrecoverable].every((count) => Number.isFinite(count) && count >= 0)) {
            setReplaying(false);
            return { status: "failed", message: tc("failedFallback") };
          }
          setOutcome(data); await load();
        }
        setReplaying(false);
        return outcomeFromResult(result, tc("failedFallback"), (requestId) => tc("supportReference", { requestId }));
      },
    });
  }

  return <div className="space-y-4">
    <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
    {failed && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <div><strong>{t(view ? "staleTitle" : "unavailable")}</strong><p>{t(view ? "staleBody" : "unavailableBody")}</p></div>
      <Button variant="secondary" onClick={() => void load()} disabled={loading}>{t("retry")}</Button>
    </div>}
    {loading && <p role="status" className="text-sm text-slate-600">{t("loading")}</p>}
    {view && <>
      <StatStrip sourceId={RECOVERY_SOURCE} items={[
        { label: t("retryable"), value: failed ? null : String(sum("retryable")) },
        { label: t("dead"), value: failed ? null : String(sum("dead_letter")), tone: "warn" },
        { label: t("leases"), value: failed ? null : String(rails.reduce((n, rail) => n + rail.staleLeases, 0)) },
        { label: t("rails"), value: failed ? null : String(rails.length), foot: t("asOf", { at: view.generatedAt }) },
      ]} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            {view.ok && rails.length > 0 && !failed ? <Check className="h-4 w-4 text-emerald-700" aria-hidden /> : <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden />}
            {failed ? t("staleTitle") : rails.length === 0 ? t("empty") : t(view.ok ? "clean" : view.railsOk && view.reconciliation.state === "unknown" ? "degraded" : "backlog")}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" disabled={loading || replaying} onClick={() => void load()}><RotateCw className="me-1 h-4 w-4" aria-hidden />{t("refresh")}</Button>
            {canManage ? <><label className="text-xs font-bold text-slate-600">{t("limit")}<input aria-label={t("limit")} type="number" min={1} max={200} value={limit} onChange={(e) => setLimit(Number(e.target.value))} disabled={replaying} className="ms-2 w-20 rounded-lg border border-plane-200 p-2 text-sm" /></label>
            <Button disabled={replaying || loading || failed || !validLimit || rails.length === 0} onClick={review}>{t(replaying ? "replaying" : "run")}</Button></> : <ReadOnlyPill />}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-600">{t("scopeNote")}</p>
      </Card>
      <SnapshotGrid sourceId={RECOVERY_SOURCE + " · rails"} heading={t("rails")} rows={rows} asOf={view.generatedAt}
        emptyTitle={t("empty")} emptyBody={t("emptyBody")}
        columns={[
          { key: "rail", label: t("rail"), cardRole: "title", cell: (r) => <code className="font-bold">{r.rail}</code> },
          { key: "retryable", label: t("retryable"), align: "right", cell: (r) => r.counts.retryable ?? 0 },
          { key: "dead", label: t("dead"), align: "right", cell: (r) => <Badge tone={(r.counts.dead_letter ?? 0) > 0 ? "danger" : "neutral"}>{r.counts.dead_letter ?? 0}</Badge> },
          { key: "leases", label: t("leases"), align: "right", cell: (r) => r.staleLeases },
          { key: "oldest", label: t("oldest"), cell: (r) => r.oldestUnappliedAt ?? t("unknown") },
          { key: "capability", label: t("capability"), cardRole: "badge", cell: (r) => <Badge tone={r.replay.canReplay ? "ok" : "warn"}>{t(r.replay.canReplay ? "replayable" : "manual")}</Badge> },
        ]} />
      {outcome && <Card>
        <h2 className="text-base font-bold text-ink">{t("result")}</h2>
        <Badge tone={outcome.ok ? "ok" : "warn"}>{t(outcome.ok ? "finished" : "attention")}</Badge>
        <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(["replayed", "failed", "unrecoverable", "leaseLost"] as const).map((key) => <div key={key}><dt className="text-xs font-bold text-slate-600">{t(key)}</dt><dd className="text-xl font-bold text-ink">{outcome[key] ?? t("unknown")}</dd></div>)}
        </dl>
        <ul className="mt-3 space-y-2 text-xs text-slate-600">{outcome.rails.map((r) => <li key={r.rail}><strong>{r.rail}</strong> · {t("railResult", { due: r.due, applied: r.replayed, failed: r.failed, unrecoverable: r.unrecoverable, lost: r.leaseLost ?? t("unknown") })}{r.skipped ? " · " + t("skipped") : ""}</li>)}</ul>
        <p className="mt-3 text-xs text-slate-600">{t("resultNote")}</p>
      </Card>}
      <Card><h2 className="text-base font-bold text-ink">{t("sweep")}</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs font-bold text-slate-600">{t("state")}</dt><dd><Badge tone={view.reconciliation.state === "unknown" ? "warn" : "info"}>{t("sweepStates." + view.reconciliation.state)}</Badge></dd></div>
          <div><dt className="text-xs font-bold text-slate-600">{t("epoch")}</dt><dd>{view.reconciliation.sweepEpoch ?? t("unknown")}</dd></div>
          <div><dt className="text-xs font-bold text-slate-600">{t("cursor")}</dt><dd>{view.reconciliation.resumeCursorPresent === undefined ? t("unknown") : t(view.reconciliation.resumeCursorPresent ? "present" : "absent")}</dd></div>
          <div><dt className="text-xs font-bold text-slate-600">{t("updated")}</dt><dd>{view.reconciliation.updatedAt ?? t("unknown")}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-slate-600">{t(view.reconciliation.state === "unknown" ? "cursorUnknown" : "cursorNote")}</p>
      </Card>
    </>}
  </div>;
}
