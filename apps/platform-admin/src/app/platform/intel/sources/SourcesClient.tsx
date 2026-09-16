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
import { canIntel, requiresCaption, type IntelRole } from "@/lib/rbac/intel";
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
  const t = useTranslations("intel");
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
            action === "run-now" ? "Sync run queued" : action === "pause" ? "Source paused" : "Source resumed",
          target: `${row.code} · ${row.name}`,
          receiptId: runId ? `run_${String(runId).slice(0, 8)}` : `op_${Date.now().toString(36)}`,
          atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          actor: operatorName,
        });
      } else {
        push({
          action: `FAILED — ${action}`,
          target: `${row.code}: ${(res as any).error ?? "request refused"}`,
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
      title: `Pause ${row.code}?`,
      body: "Scheduled sync stops for this source until an operator resumes it.",
      tone: "warn",
      impact: [
        "Scheduled checks stop immediately.",
        "No new drafts are produced from this source while paused.",
        "Existing published versions keep serving unchanged.",
      ],
      recovery: ["Resume from this row's menu — the next scheduled check re-queues automatically."],
      rolesCaption: requiresCaption("source.manage"),
      confirmLabel: "Pause source",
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
      title: `Revoke ${row.code}?`,
      body: "Revocation is a dated verification decision — record it on the source registry with evidence.",
      tone: "danger",
      impact: [
        "The source stops feeding drafts immediately (sync gate refuses).",
        "Existing published versions remain until each is rolled back or replaced.",
        "The revocation lands in the audit chain with your reason.",
      ],
      recovery: [
        "A later verification decision can restore the source to unverified (it re-earns verified).",
        "Assignments are ended or replaced separately — this dialog does not touch them.",
      ],
      typedKeyword: `REVOKE ${row.code.toUpperCase()}`,
      rolesCaption: requiresCaption("source.manage"),
      confirmLabel: "Record revocation",
      onConfirm: async (reason) => {
        const res = await bffMutate(
          "POST",
          `identity/api/platform/curriculum-sync/connectors/${row.connectorId}/pause`,
          { reason: `REVOCATION: ${reason}` },
        );
        push({
          action: res.status === "success" || res.status === "empty" ? "Source paused pending revocation" : "FAILED — revocation pause",
          target: `${row.code} — record the verification decision in the drawer (Rights tab) to complete revocation`,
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
      <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        {/* Filter tabs + search */}
        <div className="flex flex-wrap items-center gap-1 border-b border-plane-100 px-5 pt-3">
          {FILTER_TABS.map((tab_) => (
            <button
              key={tab_.key}
              type="button"
              onClick={() => setTab(tab_.key)}
              className={cn(
                "border-b-2 px-3 pb-2.5 pt-1 text-[13px] font-bold transition",
                tab === tab_.key
                  ? "border-aivo-primary text-aivo-primary"
                  : "border-transparent text-slate-400 hover:text-slate-600",
              )}
              aria-pressed={tab === tab_.key}
            >
              {t(`sources.tabs.${tab_.key}`)}{" "}
              <span className="tabular-nums text-slate-300">{counts[tab_.key]}</span>
            </button>
          ))}
          <label className="ml-auto mb-2 flex items-center gap-2 rounded-xl border border-plane-200 px-3 py-1.5">
            <span className="sr-only">{t("search.sources")}</span>
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("search.sources")}
              className="w-[220px] bg-transparent text-[13px] font-semibold text-ink outline-none placeholder:text-slate-300"
            />
          </label>
        </div>

        {initial.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {readState === "empty" ? (
              <p className="text-[13.5px] font-semibold text-slate-400">{t("sources.empty")}</p>
            ) : (
              <p className="text-[13.5px] font-semibold text-freshness-unavailable">
                {t("sources.unreadable")}
                {/* The reason code is operator data: kept verbatim, after the
                    localized explanation rather than in place of it. */}
                {reasonCode ? <MonoCode className="ml-1.5 text-red-600">{reasonCode.toUpperCase()}</MonoCode> : null}
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th scope="col" className="py-2.5 pl-5 pr-3">{t("sources.columns.source")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.framework")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.connector")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.verification")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.rights")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.sync")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.version")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.license")}</th>
                  <th scope="col" className="py-2.5 pr-3">{t("sources.columns.state")}</th>
                  <th className="py-2.5 pr-5" aria-label="Row actions" />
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
                            className="flex h-7 w-11 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-extrabold uppercase"
                            style={{ background: `${color}1A`, color, border: `1px solid ${color}33` }}
                          >
                            {row.jurisdiction}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink">{row.name}</span>
                            <span className="block truncate text-[11.5px] font-semibold text-slate-400">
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
                      <td className="py-3 pr-3 text-[12px] font-semibold text-slate-500">
                        <div>{row.lastCheckedAt ? row.lastCheckedAt.slice(0, 16).replace("T", " ") : "never"}</div>
                        <div className="text-slate-400">
                          next {row.nextCheckAt ? row.nextCheckAt.slice(0, 16).replace("T", " ") : row.refreshCadence === "manual" ? "manual" : "—"}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="text-[12px] font-semibold text-slate-500">{row.lastUpstreamVersion ?? "—"}</div>
                        {row.lastArtifactSha256 ? (
                          <MonoCode title={`sha256:${row.lastArtifactSha256}`}>
                            sha256:{row.lastArtifactSha256.slice(0, 10)}…
                          </MonoCode>
                        ) : (
                          <span className="text-[11px] text-slate-300">no artifact yet</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[12.5px] font-semibold tabular-nums text-slate-500">
                        {row.licenseUntil ?? "perpetual"}
                      </td>
                      <td className="py-3 pr-3">
                        <IntelBadge tone={badgeTone}>{stateLabel(row.state)}</IntelBadge>
                        {row.stateReasonCode ? (
                          <div className="mt-1">
                            <MonoCode className="text-red-600">{row.stateReasonCode}</MonoCode>
                          </div>
                        ) : null}
                      </td>
                      <td className="relative py-3 pr-5 text-right">
                        <button
                          type="button"
                          aria-label={`Actions for ${row.code}`}
                          onClick={() => setMenuFor(menuFor === row.connectorId ? null : row.connectorId)}
                          className="rounded-lg border border-transparent p-1.5 text-slate-400 hover:border-plane-200 hover:text-slate-600"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {menuFor === row.connectorId ? (
                          <div className="absolute right-4 top-11 z-20 w-60 overflow-hidden rounded-2xl border border-plane-200 bg-white py-1.5 text-left shadow-[0_20px_25px_-5px_rgba(15,23,42,0.12)]">
                            <MenuItem label="View source" onClick={() => { setDrawerFor(row); setDrawerTab("summary"); setMenuFor(null); }} />
                            <MenuItem
                              label={busyRow === row.connectorId ? "Queueing…" : "Run sync now"}
                              locked={!canOperate}
                              lockTip={requiresCaption("source.manage")}
                              onClick={() => act(row, "run-now")}
                            />
                            {row.paused ? (
                              <MenuItem label="Resume source" locked={!canOperate} lockTip={requiresCaption("source.manage")} onClick={() => act(row, "resume")} />
                            ) : (
                              <MenuItem label="Pause source…" locked={!canOperate} lockTip={requiresCaption("source.manage")} onClick={() => confirmPause(row)} />
                            )}
                            <MenuItem label="View rights & licence" onClick={() => { setDrawerFor(row); setDrawerTab("rights"); setMenuFor(null); }} />
                            <MenuItem
                              label="Revoke source…"
                              danger
                              locked={!canOperate}
                              lockTip={requiresCaption("source.manage")}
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
            {rows.length} of {initial.length} sources · registry read server-side from identity-svc
          </span>
          <span>
            Register / verify / pause / revoke: Platform Admin, Curriculum Ops Manager · read-only
            for every other seat
          </span>
        </ConsoleFooter>
      </section>

      {/* Source drawer */}
      <Drawer open={drawerFor != null} onClose={() => setDrawerFor(null)} width={660}>
        {drawerFor ? (
          <>
            <DrawerHeader onClose={() => setDrawerFor(null)}>
              <div className="flex flex-wrap items-center gap-2">
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[11px]">{drawerFor.code}</MonoCode>
                <span className="font-heading text-[16px] font-semibold text-ink">{drawerFor.name}</span>
                <IntelBadge tone={STATE_TONE[drawerFor.state]}>{stateLabel(drawerFor.state)}</IntelBadge>
              </div>
              <div className="mt-0.5 text-[12px] font-semibold text-slate-400">
                {drawerFor.jurisdiction}
                {drawerFor.region ? ` · ${drawerFor.region}` : ""} · {drawerFor.authority} ·{" "}
                <MonoCode>src_{drawerFor.connectorId.slice(0, 8)}</MonoCode>
              </div>
              <div className="mt-2.5 flex gap-1">
                {(["summary", "connector", "rights"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDrawerTab(t)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[12px] font-bold capitalize",
                      drawerTab === t ? "bg-aivo-primary/10 text-aivo-primary" : "text-slate-400 hover:text-slate-600",
                    )}
                    aria-pressed={drawerTab === t}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </DrawerHeader>

            <div className="space-y-5 px-[22px] py-5">
              {drawerTab === "summary" ? (
                <>
                  <DrawerSection title="Facts">
                    <FieldList
                      rows={[
                        { k: "Framework", v: drawerFor.framework },
                        { k: "Connector", v: drawerFor.connectorKind.replace(/_/g, " ") },
                        { k: "Cadence", v: drawerFor.refreshCadence },
                        { k: "Consecutive failures", v: String(drawerFor.consecutiveFailures) },
                        { k: "Last checked", v: drawerFor.lastCheckedAt ?? "never" },
                        { k: "Last content change", v: drawerFor.lastChangedAt ?? "never" },
                        { k: "Adapter registered", v: drawerFor.hasRegisteredAdapter ? "yes" : "no" },
                      ]}
                    />
                  </DrawerSection>
                  <div className="rounded-2xl border border-aivo-primary/20 bg-aivo-primary/5 p-4 text-[12.5px] font-semibold leading-relaxed text-slate-600">
                    <span className="font-extrabold text-aivo-primary">Verification is a human decision.</span>{" "}
                    {drawerFor.verificationStatus === "verified"
                      ? "This source's authority was verified by a dated operator decision recorded on the registry — connector health is a separate, technical fact."
                      : drawerFor.verificationStatus === "disputed"
                        ? "This source's authority is disputed — drafts are held and licence review owns the resolution."
                        : drawerFor.verificationStatus === "revoked"
                          ? "This source's verification was revoked. Nothing syncs; published versions are handled by rollback/replacement."
                          : "This source has not been verified yet. Its drafts are held until an operator records a dated verification decision — sync health cannot substitute for verification."}
                  </div>
                </>
              ) : null}

              {drawerTab === "connector" ? (
                <>
                  <DrawerSection title="Connector">
                    <FieldList
                      rows={[
                        { k: "Kind", v: drawerFor.connectorKind.replace(/_/g, " ") },
                        { k: "Parser", v: <MonoCode>{drawerFor.parserVersion}</MonoCode> },
                        { k: "Schedule enabled", v: drawerFor.scheduleEnabled ? "yes" : "no" },
                        { k: "Paused", v: drawerFor.paused ? `yes${drawerFor.pausedReason ? ` — ${drawerFor.pausedReason}` : ""}` : "no" },
                        { k: "Upstream version", v: drawerFor.lastUpstreamVersion ?? "—" },
                        {
                          k: "Artifact digest",
                          v: drawerFor.lastArtifactSha256 ? (
                            <MonoCode>sha256:{drawerFor.lastArtifactSha256.slice(0, 16)}…</MonoCode>
                          ) : ("none yet"),
                        },
                      ]}
                    />
                  </DrawerSection>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[12.5px] font-semibold leading-relaxed text-amber-800">
                    Connector edits are staged: an edited connector produces a dry-run diff before the
                    new configuration is adopted — an edit can never silently re-parse history.
                  </div>
                </>
              ) : null}

              {drawerTab === "rights" ? (
                <>
                  <DrawerSection title="Rights">
                    <div className="grid grid-cols-2 gap-3">
                      <div
                        className={cn(
                          "rounded-2xl border p-4",
                          drawerFor.instructionalAllowed ? "border-emerald-200 bg-emerald-50" : "border-plane-200 bg-plane-50",
                        )}
                      >
                        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-500">Instructional</div>
                        <div className={cn("mt-1 text-[15px] font-extrabold", drawerFor.instructionalAllowed ? "text-emerald-700" : "text-slate-500")}>
                          {drawerFor.instructionalAllowed ? "Allowed" : "Not allowed"}
                        </div>
                      </div>
                      <div
                        className={cn(
                          "rounded-2xl border p-4",
                          drawerFor.trainingAllowed ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50",
                        )}
                      >
                        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-500">Model training</div>
                        <div className={cn("mt-1 text-[15px] font-extrabold", drawerFor.trainingAllowed ? "text-emerald-700" : "text-red-700")}>
                          {drawerFor.trainingAllowed ? "Permitted" : "Prohibited"}
                        </div>
                      </div>
                    </div>
                  </DrawerSection>
                  <DrawerSection title="Licence">
                    <FieldList
                      rows={[
                        { k: "Licence", v: <MonoCode>{drawerFor.licenseIdentifier}</MonoCode> },
                        { k: "Effective until", v: drawerFor.licenseUntil ?? "perpetual" },
                        { k: "Verification", v: drawerFor.verificationStatus },
                      ]}
                    />
                  </DrawerSection>
                  <p className="text-[12px] font-semibold leading-relaxed text-slate-400">
                    Rights flow to Training Data automatically — a revoked grant excludes its content
                    from the next dataset build. Licence decisions live in the Licenses console.
                  </p>
                  <DrawerSection title="Training-source cards">
                    {cards == null ? (
                      <p className="text-[12.5px] font-semibold text-freshness-unavailable">
                        The source-card registry could not be read
                        {cardsReasonCode ? <MonoCode className="ml-1.5 text-red-600">{cardsReasonCode.toUpperCase()}</MonoCode> : null}
                        {cardsState ? <MonoCode className="ml-1.5">{cardsState}</MonoCode> : null}. No card state is shown.
                      </p>
                    ) : cardsForSource(cards, drawerFor.code).length === 0 ? (
                      <p className="text-[12.5px] font-semibold text-slate-400">
                        No training-source card carries the id <MonoCode>{drawerFor.code}</MonoCode>. Cards are keyed by
                        their own source id, not by connector code — see the Licenses console for the full registry and
                        each card&apos;s bound training sources.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {cardsForSource(cards, drawerFor.code).map((c) => (
                          <div key={c.cardId} className="rounded-2xl border border-plane-100 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <MonoCode>{c.sourceId} · {c.version} · rev {c.revision}</MonoCode>
                              <IntelBadge tone={c.state === "revoked" ? "danger" : c.state === "decided" ? "neutral" : "info"}>
                                {c.state.replace(/_/g, " ")}
                              </IntelBadge>
                              <IntelBadge tone={c.classification === "TRAINING_CANDIDATE" ? "ok" : c.classification ? "warn" : "neutral"}>
                                {c.classification ?? `suggested ${c.suggestedClassification ?? "—"}`}
                              </IntelBadge>
                              {c.trainingEligibleNow ? (
                                <IntelBadge tone="ok">training-eligible now</IntelBadge>
                              ) : c.trainingEligible ? (
                                <IntelBadge tone="danger" title={c.ineligibilityReason ?? undefined}>eligibility lapsed</IntelBadge>
                              ) : null}
                            </div>
                            <div className="mt-1 text-[11.5px] font-semibold text-slate-400">
                              licence <MonoCode>{c.licenceIdentifier ?? "—"}</MonoCode> · training {c.modelTraining ?? "—"} · commercial{" "}
                              {c.commercialUse ?? "—"} · {c.decisionCount ?? 0} signed decision(s)
                              {c.contentSha256 ? (
                                <>
                                  {" "}· bytes <MonoCode title={`sha256:${c.contentSha256}`}>{c.contentSha256.slice(0, 10)}…</MonoCode>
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
              <span className="text-[11px] font-semibold text-slate-400">
                Mutations: Platform Admin, Curriculum Ops Manager
              </span>
              <GatedButton
                role={intelRole}
                capability="source.manage"
                variant="primary"
                onClick={() => { void act(drawerFor, "run-now"); }}
              >
                Run sync now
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
        <span className="text-[12.5px] font-semibold text-slate-500">
          <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden />
          New sources register through the connector API with a full descriptor (authority, rights
          evidence, parser) — they enter the registry <b>Unverified — drafts held</b>, first sync
          queued, verification task assigned.
        </span>
        <Button
          variant="secondary"
          onClick={() => {
            window.open("/platform/intel/sources?runbook=source-registration", "_self");
          }}
        >
          Registration runbook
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
        "block w-full px-4 py-2 text-left text-[13px] font-semibold",
        danger ? "text-red-600" : "text-slate-600",
        locked ? "cursor-not-allowed opacity-45" : "hover:bg-plane-50",
      )}
    >
      {locked ? "🔒 " : null}
      {label}
    </button>
  );
}
