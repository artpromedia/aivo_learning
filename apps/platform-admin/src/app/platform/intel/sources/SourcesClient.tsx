"use client";

import { useMemo, useState } from "react";
import { MoreVertical, Plus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import {
  ConsoleFooter,
  IntelBadge,
  MonoCode,
  RightsPills,
  type IntelTone,
} from "@/components/intel/IntelChrome";
import {
  GatedButton,
  IntelReceiptHost,
  useIntelReceipts,
} from "@/components/intel/IntelActions";
import { IntelConfirmDialog, type IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import { bffMutate } from "@/lib/platform-api/client";
import { canIntel, requiresCaption, type IntelRole, type IntelRoleTranslator } from "@/lib/rbac/intel";
import type { IntelSourceRow } from "@/lib/platform-api/intel";
import type { IntelSourceCardRow } from "@/lib/platform-api/intel-source-cards";
import { cn } from "@/lib/cn";

/**
 * Source registry client island: filter tabs, search, the registry table with
 * the design's column set, the per-row action menu, the source drawer, and
 * the add-source wizard. Every mutation goes through the BFF to identity-svc's
 * audited endpoints and lands a receipt toast; destructive ones walk the
 * blast-radius confirm first (typed keyword for revoke).
 */

/** Tab keys only — the words come from the catalog at render time, so this
 *  stays a routing/filtering concern rather than a copy one. */
const FILTER_TABS = [
  { key: "all" },
  { key: "attention" },
  { key: "verified" },
  { key: "unverified" },
  { key: "disputed" },
  { key: "paused" },
  { key: "revoked" },
] as const;
type FilterKey = (typeof FILTER_TABS)[number]["key"];

/** Tone per source state. The LABEL is a catalog lookup keyed by the same
 *  state code (`intel.sources.states.*`), so the badge word is translated
 *  while the state itself stays the registry's own value. */
const STATE_TONE: Record<IntelSourceRow["state"], IntelTone> = {
  healthy: "ok",
  sync_failing: "danger",
  license_expiring: "warn",
  paused: "neutral",
  drafts_held: "info",
  stale: "warn",
  revoked: "danger",
  unverified: "neutral",
};

const VERIFICATION_TONE: Record<IntelSourceRow["verificationStatus"], IntelTone> = {
  verified: "ok",
  unverified: "neutral",
  disputed: "warn",
  revoked: "danger",
};

function matchesTab(row: IntelSourceRow, tab: FilterKey): boolean {
  switch (tab) {
    case "all": return true;
    case "attention": return row.state !== "healthy";
    case "verified": return row.verificationStatus === "verified";
    case "unverified": return row.verificationStatus === "unverified";
    case "disputed": return row.verificationStatus === "disputed";
    case "paused": return row.paused;
    case "revoked": return row.verificationStatus === "revoked";
  }
}

const chipColor = (code: string): string => {
  const palette = ["#7C3AED", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#6366F1"];
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
};

/**
 * Training-source cards whose card source id (or parent id) IS this
 * connector's code. Connector codes and card ids are separate key spaces —
 * the link the DB actually enforces is training_sources.provenance.sourceCardId,
 * which this surface cannot read — so this is a same-id convenience lookup,
 * never a statement about what may enter a manifest.
 */
export function cardsForSource(cards: IntelSourceCardRow[] | null, code: string): IntelSourceCardRow[] {
  if (!cards) return [];
  return cards.filter((c) => c.sourceId === code || c.parentSourceId === code);
}

export function SourcesClient(props: {
  initial: IntelSourceRow[];
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
  /** Training-source card registry rows (null when the registry read failed). */
  cards?: IntelSourceCardRow[] | null;
  cardsState?: string;
  cardsReasonCode?: string | null;
}) {
  return (
    <IntelReceiptHost>
      <SourcesInner {...props} />
    </IntelReceiptHost>
  );
}

function SourcesInner({ initial, readState, reasonCode, intelRole, operatorName, cards = null, cardsState = "unavailable", cardsReasonCode = null }: {
  initial: IntelSourceRow[];
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
  cards?: IntelSourceCardRow[] | null;
  cardsState?: string;
  cardsReasonCode?: string | null;
}) {
  const t = useTranslations("platformB.intel");
  const common = useTranslations("platformB.common");
  const rightsT = useTranslations("platformB.intelRights");
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  /** The reviewed word for a source state; the state code itself is unchanged. */
  const stateLabel = (state: IntelSourceRow["state"]) => t(`sources.states.${state}`);
  const [tab, setTab] = useState<FilterKey>("all");
  const [q, setQ] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [drawerFor, setDrawerFor] = useState<IntelSourceRow | null>(null);
  const [drawerTab, setDrawerTab] = useState<"summary" | "connector" | "rights">("summary");
  const [confirm, setConfirm] = useState<IntelConfirmConfig | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const { push } = useIntelReceipts();

  const canOperate = canIntel(intelRole, "source.manage");

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return initial
      .filter((r) => matchesTab(r, tab))
      .filter(
        (r) =>
          !query ||
          r.code.toLowerCase().includes(query) ||
          r.name.toLowerCase().includes(query) ||
          r.jurisdiction.toLowerCase().includes(query) ||
          r.framework.toLowerCase().includes(query),
      );
  }, [initial, tab, q]);

  const counts = useMemo(
    () => Object.fromEntries(FILTER_TABS.map((t) => [t.key, initial.filter((r) => matchesTab(r, t.key)).length])),
    [initial],
  );

  async function act(row: IntelSourceRow, action: "run-now" | "pause" | "resume", reason?: string) {
    setBusyRow(row.connectorId);
    try {
      const res = await bffMutate<{ run?: { id?: string } }>(
        "POST",
        `identity/api/platform/curriculum-sync/connectors/${row.connectorId}/${action}`,
        reason ? { reason } : {},
      );
      if (res.status === "success" || res.status === "empty") {
        const runId = (res as any).data?.run?.id;
        push({
          action:
            action === "run-now" ? t("sources.ops.runQueued") : action === "pause" ? t("sources.ops.paused") : t("sources.ops.resumed"),
          target: `${row.code} · ${row.name}`,
          receiptId: runId ? `run_${String(runId).slice(0, 8)}` : `op_${Date.now().toString(36)}`,
          atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          actor: operatorName,
        });
      } else {
        push({
          action: t("sources.ops.failed", { action }),
          target: `${row.code}: ${(res as any).error ?? t("sources.ops.refused")}`,
          receiptId: "no-receipt",
          atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          actor: operatorName,
        });
      }
    } finally {
      setBusyRow(null);
      setMenuFor(null);
    }
  }

  function confirmPause(row: IntelSourceRow) {
    setConfirm({
      title: t("sources.ops.pauseTitle", { code: row.code }),
      body: t("sources.ops.pauseBody"),
      tone: "warn",
      impact: [
        t("sources.ops.pauseImpact1"),
        t("sources.ops.pauseImpact2"),
        t("sources.ops.pauseImpact3"),
      ],
      recovery: [t("sources.ops.pauseRecovery")],
      rolesCaption: requiresCaption("source.manage", roleT),
      confirmLabel: t("sources.ops.pauseConfirm"),
      onConfirm: (reason) => act(row, "pause", reason),
    });
    setMenuFor(null);
  }

  function confirmRevokeNote(row: IntelSourceRow) {
    // Revocation is a verification decision recorded on the SOURCE
    // (curriculum-sources PATCH), not a connector toggle. The registry PATCH
    // requires the alignment source id, which this surface reads through the
    // drawer; the wizard-level flow ships when that id is exposed here.
    setConfirm({
      title: t("sources.ops.revokeTitle", { code: row.code }),
      body: t("sources.ops.revokeBody"),
      tone: "danger",
      impact: [
        t("sources.ops.revokeImpact1"),
        t("sources.ops.revokeImpact2"),
        t("sources.ops.revokeImpact3"),
      ],
      recovery: [t("sources.ops.revokeRecovery1"), t("sources.ops.revokeRecovery2")],
      typedKeyword: `REVOKE ${row.code.toUpperCase()}`,
      rolesCaption: requiresCaption("source.manage", roleT),
      confirmLabel: t("sources.ops.revokeConfirm"),
      onConfirm: async (reason) => {
        const res = await bffMutate(
          "POST",
          `identity/api/platform/curriculum-sync/connectors/${row.connectorId}/pause`,
          { reason: `REVOCATION: ${reason}` },
        );
        push({
          action: res.status === "success" || res.status === "empty" ? t("sources.ops.pausedPendingRevocation") : t("sources.ops.revocationPauseFailed"),
          target: t("sources.ops.revocationTarget", { code: row.code }),
          receiptId: `op_${Date.now().toString(36)}`,
          atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          actor: operatorName,
        });
      },
    });
    setMenuFor(null);
  }

  return (
    <>
      <section className="rounded-lg border border-plane-200 bg-white ">
        {/* Filter tabs + search */}
        <div className="flex flex-wrap items-center gap-1 border-b border-plane-100 px-5 pt-3">
          {FILTER_TABS.map((tab_) => (
            <button
              key={tab_.key}
              type="button"
              onClick={() => setTab(tab_.key)}
              className={cn(
                "border-b-2 px-3 pb-2.5 pt-1 text-sm font-bold transition",
                tab === tab_.key
                  ? "border-aivo-primary text-aivo-primary"
                  : "border-transparent text-slate-500 hover:text-slate-600",
              )}
              aria-pressed={tab === tab_.key}
            >
              {t(`sources.tabs.${tab_.key}`)}{" "}
              <span className="tabular-nums text-slate-600">{counts[tab_.key]}</span>
            </button>
          ))}
          <label className="ml-auto mb-2 flex items-center gap-2 rounded-xl border border-plane-200 px-3 py-1.5">
            <span className="sr-only">{t("search.sources")}</span>
            <Search className="h-3.5 w-3.5 text-slate-500" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("search.sources")}
              className="w-[220px] bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-slate-500"
            />
          </label>
        </div>

        {initial.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {readState === "empty" ? (
              <p className="text-sm font-semibold text-slate-500">{t("sources.empty")}</p>
            ) : (
              <p className="text-sm font-semibold text-freshness-unavailable">
                {t("sources.unreadable")}
                {/* The reason code is operator data: kept verbatim, after the
                    localized explanation rather than in place of it. */}
                {reasonCode ? <MonoCode className="ml-1.5 text-red-700">{reasonCode.toUpperCase()}</MonoCode> : null}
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
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                  <th scope="col" className="py-2.5 pl-5 pr-3">{t("sources.columns.source")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.framework")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.connector")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.verification")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.rights")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.sync")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.version")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.license")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.state")}</th>
                  <th className="py-2.5 pr-5" aria-label={t("sources.rowActions")} />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const badgeTone = STATE_TONE[row.state];
                  const color = chipColor(row.code);
                  return (
                    <tr
                      key={row.connectorId}
                      className="border-b border-plane-50 transition hover:bg-aivo-primary/[0.03]"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => { setDrawerFor(row); setDrawerTab("summary"); }}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <span
                            className="flex h-7 w-11 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold"
                            style={{ background: `${color}1A`, color, border: `1px solid ${color}33` }}
                          >
                            {row.jurisdiction}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink">{row.name}</span>
                            <span className="block truncate text-xs font-semibold text-slate-500">
                              {row.authority}
                              {row.region ? ` · ${row.region}` : ""}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-slate-600">{row.framework}</td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-600">{row.connectorKind.replace(/_/g, " ")}</div>
                        <MonoCode>{row.parserVersion}</MonoCode>
                      </td>
                      <td className="py-3 pr-3">
                        <IntelBadge tone={VERIFICATION_TONE[row.verificationStatus]}>
                          {row.verificationStatus}
                        </IntelBadge>
                      </td>
                      <td className="py-3 pr-3">
                        <RightsPills instructional={row.instructionalAllowed} training={row.trainingAllowed} />
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                        <div>{row.lastCheckedAt ? row.lastCheckedAt.slice(0, 16).replace("T", " ") : t("sources.never")}</div>
                        <div className="text-slate-500">
                          {t("sources.nextCheck", { at: row.nextCheckAt ? row.nextCheckAt.slice(0, 16).replace("T", " ") : row.refreshCadence === "manual" ? t("sources.manual") : "—" })}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="text-xs font-semibold text-slate-500">{row.lastUpstreamVersion ?? "—"}</div>
                        {row.lastArtifactSha256 ? (
                          <MonoCode title={`sha256:${row.lastArtifactSha256}`}>
                            {`sha256:${row.lastArtifactSha256.slice(0, 10)}…`}
                          </MonoCode>
                        ) : (
                          <span className="text-xs text-slate-500">{t("sources.noArtifact")}</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold tabular-nums text-slate-500">
                        {row.licenseUntil ?? t("sources.perpetual")}
                      </td>
                      <td className="py-3 pr-3">
                        <IntelBadge tone={badgeTone}>{stateLabel(row.state)}</IntelBadge>
                        {row.stateReasonCode ? (
                          <div className="mt-1">
                            <MonoCode className="text-red-700">{row.stateReasonCode}</MonoCode>
                          </div>
                        ) : null}
                      </td>
                      <td className="relative py-3 pr-5 text-right">
                        <button
                          type="button"
                          aria-label={t("sources.actionsFor", { code: row.code })}
                          onClick={() => setMenuFor(menuFor === row.connectorId ? null : row.connectorId)}
                          className="rounded-lg border border-transparent p-1.5 text-slate-500 hover:border-plane-200 hover:text-slate-600"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {menuFor === row.connectorId ? (
                          <div className="absolute right-4 top-11 z-20 w-60 overflow-hidden rounded-2xl border border-plane-200 bg-white py-1.5 text-left shadow-[0_20px_25px_-5px_rgba(15,23,42,0.12)]">
                            <MenuItem label={t("sources.menu.view")} onClick={() => { setDrawerFor(row); setDrawerTab("summary"); setMenuFor(null); }} />
                            <MenuItem
                              label={busyRow === row.connectorId ? t("sources.menu.queueing") : t("sources.menu.runNow")}
                              locked={!canOperate}
                              lockTip={requiresCaption("source.manage", roleT)}
                              onClick={() => act(row, "run-now")}
                            />
                            {row.paused ? (
                              <MenuItem label={t("sources.menu.resume")} locked={!canOperate} lockTip={requiresCaption("source.manage", roleT)} onClick={() => act(row, "resume")} />
                            ) : (
                              <MenuItem label={t("sources.menu.pause")} locked={!canOperate} lockTip={requiresCaption("source.manage", roleT)} onClick={() => confirmPause(row)} />
                            )}
                            <MenuItem label={t("sources.menu.rights")} onClick={() => { setDrawerFor(row); setDrawerTab("rights"); setMenuFor(null); }} />
                            <MenuItem
                              label={t("sources.menu.revoke")}
                              danger
                              locked={!canOperate}
                              lockTip={requiresCaption("source.manage", roleT)}
                              onClick={() => confirmRevokeNote(row)}
                            />
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <ConsoleFooter>
          <span>
            {t("sources.footerCount", { shown: rows.length, total: initial.length })}
          </span>
          <span>
            {t("sources.footerRoles")}
          </span>
        </ConsoleFooter>
      </section>

      {/* Source drawer */}
      <Drawer open={drawerFor != null} onClose={() => setDrawerFor(null)} width={660}>
        {drawerFor ? (
          <>
            <DrawerHeader onClose={() => setDrawerFor(null)}>
              <div className="flex flex-wrap items-center gap-2">
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{drawerFor.code}</MonoCode>
                <span className="font-heading text-base font-semibold text-ink">{drawerFor.name}</span>
                <IntelBadge tone={STATE_TONE[drawerFor.state]}>{stateLabel(drawerFor.state)}</IntelBadge>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {drawerFor.jurisdiction}
                {drawerFor.region ? ` · ${drawerFor.region}` : ""} · {drawerFor.authority} ·{" "}
                <MonoCode>{`src_${drawerFor.connectorId.slice(0, 8)}`}</MonoCode>
              </div>
              <div className="mt-2.5 flex gap-1">
                {(["summary", "connector", "rights"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDrawerTab(tab)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold capitalize",
                      drawerTab === tab ? "bg-aivo-primary/10 text-aivo-primary" : "text-slate-500 hover:text-slate-600",
                    )}
                    aria-pressed={drawerTab === tab}
                  >
                    {t(`sources.drawer.tabs.${tab}`)}
                  </button>
                ))}
              </div>
            </DrawerHeader>

            <div className="space-y-5 px-[22px] py-5">
              {drawerTab === "summary" ? (
                <>
                  <DrawerSection title={t("sources.drawer.facts")}>
                    <FieldList
                      rows={[
                        { k: t("sources.drawer.framework"), v: drawerFor.framework },
                        { k: t("sources.drawer.connector"), v: drawerFor.connectorKind.replace(/_/g, " ") },
                        { k: t("sources.drawer.cadence"), v: drawerFor.refreshCadence },
                        { k: t("sources.drawer.consecutiveFailures"), v: String(drawerFor.consecutiveFailures) },
                        { k: t("sources.drawer.lastChecked"), v: drawerFor.lastCheckedAt ?? t("sources.never") },
                        { k: t("sources.drawer.lastChanged"), v: drawerFor.lastChangedAt ?? t("sources.never") },
                        { k: t("sources.drawer.adapterRegistered"), v: drawerFor.hasRegisteredAdapter ? t("sources.drawer.yes") : t("sources.drawer.no") },
                      ]}
                    />
                  </DrawerSection>
                  <div className="rounded-2xl border border-aivo-primary/20 bg-aivo-primary/5 p-4 text-xs font-semibold leading-relaxed text-slate-600">
                    <span className="font-extrabold text-aivo-primary">{t("sources.drawer.verificationHuman")}</span>{" "}
                    {drawerFor.verificationStatus === "verified"
                      ? t("sources.drawer.verified")
                      : drawerFor.verificationStatus === "disputed"
                        ? t("sources.drawer.disputed")
                        : drawerFor.verificationStatus === "revoked"
                          ? t("sources.drawer.revoked")
                          : t("sources.drawer.unverified")}
                  </div>
                </>
              ) : null}

              {drawerTab === "connector" ? (
                <>
                  <DrawerSection title={t("sources.drawer.connector")}>
                    <FieldList
                      rows={[
                        { k: t("sources.drawer.kind"), v: drawerFor.connectorKind.replace(/_/g, " ") },
                        { k: t("sources.drawer.parser"), v: <MonoCode>{drawerFor.parserVersion}</MonoCode> },
                        { k: t("sources.drawer.scheduleEnabled"), v: drawerFor.scheduleEnabled ? t("sources.drawer.yes") : t("sources.drawer.no") },
                        { k: t("sources.drawer.paused"), v: drawerFor.paused ? `${t("sources.drawer.yes")}${drawerFor.pausedReason ? ` — ${drawerFor.pausedReason}` : ""}` : t("sources.drawer.no") },
                        { k: t("sources.drawer.upstreamVersion"), v: drawerFor.lastUpstreamVersion ?? "—" },
                        {
                          k: t("sources.drawer.artifactDigest"),
                          v: drawerFor.lastArtifactSha256 ? (
                            <MonoCode>{`sha256:${drawerFor.lastArtifactSha256.slice(0, 16)}…`}</MonoCode>
                          ) : (t("sources.drawer.noneYet")),
                        },
                      ]}
                    />
                  </DrawerSection>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold leading-relaxed text-amber-800">
                    {t("sources.drawer.stagedEdits")}
                  </div>
                </>
              ) : null}

              {drawerTab === "rights" ? (
                <>
                  <DrawerSection title={t("sources.drawer.rights")}>
                    <div className="grid grid-cols-2 gap-3">
                      <div
                        className={cn(
                          "rounded-2xl border p-4",
                          drawerFor.instructionalAllowed ? "border-emerald-200 bg-emerald-50" : "border-plane-200 bg-plane-50",
                        )}
                      >
                        <div className="text-xs font-extrabold text-slate-500">{rightsT("instructional")}</div>
                        <div className={cn("mt-1 text-base font-extrabold", drawerFor.instructionalAllowed ? "text-emerald-700" : "text-slate-500")}>
                          {drawerFor.instructionalAllowed ? rightsT("allowed") : rightsT("notAllowed")}
                        </div>
                      </div>
                      <div
                        className={cn(
                          "rounded-2xl border p-4",
                          drawerFor.trainingAllowed ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50",
                        )}
                      >
                        <div className="text-xs font-extrabold text-slate-500">{rightsT("modelTraining")}</div>
                        <div className={cn("mt-1 text-base font-extrabold", drawerFor.trainingAllowed ? "text-emerald-700" : "text-red-700")}>
                          {drawerFor.trainingAllowed ? rightsT("permitted") : rightsT("prohibited")}
                        </div>
                      </div>
                    </div>
                  </DrawerSection>
                  <DrawerSection title={t("sources.drawer.licence")}>
                    <FieldList
                      rows={[
                        { k: t("sources.drawer.licence"), v: <MonoCode>{drawerFor.licenseIdentifier}</MonoCode> },
                        { k: t("sources.drawer.effectiveUntil"), v: drawerFor.licenseUntil ?? t("sources.perpetual") },
                        { k: t("sources.drawer.verification"), v: drawerFor.verificationStatus },
                      ]}
                    />
                  </DrawerSection>
                  <p className="text-xs font-semibold leading-relaxed text-slate-500">
                    {t("sources.drawer.rightsFlow")}
                  </p>
                  <DrawerSection title={t("sources.drawer.cards")}>
                    {cards == null ? (
                      <p className="text-xs font-semibold text-freshness-unavailable">
                        {t("sources.drawer.cardsUnreadable")}
                        {cardsReasonCode ? <MonoCode className="ml-1.5 text-red-700">{cardsReasonCode.toUpperCase()}</MonoCode> : null}
                        {cardsState ? <MonoCode className="ml-1.5">{cardsState}</MonoCode> : null}{t("sources.drawer.noCardState")}
                      </p>
                    ) : cardsForSource(cards, drawerFor.code).length === 0 ? (
                      <p className="text-xs font-semibold text-slate-500">
                        {t.rich("sources.drawer.noCard", { id: drawerFor.code, code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {cardsForSource(cards, drawerFor.code).map((c) => (
                          <div key={c.cardId} className="rounded-2xl border border-plane-100 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <MonoCode>{`${c.sourceId} · ${c.version} · ${t("sources.drawer.rev", { revision: c.revision })}`}</MonoCode>
                              <IntelBadge tone={c.state === "revoked" ? "danger" : c.state === "decided" ? "neutral" : "info"}>
                                {c.state.replace(/_/g, " ")}
                              </IntelBadge>
                              <IntelBadge tone={c.classification === "TRAINING_CANDIDATE" ? "ok" : c.classification ? "warn" : "neutral"}>
                                {c.classification ?? t("sources.drawer.suggested", { classification: c.suggestedClassification ?? "—" })}
                              </IntelBadge>
                              {c.trainingEligibleNow ? (
                                <IntelBadge tone="ok">{t("sources.drawer.eligibleNow")}</IntelBadge>
                              ) : c.trainingEligible ? (
                                <IntelBadge tone="danger" title={c.ineligibilityReason ?? undefined}>{t("sources.drawer.eligibilityLapsed")}</IntelBadge>
                              ) : null}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-slate-500">
                              {t.rich("sources.drawer.cardFacts", {
                                licence: c.licenceIdentifier ?? "—",
                                training: c.modelTraining ?? "—",
                                commercial: c.commercialUse ?? "—",
                                count: c.decisionCount ?? 0,
                                code: (chunks) => <MonoCode>{chunks}</MonoCode>,
                              })}
                              {c.contentSha256 ? (
                                <>
                                  {" "}· {t("sources.drawer.bytes")} <MonoCode title={`sha256:${c.contentSha256}`}>{c.contentSha256.slice(0, 10)}…</MonoCode>
                                </>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </DrawerSection>
                </>
              ) : null}
            </div>

            <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-plane-100 bg-white px-[22px] py-3.5">
              <span className="text-xs font-semibold text-slate-500">
                {t("sources.drawer.mutations")}
              </span>
              <GatedButton
                role={intelRole}
                capability="source.manage"
                variant="primary"
                onClick={() => { void act(drawerFor, "run-now"); }}
              >
                {t("sources.menu.runNow")}
              </GatedButton>
            </div>
          </>
        ) : null}
      </Drawer>

      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />

      {/* Add source: registration is API-first (connector POST validates the
          full descriptor contract). The console links the runbook instead of
          shipping a half-wizard that silently skips rights evidence. */}
      <div className="mt-4 flex items-center justify-between rounded-2xl border border-dashed border-plane-200 bg-plane-50/50 px-4 py-3">
        <span className="text-xs font-semibold text-slate-500">
          <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          {t.rich("sources.registerNote", { b: (chunks) => <b>{chunks}</b> })}
        </span>
        <Button
          variant="secondary"
          onClick={() => {
            window.open("/platform/intel/sources?runbook=source-registration", "_self");
          }}
        >
          {t("sources.registrationRunbook")}
        </Button>
      </div>
    </>
  );
}

function MenuItem({
  label,
  onClick,
  danger,
  locked,
  lockTip,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  locked?: boolean;
  lockTip?: string;
}) {
  return (
    <button
      type="button"
      onClick={locked ? () => undefined : onClick}
      title={locked ? lockTip : undefined}
      aria-disabled={locked}
      className={cn(
        "block w-full px-4 py-2 text-left text-sm font-semibold",
        danger ? "text-red-700" : "text-slate-600",
        locked ? "cursor-not-allowed opacity-45" : "hover:bg-plane-50",
      )}
    >
      {locked ? "🔒 " : null}
      {label}
    </button>
  );
}
