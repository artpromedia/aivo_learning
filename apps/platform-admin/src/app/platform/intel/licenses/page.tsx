import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, RightsPills, type IntelTone } from "@/components/intel/IntelChrome";
import { intelRoleFor } from "@/lib/rbac/intel";
import { getIntelLicenses, getIntelSourceCards, type IntelLicenseRow } from "@/lib/platform-api/intel";
import { LicensesCardsClient } from "./LicensesCardsClient";

const TERM_TONE: Record<IntelLicenseRow["state"], IntelTone> = {
  current: "ok",
  expiring: "warn",
  expired: "danger",
  not_yet_effective: "info",
  rights_not_established: "neutral",
};

/**
 * Licenses — the rights inventory. Instructional vs model-training rights are
 * separate claims on every row (design principle 4; training defaults to
 * prohibited). Licence DECISIONS (verification, licensing metadata, dispute
 * resolution) are recorded through the audited source-registry write surface;
 * this console is the inventory + risk view that names each grant's state and
 * exposure honestly.
 */
export default async function IntelLicensesPage() {
  const view = await requireConsole("intel-licenses");
  const canManage = mayManage(view, "intel-licenses");
  const [licenses, cards] = await Promise.all([getIntelLicenses(), getIntelSourceCards()]);
  const needs = licenses.data?.needsAttention ?? [];
  const current = licenses.data?.current ?? [];
  const all = [...needs, ...current];
  const nowIso = new Date().toISOString();

  return (
    <>
      <PageHeader
        title="Licenses"
        subtitle="Every source's rights grant: what instruction may use, what training may use, and when each term ends. Rights flow to Training Data automatically — a revoked grant excludes its content from the next dataset build."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Grants", value: licenses.data == null ? null : String(all.length) },
          {
            label: "Need attention",
            value: licenses.data == null ? null : String(needs.length),
            tone: needs.some((l) => l.state === "expired") ? "danger" : needs.length > 0 ? "warn" : "ok",
          },
          {
            label: "Training-eligible",
            value: licenses.data == null ? null : String(all.filter((l) => l.trainingAllowed).length),
            tone: "info",
          },
          {
            label: "Rights not established",
            value: licenses.data == null ? null : String(all.filter((l) => l.state === "rights_not_established").length),
            tone: all.some((l) => l.state === "rights_not_established") ? "warn" : "ok",
          },
        ]}
        provenance={{ state: licenses.state, source: licenses.source, readAt: licenses.readAt }}
      />

      <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        {licenses.data == null ? (
          <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable">
            The rights inventory could not be read
            {licenses.reasonCode ? (
              <MonoCode className="ml-1.5 text-red-600">{licenses.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
            . Nothing below is real data. (This read additionally requires compliance-read authority.)
          </div>
        ) : all.length === 0 ? (
          <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
            No grants recorded — rights appear as sources register with licence evidence.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Source · rights holder</th>
                  <th className="py-2.5 pr-3">Grant</th>
                  <th className="py-2.5 pr-3">Rights</th>
                  <th className="py-2.5 pr-3">Term</th>
                  <th className="py-2.5 pr-3">Evidence</th>
                  <th className="py-2.5 pr-5">State</th>
                </tr>
              </thead>
              <tbody>
                {[...needs, ...current].map((l) => (
                  <tr key={l.connectorId} className="border-b border-plane-50 hover:bg-aivo-primary/[0.03]">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-bold text-ink">{l.code}</div>
                      <div className="text-[11.5px] font-semibold text-slate-400">
                        {l.rightsHolder} · {l.jurisdiction}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <MonoCode>{l.licenseIdentifier}</MonoCode>
                    </td>
                    <td className="py-3 pr-3">
                      <RightsPills instructional={l.instructionalAllowed} training={l.trainingAllowed} />
                    </td>
                    <td className="py-3 pr-3 text-[12.5px] font-semibold tabular-nums">
                      <span
                        className={
                          l.state === "expired"
                            ? "text-red-700"
                            : l.state === "expiring"
                              ? "text-amber-700"
                              : "text-slate-500"
                        }
                      >
                        {l.effectiveFrom ?? "—"} → {l.effectiveUntil ?? "perpetual"}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      {l.agreementReference ? (
                        <MonoCode title={l.agreementReference}>
                          {l.agreementReference.length > 24 ? `${l.agreementReference.slice(0, 24)}…` : l.agreementReference}
                        </MonoCode>
                      ) : (
                        <IntelBadge tone="warn" title="Rights without evidence stay pending — nothing routes, nothing enters datasets.">
                          no evidence
                        </IntelBadge>
                      )}
                    </td>
                    <td className="py-3 pr-5">
                      <IntelBadge tone={TERM_TONE[l.state]}>{l.state.replace(/_/g, " ")}</IntelBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ConsoleFooter>
          <span>
            Licence decisions are recorded on the{" "}
            <Link href="/platform/curriculum-ops" className="font-bold text-aivo-primary hover:underline">
              source registry write surface
            </Link>{" "}
            (verification + licensing, audited).
          </span>
          <span>Decisions: Platform Admin, Legal/Compliance · Rights flow to Training Data automatically</span>
        </ConsoleFooter>
      </section>

      {/* Training-source cards — the per-source/asset/item rights record (CC-11).
          Every column is a real registry field from model-serving-svc; decide /
          revoke are the governed actions this console owns (BFF-proxied,
          attributed to the session identity, signed server-side). */}
      <LicensesCardsClient
        cards={cards.data}
        cardsState={cards.state}
        cardsSource={cards.source}
        cardsReadAt={cards.readAt}
        cardsReasonCode={cards.reasonCode ?? null}
        intelRole={intelRoleFor(view.role)}
        operatorId={view.operatorId}
        operatorName={view.name}
        operatorEmail={view.email}
        nowIso={nowIso}
      />
    </>
  );
}
