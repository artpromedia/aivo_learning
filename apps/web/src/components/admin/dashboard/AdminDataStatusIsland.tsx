"use client";

/**
 * Data status — the ONE voice for platform/data health (redesign WS-B/C/G).
 *
 * Renders at most one compact banner per parent operational incident
 * (usually exactly one), with:
 *   - customer-safe title/body (no service names, tables, traces, or URLs);
 *   - the affected section count and, when stale data is covering, the
 *     real verified-at time;
 *   - ONE retry control per incident (shared pending state page-wide,
 *     disabled + visibly pending during retry, cooldown honoring
 *     Retry-After — no click storms);
 *   - an accessible in-card details drawer (support reference, friendly
 *     affected areas, incident start, retry state — never architecture);
 *   - the page's single polite live region: it announces an incident once
 *     per condition (deduped by server-minted signature, so unchanged
 *     incidents are NOT re-announced on server re-renders), announces
 *     retry start, and announces the outcome — including the transient
 *     green "Connection restored" banner when a retry clears everything.
 *
 * A healthy page renders zero pixels here; the toolbar health line carries
 * the good news. Business priorities are elsewhere by design (WS-B): a
 * platform incident is never "Needs attention", and it is never red — red
 * stays reserved for business severity.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Clock3, Circle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { AdminPageHealth, IncidentBannerView } from "@/lib/admin-dashboard/types";
import { useAdminRefresh, useOnline } from "./AdminRefreshScope";

const DEFAULT_COOLDOWN_MS = 15_000;
const RESTORED_DISMISS_MS = 10_000;

type Phase =
  | { kind: "idle" }
  | { kind: "retrying"; signatures: string[] }
  | { kind: "retry_failed"; attemptedAt: string }
  | { kind: "restored"; at: string };

export function AdminDataStatusIsland({
  incidents,
  pageHealth,
  sectionsReporting,
  sectionsCountable,
  showIepCurrentNote,
  scopeKind = "organization",
  showCoverage = false,
}: {
  incidents: IncidentBannerView[];
  /** Additional Home panels resolve outside the incident registry. */
  showCoverage?: boolean;
  pageHealth: AdminPageHealth;
  /** Drawer-only section census (sections, not internal sources). */
  sectionsReporting: number;
  sectionsCountable: number;
  /** True when the independent IEP figure is current while others are not. */
  showIepCurrentNote: boolean;
  /** Organization scope says "District data"; school/caseload say "Dashboard data". */
  scopeKind?: "organization" | "school" | "caseload";
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { pending, cooldownUntil, startRefresh } = useAdminRefresh();
  const online = useOnline();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [announcement, setAnnouncement] = useState("");
  const announcedRef = useRef<string>("");
  const [now, setNow] = useState(() => Date.now());
  // When the device goes offline the freshest thing on screen is whatever
  // this document loaded — the offline banner states that time honestly.
  const loadedAtRef = useRef<string>("");
  const wasOfflineRef = useRef(false);
  useEffect(() => {
    if (!loadedAtRef.current) loadedAtRef.current = new Date().toISOString();
  }, []);

  const signatures = incidents.map((i) => i.signature).join("|");

  const fmtTime = (iso: string) =>
    format.dateTime(new Date(iso), { hour: "numeric", minute: "2-digit" });

  // Announce a NEW condition exactly once. The signature is server-minted
  // and stable while the condition is unchanged, so ordinary server
  // re-renders (navigation, refresh with the same outcome) stay silent.
  useEffect(() => {
    if (phase.kind === "retrying") return; // outcome effect handles it
    if (signatures === announcedRef.current) return;
    announcedRef.current = signatures;
    if (incidents.length === 0) return; // healthy: nothing to say
    const first = incidents[0];
    if (first.affectedCount === 1) {
      setAnnouncement(
        t("admin.dashboard.status.announce.oneSource", {
          category: t(first.affectedAreas[0]?.category.key ?? "admin.dashboard.category.platform"),
        }),
      );
    } else if (first.showingStale && first.lastSuccessfulAt) {
      setAnnouncement(
        t(
          scopeKind === "organization"
            ? "admin.dashboard.status.announce.outage"
            : "admin.dashboard.status.announce.outageWorkspace",
          { count: first.affectedCount, time: fmtTime(first.lastSuccessfulAt) },
        ),
      );
    } else {
      setAnnouncement(
        t("admin.dashboard.status.announce.outageNoData", { count: first.affectedCount }),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signatures, phase.kind]);

  // Retry outcome: when the refresh transition settles, compare the new
  // incident set with what we retried against.
  useEffect(() => {
    if (phase.kind !== "retrying" || pending) return;
    if (incidents.length === 0) {
      const at = new Date().toISOString();
      setPhase({ kind: "restored", at });
      setAnnouncement(t("admin.dashboard.status.announce.restored"));
      announcedRef.current = signatures;
    } else {
      setPhase({ kind: "retry_failed", attemptedAt: new Date().toISOString() });
      const stale = incidents[0]?.lastSuccessfulAt;
      setAnnouncement(
        stale
          ? t("admin.dashboard.status.announce.retryFailed", { time: fmtTime(stale) })
          : t("admin.dashboard.status.announce.retryFailedNoData"),
      );
      announcedRef.current = signatures;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, phase.kind, signatures, incidents.length]);

  // A retry judged failed can still resolve moments later (the refreshed
  // payload commits after the transition settles): clearing incidents while
  // in retry_failed is a recovery — announce it as restored.
  useEffect(() => {
    if (phase.kind !== "retry_failed" || incidents.length !== 0) return;
    setPhase({ kind: "restored", at: new Date().toISOString() });
    setAnnouncement(t("admin.dashboard.status.announce.restored"));
    announcedRef.current = signatures;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidents.length, phase.kind, signatures]);

  // Auto-dismiss the transient restored banner.
  useEffect(() => {
    if (phase.kind !== "restored") return;
    const timer = setTimeout(() => setPhase({ kind: "idle" }), RESTORED_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [phase.kind]);

  // Offline transitions: announce once each way; reconnecting re-runs the
  // server read automatically ("This page updates automatically when you
  // reconnect" is a promise the page keeps).
  useEffect(() => {
    if (!online && !wasOfflineRef.current) {
      wasOfflineRef.current = true;
      setAnnouncement(
        t("admin.dashboard.status.announce.offline", {
          time: fmtTime(loadedAtRef.current || new Date().toISOString()),
        }),
      );
    } else if (online && wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setAnnouncement(t("admin.dashboard.status.announce.backOnline"));
      startRefresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // A ticking clock ONLY while a cooldown is pending, to re-enable retry.
  useEffect(() => {
    if (!cooldownUntil || cooldownUntil <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(cooldownUntil - now + 50, 1000));
    return () => clearTimeout(timer);
  }, [cooldownUntil, now]);

  const coolingDown = cooldownUntil !== null && cooldownUntil > now;

  const retry = (incident: IncidentBannerView) => {
    if (pending || coolingDown) return;
    setPhase({ kind: "retrying", signatures: incidents.map((i) => i.signature) });
    setAnnouncement(t("admin.dashboard.status.announce.retrying"));
    startRefresh(incident.retryAfterMs ?? DEFAULT_COOLDOWN_MS);
    setNow(Date.now());
  };

  const liveRegion = (
    <p role="status" aria-live="polite" className="sr-only">
      {announcement}
    </p>
  );

  if (!online) {
    // One voice: while the DEVICE is offline, platform incidents are moot
    // and retries cannot work — the slate offline banner replaces them.
    return (
      <section aria-label={t("admin.dashboard.status.sectionLabel")}>
        {liveRegion}
        <div className="flex flex-wrap items-start gap-3 rounded-card border border-slate-200 bg-slate-50 px-5 py-4">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-content-center rounded-full bg-slate-100 text-slate-600"
          >
            <Circle className="size-4" />
          </span>
          <div className="min-w-56 flex-1">
            <h2 className="font-heading text-base font-bold text-ink">
              {t("admin.dashboard.status.offlineTitle")}
            </h2>
            <p className="mt-0.5 max-w-prose text-sm text-slate-600">
              {t("admin.dashboard.status.offlineBody", {
                time: fmtTime(loadedAtRef.current || new Date().toISOString()),
              })}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (incidents.length === 0) {
    if (phase.kind === "restored") {
      return (
        <section aria-label={t("admin.dashboard.status.sectionLabel")}>
          {liveRegion}
          <div className="flex flex-wrap items-start gap-3 rounded-card border border-emerald-200 bg-emerald-50 px-5 py-4">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-content-center rounded-full bg-emerald-100 text-emerald-700"
            >
              <Check className="size-4" />
            </span>
            <div className="min-w-56 flex-1">
              <h2 className="font-heading text-base font-bold text-ink">
                {t("admin.dashboard.status.restoredTitle")}
              </h2>
              <p className="mt-0.5 max-w-prose text-sm text-emerald-900">
                {t("admin.dashboard.status.restoredBody", { time: fmtTime(phase.at) })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase({ kind: "idle" })}
              className="min-h-[44px] rounded-input border border-emerald-300 bg-card px-4 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t("admin.dashboard.status.dismiss")}
            </button>
          </div>
        </section>
      );
    }
    return liveRegion;
  }

  return (
    <section aria-label={t("admin.dashboard.status.sectionLabel")} className="space-y-3">
      {liveRegion}
      {incidents.map((incident) => (
        <IncidentBanner
          key={incident.signature}
          scopeKind={scopeKind}
          incident={incident}
          showCoverage={showCoverage}
          pageHealth={pageHealth}
          phase={phase}
          pending={pending}
          coolingDown={coolingDown}
          onRetry={() => retry(incident)}
          sectionsReporting={sectionsReporting}
          sectionsCountable={sectionsCountable}
          showIepCurrentNote={showIepCurrentNote}
          fmtTime={fmtTime}
        />
      ))}
    </section>
  );
}

function IncidentBanner({
  incident,
  showCoverage,
  scopeKind,
  phase,
  pending,
  coolingDown,
  onRetry,
  sectionsReporting,
  sectionsCountable,
  showIepCurrentNote,
  fmtTime,
}: {
  incident: IncidentBannerView;
  showCoverage: boolean;
  scopeKind: "organization" | "school" | "caseload";
  pageHealth: AdminPageHealth;
  phase: Phase;
  pending: boolean;
  coolingDown: boolean;
  onRetry: () => void;
  sectionsReporting: number;
  sectionsCountable: number;
  showIepCurrentNote: boolean;
  fmtTime: (iso: string) => string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = `incident-details-${incident.signature}`;

  const outageTitleKey =
    scopeKind === "organization"
      ? "admin.dashboard.status.outageTitle"
      : "admin.dashboard.status.outageTitleWorkspace";
  const allStale = incident.showingStale && !incident.fullyUnavailable
    && incident.affectedAreas.every((a) => a.status === "stale");
  const singleArea = incident.affectedCount === 1 ? incident.affectedAreas[0] : undefined;

  let title: string;
  let body: string;
  if (phase.kind === "retry_failed" && incident.retryable) {
    title = t("admin.dashboard.status.retryFailTitle");
    body = incident.lastSuccessfulAt
      ? t("admin.dashboard.status.retryFailBody", {
          time: fmtTime(phase.attemptedAt),
          snapshotTime: fmtTime(incident.lastSuccessfulAt),
        })
      : t("admin.dashboard.status.retryFailBodyNoData", { time: fmtTime(phase.attemptedAt) });
  } else if (singleArea) {
    title = t("admin.dashboard.status.oneSourceTitle", {
      category: t(singleArea.category.key),
    });
    body = showCoverage
      ? t("admin.dashboard.status.sectionsReporting", {
          reporting: sectionsReporting,
          countable: sectionsCountable,
        })
      : t("admin.dashboard.status.oneSourceBody");
  } else if (allStale && incident.lastSuccessfulAt) {
    title = t("admin.dashboard.status.delayedTitle");
    body = t("admin.dashboard.status.delayedBody", {
      time: fmtTime(incident.lastSuccessfulAt),
      age: format.relativeTime(new Date(incident.lastSuccessfulAt)),
    });
  } else if (!incident.retryable) {
    title = t(outageTitleKey);
    body = t("admin.dashboard.status.capabilityBody", { count: incident.affectedCount });
  } else if (incident.showingStale && incident.lastSuccessfulAt) {
    title = t(outageTitleKey);
    body = t("admin.dashboard.status.outageBody", {
      count: incident.affectedCount,
      time: fmtTime(incident.lastSuccessfulAt),
    });
  } else {
    title = t(outageTitleKey);
    body = t("admin.dashboard.status.outageBodyNoData", { count: incident.affectedCount });
  }

  return (
    <div className="rounded-card border border-amber-200 bg-amber-50 px-5 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-content-center rounded-full bg-amber-100 text-amber-700"
        >
          {incident.showingStale ? <Clock3 className="size-4" /> : <Circle className="size-4" />}
        </span>
        <div className="min-w-56 flex-1">
          <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
          <p className="mt-0.5 max-w-prose text-sm text-amber-950">{body}</p>
          {phase.kind === "retrying" && pending ? (
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-amber-800" role="status">
              <span
                aria-hidden="true"
                className="size-3.5 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700 motion-reduce:animate-none"
              />
              {t("admin.dashboard.status.checking")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {incident.retryable ? (
          <button
            type="button"
            onClick={onRetry}
            disabled={pending || coolingDown}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-input bg-ink px-4 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
          >
            {pending
              ? t("admin.dashboard.status.checkingShort")
              : coolingDown
                ? t("admin.dashboard.status.retryCooldown")
                : t("admin.dashboard.status.retryNow")}
          </button>
        ) : null}
        <button
          type="button"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          onClick={() => setDetailsOpen((open) => !open)}
          className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card/70 px-4 text-sm font-semibold text-ink transition hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {detailsOpen
            ? t("admin.dashboard.status.hideDetails")
            : t("admin.dashboard.status.viewDetails")}
        </button>
        {incident.supportReference ? (
          // data-support-reference marks this as per-request nondeterministic
          // content, the same way [data-provenance] marks the read-time rows:
          // the reference is a fresh correlation id on every request, so the
          // visual goldens mask it. Without the hook it was baked into the
          // unmasked dashboard goldens, which could then never match.
          <span
            data-support-reference
            className="rounded-full border border-dashed border-amber-400 px-3 py-1 text-xs font-bold text-amber-800"
          >
            {t("admin.dashboard.status.supportRef", { ref: incident.supportReference })}
          </span>
        ) : null}
      </div>
      {detailsOpen ? (
        <div id={detailsId} className="mt-3 border-t border-amber-200 pt-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
            {t("admin.dashboard.status.affectedHeading")}
          </h3>
          <ul className="mt-2 grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
            {incident.affectedAreas.map((area) => (
              <li key={area.category.key} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold text-ink">{t(area.category.key)}</span>
                <span className="text-xs font-semibold text-amber-800">
                  {area.status === "stale" && area.lastSuccessfulAt
                    ? t("admin.dashboard.status.areaStale", { time: fmtTime(area.lastSuccessfulAt) })
                    : t("admin.dashboard.status.areaUnavailable")}
                </span>
              </li>
            ))}
          </ul>
          {showIepCurrentNote ? (
            <p className="mt-2 text-sm text-amber-900">
              {t("admin.dashboard.status.iepCurrentNote")}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-amber-800">
            {t("admin.dashboard.status.sectionsReporting", {
              reporting: sectionsReporting,
              countable: sectionsCountable,
            })}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {t("admin.dashboard.status.detectedAt", { time: fmtTime(incident.detectedAt) })}
          </p>
        </div>
      ) : null}
    </div>
  );
}
