"use client";

import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { StagePills } from "@/components/intel/StagePills";
import { GatedButton, IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { bffMutate } from "@/lib/platform-api/client";
import { requiresCaption, type IntelRole, type IntelRoleTranslator } from "@/lib/rbac/intel";
import { stageVerdicts, type IntelSyncRun } from "@/lib/platform-api/intel-shared";
import { cn } from "@/lib/cn";
import { useTranslations } from "next-intl";

const CHIPS = [
  { key: "all" },
  { key: "failed" },
  { key: "dead_letter" },
  { key: "running" },
  { key: "completed" },
  { key: "changed" },
] as const;
type ChipKey = (typeof CHIPS)[number]["key"];

const STATUS_TONE: Record<IntelSyncRun["status"], IntelTone> = {
  pending: "info",
  running: "info",
  unchanged: "neutral",
  succeeded: "ok",
  blocked: "warn",
  failed: "danger",
  dead_letter: "danger",
};

function matchesChip(run: IntelSyncRun, chip: ChipKey): boolean {
  switch (chip) {
    case "all": return true;
    case "failed": return run.status === "failed";
    case "dead_letter": return run.status === "dead_letter";
    case "running": return run.status === "running" || run.status === "pending";
    case "completed": return run.status === "succeeded" || run.status === "unchanged";
    case "changed": return run.changeDetected;
  }
}

function durationOf(run: IntelSyncRun): string {
  if (!run.startedAt) return "—";
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now();
  const s = Math.max(0, Math.round((end - new Date(run.startedAt).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function SyncRunsClient(props: {
  initial: IntelSyncRun[];
  connectorNames: Record<string, string>;
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
}) {
  return (
    <IntelReceiptHost>
      <SyncRunsInner {...props} />
    </IntelReceiptHost>
  );
}

function SyncRunsInner({ initial, connectorNames, readState, reasonCode, intelRole, operatorName }: {
  initial: IntelSyncRun[];
  connectorNames: Record<string, string>;
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
}) {
  const common = useTranslations("platformB.common");
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  const t = useTranslations("platformB.intelPages.sync.runs");
  const [chip, setChip] = useState<ChipKey>("all");
  const [openRun, setOpenRun] = useState<IntelSyncRun | null>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useIntelReceipts();

  const rows = useMemo(() => initial.filter((r) => matchesChip(r, chip)), [initial, chip]);

  async function retryOrRequeue(run: IntelSyncRun) {
    const action = run.status === "dead_letter" ? "requeue" : "retry";
    setBusy(true);
    try {
      const res = await bffMutate("POST", `identity/api/platform/curriculum-sync/runs/${run.id}/${action}`, {});
      push({
        action:
          res.status === "success" || res.status === "empty"
            ? action === "retry" ? t("receipts.retryQueued") : t("receipts.requeued")
            : t("receipts.failed", { action }),
        target: `${t("runId", { id: run.id.slice(0, 8) })} · ${connectorNames[run.connectorId] ?? run.connectorId.slice(0, 8)}`,
        receiptId: `op_${Date.now().toString(36)}`,
        atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        actor: operatorName,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setChip(c.key)}
            aria-pressed={chip === c.key}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-bold transition",
              chip === c.key
                ? "bg-aivo-primary/10 text-aivo-primary-dark ring-1 ring-inset ring-aivo-primary/25"
                : "text-slate-500 ring-1 ring-inset ring-plane-200 hover:text-slate-600",
            )}
          >
            {t(`chips.${c.key}`)}{" "}
            <span className="tabular-nums">{initial.filter((r) => matchesChip(r, c.key)).length}</span>
          </button>
        ))}
      </div>

      <section className="rounded-lg border border-plane-200 bg-white ">
        {initial.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {readState === "empty" ? (
              <p className="text-sm font-semibold text-slate-500">
                {t("empty")}
              </p>
            ) : (
              <p className="text-sm font-semibold text-freshness-unavailable">
                {t("unavailable")}
                {reasonCode ? <MonoCode className="ml-1.5 text-red-700">{reasonCode.toUpperCase()}</MonoCode> : null}
                {t("notEmpty")}
              </p>
            )}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">{t("cols.run")}</th>
                  <th className="py-2.5 pr-3">{t("cols.source")}</th>
                  <th className="py-2.5 pr-3">{t("cols.trigger")}</th>
                  <th className="py-2.5 pr-3">{t("cols.stage")}</th>
                  <th className="py-2.5 pr-3">{t("cols.status")}</th>
                  <th className="py-2.5 pr-3">{t("cols.attempt")}</th>
                  <th className="py-2.5 pr-3">{t("cols.started")}</th>
                  <th className="py-2.5 pr-3">{t("cols.change")}</th>
                  <th className="py-2.5 pr-5">{t("cols.draft")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((run) => (
                  <tr
                    key={run.id}
                    onClick={() => setOpenRun(run)}
                    role="button"
                    tabIndex={0}
                    aria-label={t("openRun", { id: run.id.slice(0, 8) })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenRun(run);
                      }
                    }}
                    className="cursor-pointer border-b border-plane-50 transition hover:bg-aivo-primary/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <MonoCode>{run.id.slice(0, 8)}</MonoCode>
                    </td>
                    <td className="max-w-[220px] truncate py-3 pr-3 font-semibold text-slate-600">
                      {connectorNames[run.connectorId] ?? <MonoCode>{run.connectorId.slice(0, 8)}</MonoCode>}
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold capitalize text-slate-500">{run.trigger}</td>
                    <td className="py-3 pr-3">
                      <StagePills run={run} />
                    </td>
                    <td className="py-3 pr-3">
                      <IntelBadge tone={STATUS_TONE[run.status]}>{run.status.replace(/_/g, " ")}</IntelBadge>
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-500">
                      {t("attemptOf", { n: run.attempts, max: run.maxAttempts })}
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                      <div>{run.startedAt ? run.startedAt.slice(0, 16).replace("T", " ") : t("notStarted")}</div>
                      <div className="text-slate-500">{durationOf(run)}</div>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-slate-500">{run.changeDetected ? t("yes") : t("no")}</td>
                    <td className="py-3 pr-5">
                      {run.draftVersionId ? (
                        <IntelBadge tone="info">{t("draftProduced")}</IntelBadge>
                      ) : run.status === "blocked" ? (
                        <IntelBadge tone="warn">{t("held")}</IntelBadge>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ConsoleFooter>
          <span>{t("footerCount", { visible: rows.length, total: initial.length })}</span>
          <span>{t("footerRoles")}</span>
        </ConsoleFooter>
      </section>

      {/* Run drawer: the vertical 5-stage timeline */}
      <Drawer open={openRun != null} onClose={() => setOpenRun(null)} width={620}>
        {openRun ? (
          <>
            <DrawerHeader onClose={() => setOpenRun(null)}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-base font-semibold text-ink">{t("drawer.title")}</span>
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5">{openRun.id}</MonoCode>
                <IntelBadge tone={STATUS_TONE[openRun.status]}>{openRun.status.replace(/_/g, " ")}</IntelBadge>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {connectorNames[openRun.connectorId] ?? openRun.connectorId}
              </div>
            </DrawerHeader>
            <div className="space-y-5 px-[22px] py-5">
              <DrawerSection title={t("drawer.stages")}>
                <ol className="space-y-0">
                  {stageVerdicts(openRun).map((v, i, arr) => (
                    <li key={v.stage} className="relative flex gap-3 pb-4">
                      {i < arr.length - 1 ? (
                        <span aria-hidden className="absolute left-[9px] top-6 h-full w-px bg-plane-100" />
                      ) : null}
                      <span
                        className={cn(
                          "z-[1] flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white",
                          v.verdict === "completed" && "bg-emerald-500",
                          v.verdict === "failed" && "bg-red-500",
                          v.verdict === "running" && "bg-aivo-primary",
                          v.verdict === "did_not_run" && "bg-plane-200 text-slate-500",
                        )}
                      >
                        {v.verdict === "completed" ? <Check aria-hidden className="h-3 w-3" /> : v.verdict === "failed" ? <X aria-hidden className="h-3 w-3" /> : "·"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold capitalize text-ink">{v.stage}</span>
                          <IntelBadge
                            tone={
                              v.verdict === "completed" ? "ok" : v.verdict === "failed" ? "danger" : v.verdict === "running" ? "violet" : "neutral"
                            }
                          >
                            {t(`drawer.verdicts.${v.verdict}`)}
                          </IntelBadge>
                        </div>
                        {v.verdict === "failed" ? (
                          <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold leading-relaxed text-red-800">
                            {openRun.errorCode ? (
                              <MonoCode className="text-red-700">{openRun.errorCode}</MonoCode>
                            ) : null}
                            {openRun.blockers.length > 0 ? (
                              <ul className="mt-1 list-disc pl-4">
                                {openRun.blockers.map((b) => (
                                  <li key={b.code}>
                                    <MonoCode className="text-red-700">{b.code}</MonoCode>
                                    {b.detail ? ` — ${b.detail}` : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            <div className="mt-1">
                              {openRun.status === "dead_letter"
                                ? t("drawer.exhausted", { max: openRun.maxAttempts })
                                : openRun.nextAttemptAt
                                  ? t("drawer.nextRetry", { at: openRun.nextAttemptAt.slice(11, 16), max: openRun.maxAttempts })
                                  : t("drawer.awaitingRetry")}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </DrawerSection>
              <DrawerSection title={t("drawer.facts")}>
                <FieldList
                  rows={[
                    { k: t("cols.trigger"), v: openRun.trigger },
                    { k: t("cols.attempt"), v: t("attemptOf", { n: openRun.attempts, max: openRun.maxAttempts }) },
                    { k: t("drawer.started"), v: openRun.startedAt ?? t("notStarted") },
                    { k: t("drawer.duration"), v: durationOf(openRun) },
                    { k: t("drawer.changeDetected"), v: openRun.changeDetected ? t("yes") : t("no") },
                    {
                      k: t("cols.draft"),
                      v: openRun.draftVersionId ? <MonoCode>{openRun.draftVersionId.slice(0, 8)}</MonoCode> : t("none"),
                    },
                    { k: t("drawer.correlation"), v: <MonoCode>{openRun.correlationId}</MonoCode> },
                  ]}
                />
              </DrawerSection>
              <p className="text-xs font-semibold leading-relaxed text-slate-500">
                {t("drawer.redacted")}
              </p>
            </div>
            {openRun.status === "failed" || openRun.status === "dead_letter" ? (
              <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-plane-100 bg-white px-[22px] py-3.5">
                <span className="text-xs font-semibold text-slate-500">{requiresCaption("sync.operate", roleT)}</span>
                <GatedButton
                  role={intelRole}
                  capability="sync.operate"
                  variant="primary"
                  disabled={busy}
                  onClick={() => { void retryOrRequeue(openRun); }}
                >
                  {busy ? t("queueing") : openRun.status === "dead_letter" ? t("requeueRun") : t("retryNow")}
                </GatedButton>
              </div>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </>
  );
}
