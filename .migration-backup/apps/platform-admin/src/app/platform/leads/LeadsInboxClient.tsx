"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  AlertTriangle, CheckCircle2, Clock3, Inbox, KeyRound, Lock, PlugZap, RefreshCw, ShieldAlert, Handshake, Search,
  type LucideIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Button, ButtonLink } from "@/components/primitives";
import { PermissionChangedBanner } from "@/components/ui/PermissionStates";
import { cn } from "@/lib/cn";
import {
  LEAD_HANDOFF_ATTENTION,
  LEAD_HANDOFF_RETRYABLE,
  LEAD_TRANSITIONS,
  assignLeadOwner,
  classifyListError,
  getLeadHandoffSummary,
  isSessionExpiredError,
  listLeads,
  retryLeadHandoff,
  setLeadStatus,
  type LeadHandoffSummary,
  type LeadListFilters,
  type LeadRow,
  type LeadStatus,
  type LeadType,
} from "@/lib/platform-api/leads";

/**
 * Sales inbox island (D01 §5 over C12). Reads admin-svc's lead queue through
 * the BFF and renders exactly what the server says:
 *
 *   list     loading → ready | empty | sessionExpired | unauthorized |
 *            unavailable — five distinct states. A 403 (`forbidden`, wrong
 *            role) is "not authorized"; a 401 (session cookie no longer
 *            validates / access token expired and not re-mintable /
 *            admin-svc invalid_token) is "your session ended" with a real
 *            sign-in link — it says nothing about the operator's role, so it
 *            never renders as the 403 reason. Neither refusal is an outage,
 *            and an outage is not an empty inbox; an empty inbox is only a
 *            2xx with zero rows.
 *   summary  GET /leads/handoff/summary → "delivery needs attention" banner
 *            (needsAttention > 0) and the CRM-off note (crmConfigured=false).
 *            When the summary itself cannot be read the banner says so
 *            instead of showing zero.
 *            The list is one page (100 newest); when the server's `total`
 *            exceeds the rows returned, a "showing N of total" status line
 *            says so — the count never claims the whole queue is on screen.
 *   rows     type · reference · owner · lifecycle · handoff state. Every word
 *            comes from the catalog through a known-vocabulary map; a value
 *            this build does not know renders its "unknown" word, never the
 *            raw code. The last handoff error is an operator diagnostic and
 *            renders only for PLATFORM_ADMIN.
 *   actions  (manage only) assign to me · move to the next lifecycle step
 *            (forward-only, from LEAD_TRANSITIONS) · retry handoff. A row
 *            changes only from the mutation's RESPONSE (ownerId / status /
 *            handoffStatus), never optimistically; refusals (422 invalid
 *            transition, 409 already_pending / already_delivered / in_flight,
 *            404) are shown on the row and the list is re-read — a refused
 *            "Move to" choice is dropped first, and the select / Apply only
 *            ever reflect a choice still in the row's CURRENT forward set; a
 *            lost response (NETWORK / 502 after the BFF's upstream bound / any
 *            unnamed error) is an unknown outcome: the notice says the change
 *            could not be confirmed and the list is re-read; a 403 flips
 *            the permission-changed banner and disables every control; a 401
 *            / SESSION_EXPIRED shows the session-ended notice (sign in again)
 *            and disables every control — a retry cannot satisfy it.
 *
 * Focus: the unavailable state's retry button and each row notice take focus
 * when they appear; all controls are real buttons / selects (≥44px targets).
 * Meaning is never colour alone — every state carries a glyph and a word.
 */

type Filters = { type: "all" | "discovery" | "partner"; mine: boolean; attention: boolean };
const NO_FILTERS: Filters = { type: "all", mine: false, attention: false };

type ListState =
  | { status: "loading" }
  | { status: "ready"; leads: LeadRow[]; total: number | null }
  | { status: "sessionExpired" }
  | { status: "unauthorized" }
  | { status: "unavailable"; reason: string };

/** Where "Sign in again" returns the operator once the new session exists. */
const SIGN_IN_AGAIN_HREF = "/login?next=%2Fplatform%2Fleads";

type SummaryState = { status: "ready"; summary: LeadHandoffSummary } | { status: "unavailable" } | { status: "loading" };

type RowNotice = { id: string; tone: "info" | "error"; key: NoticeKey };
type NoticeKey =
  | "retryQueued"
  | "alreadyPending"
  | "alreadyDelivered"
  | "inFlight"
  | "invalidTransition"
  | "notFound"
  | "actionFailed";

const TYPE_ICON: Record<LeadRow["type"], LucideIcon> = {
  discovery: Search,
  partner: Handshake,
  contact: Inbox,
  demo: Inbox,
  waitlist: Clock3,
  newsletter: Inbox,
  unknown: Inbox,
};

const HANDOFF_TONE: Record<LeadRow["handoffStatus"], "neutral" | "ok" | "warn" | "danger" | "info"> = {
  not_requested: "neutral",
  pending: "info",
  delivered: "ok",
  skipped: "neutral",
  failed: "danger",
  dead_letter: "danger",
  unknown: "neutral",
};
const HANDOFF_ICON: Record<LeadRow["handoffStatus"], LucideIcon> = {
  not_requested: Clock3,
  pending: Clock3,
  delivered: CheckCircle2,
  skipped: PlugZap,
  failed: AlertTriangle,
  dead_letter: AlertTriangle,
  unknown: Clock3,
};

const STATUS_TONE: Record<LeadRow["status"], "neutral" | "ok" | "warn" | "danger" | "info"> = {
  new: "info",
  contacted: "neutral",
  qualified: "warn",
  pilot: "warn",
  won: "ok",
  lost: "neutral",
  unknown: "neutral",
};

const FIELD =
  "min-h-[44px] rounded-xl border border-plane-200 bg-white px-3 text-sm font-semibold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20 disabled:cursor-not-allowed disabled:opacity-50";
const ACTION = "min-h-[44px] px-3.5 text-xs";

/** Merge two pages newest-first without duplicates (used for the two-state attention read). */
function mergeNewestFirst(a: LeadRow[], b: LeadRow[]): LeadRow[] {
  const seen = new Set<string>();
  return [...a, ...b]
    .filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)))
    .sort((x, y) => (y.createdAt ?? "").localeCompare(x.createdAt ?? ""));
}

export function LeadsInboxClient({
  canManage,
  operatorId,
  showDiagnostics,
}: {
  canManage: boolean;
  operatorId: string;
  /** PLATFORM_ADMIN only: the raw last handoff error is infrastructure detail. */
  showDiagnostics: boolean;
}) {
  const t = useTranslations("leads");
  const common = useTranslations("platformB.common");
  const format = useFormatter();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [summary, setSummary] = useState<SummaryState>({ status: "loading" });
  const [permissionChanged, setPermissionChanged] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<RowNotice | null>(null);
  const [moveTo, setMoveTo] = useState<Record<string, LeadStatus | "">>({});
  const retryRef = useRef<HTMLButtonElement | null>(null);
  const signInRef = useRef<HTMLAnchorElement | null>(null);
  const noticeRef = useRef<HTMLParagraphElement | null>(null);
  const requestSeq = useRef(0);

  const loadSummary = useCallback(async () => {
    const res = await getLeadHandoffSummary();
    setSummary(res.status === "success" ? { status: "ready", summary: res.data } : { status: "unavailable" });
  }, []);

  const loadList = useCallback(
    async (f: Filters) => {
      const seq = ++requestSeq.current;
      setList((s) => (s.status === "ready" ? s : { status: "loading" }));
      const base: LeadListFilters = {
        ...(f.type !== "all" ? { type: f.type as LeadType } : {}),
        ...(f.mine ? { owner: "me" as const } : {}),
        pageSize: 100,
      };
      // "Needs attention" is two server states; the filter is one value per
      // request, so both are read and merged newest-first. A failed read of
      // either half is a failed read — never a partial list shown as whole.
      const reads = f.attention
        ? LEAD_HANDOFF_ATTENTION.map((handoff) => listLeads({ ...base, handoff }))
        : [listLeads(base)];
      const results = await Promise.all(reads);
      if (seq !== requestSeq.current) return; // a newer read superseded this one
      const failed = results.find((r) => r.status === "error");
      if (failed && failed.status === "error") {
        const kind = classifyListError(failed.error);
        setList(
          kind === "sessionExpired"
            ? { status: "sessionExpired" }
            : kind === "unauthorized"
              ? { status: "unauthorized" }
              : { status: "unavailable", reason: failed.error },
        );
        return;
      }
      const pages = results.flatMap((r) => (r.status === "success" ? [r.data] : []));
      const leads = pages.length > 1 ? mergeNewestFirst(pages[0]!.leads, pages[1]!.leads) : (pages[0]?.leads ?? []);
      const total = pages.every((page) => page.total != null)
        ? pages.reduce((n, p) => n + (p.total ?? 0), 0)
        : null;
      setList({ status: "ready", leads, total });
    },
    [],
  );

  useEffect(() => {
    void loadList(filters);
  }, [filters, loadList]);
  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  // Focus management: a failed read hands focus to its retry; a row notice
  // announces (role=alert) and takes focus so the refusal is not missed.
  useEffect(() => {
    if (list.status === "unavailable") retryRef.current?.focus();
  }, [list.status]);
  // A lapsed session (from the read or from a refused mutation) hands focus
  // to the one action that can resolve it: sign in again.
  useEffect(() => {
    if (list.status === "sessionExpired" || sessionExpired) signInRef.current?.focus();
  }, [list.status, sessionExpired]);
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadList(filters), loadSummary()]);
  }, [filters, loadList, loadSummary]);

  const patchRow = (id: string, patch: Partial<LeadRow>) =>
    setList((s) => (s.status === "ready" ? { ...s, leads: s.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)) } : s));

  /** Common refusal handling for every mutation; returns true when handled. */
  const handleRefusal = async (id: string, error: string): Promise<void> => {
    // 401 / SESSION_EXPIRED: the operator's backend auth lapsed mid-session.
    // Not a permission change (nothing is known about the role) and not a
    // "try again" (a retry cannot mint a session) — say so and link sign-in.
    if (isSessionExpiredError(error)) {
      setSessionExpired(true);
      return;
    }
    if (error === "forbidden" || error === "HTTP_403") {
      setPermissionChanged(true);
      return;
    }
    if (error === "invalid_transition") {
      // The refused choice is dropped BEFORE the re-read: the row comes back
      // with the server's current stage and its own forward set, and a stale
      // value must not survive as an enabled "Apply" behind a blank select.
      setNotice({ id, tone: "error", key: "invalidTransition" });
      setMoveTo((m) => ({ ...m, [id]: "" }));
      await refreshAll();
      return;
    }
    if (error === "not_found") {
      setNotice({ id, tone: "error", key: "notFound" });
      setMoveTo((m) => ({ ...m, [id]: "" }));
      await refreshAll();
      return;
    }
    if (error === "already_pending") {
      setNotice({ id, tone: "info", key: "alreadyPending" });
      await refreshAll();
      return;
    }
    if (error === "already_delivered") {
      setNotice({ id, tone: "info", key: "alreadyDelivered" });
      await refreshAll();
      return;
    }
    if (error === "in_flight") {
      setNotice({ id, tone: "info", key: "inFlight" });
      await refreshAll();
      return;
    }
    // Everything else — the browser's fetch rejected (NETWORK), the platform
    // BFF's upstream bound elapsed (502 SERVICE_UNREACHABLE), a 400 — is an
    // UNKNOWN outcome: admin-svc may already have applied and audited the
    // move / assignment / requeue before the answer was lost. The notice
    // claims no outcome ("we couldn't confirm the change") and the row is
    // re-read so what is on screen is the server's current word, never the
    // pre-click stage under a sentence asserting nothing changed. A pending
    // "Move to" choice survives only while the re-read row still allows it
    // (`chosenMove`), so the retry — the honest path — stays one click away.
    setNotice({ id, tone: "error", key: "actionFailed" });
    await refreshAll();
  };

  const assignToMe = async (lead: LeadRow) => {
    setBusyId(lead.id);
    setNotice(null);
    const res = await assignLeadOwner(lead.id, "me");
    setBusyId(null);
    if (res.status === "success") {
      // The owner shown is the one the server wrote, not the one we asked for.
      patchRow(lead.id, { ownerId: res.data.ownerId, ownerEmail: res.data.ownerEmail });
      return;
    }
    await handleRefusal(lead.id, res.status === "error" ? res.error : "unknown");
  };

  /** The operator's pending "Move to" choice for a row — only while it is still in the row's CURRENT forward set. */
  const chosenMove = (lead: LeadRow): LeadStatus | "" => {
    const chosen = moveTo[lead.id] ?? "";
    const forward = lead.status === "unknown" ? [] : LEAD_TRANSITIONS[lead.status];
    return chosen && (forward as readonly string[]).includes(chosen) ? chosen : "";
  };

  const applyMove = async (lead: LeadRow) => {
    const next = chosenMove(lead);
    if (!next) return;
    setBusyId(lead.id);
    setNotice(null);
    const res = await setLeadStatus(lead.id, next);
    setBusyId(null);
    if (res.status === "success") {
      const status = (Object.keys(LEAD_TRANSITIONS) as LeadStatus[]).includes(res.data.status as LeadStatus)
        ? (res.data.status as LeadStatus)
        : "unknown";
      patchRow(lead.id, { status });
      setMoveTo((m) => ({ ...m, [lead.id]: "" }));
      return;
    }
    await handleRefusal(lead.id, res.status === "error" ? res.error : "unknown");
  };

  const retryHandoff = async (lead: LeadRow) => {
    setBusyId(lead.id);
    setNotice(null);
    const res = await retryLeadHandoff(lead.id);
    setBusyId(null);
    if (res.status === "success") {
      const handoffStatus: LeadRow["handoffStatus"] = res.data.handoffStatus === "pending" ? "pending" : "unknown";
      patchRow(lead.id, { handoffStatus });
      setNotice({ id: lead.id, tone: "info", key: "retryQueued" });
      void loadSummary();
      return;
    }
    await handleRefusal(lead.id, res.status === "error" ? res.error : "unknown");
  };

  const filtersActive = filters.type !== "all" || filters.mine || filters.attention;
  const controlsDisabled = !canManage || permissionChanged || sessionExpired;
  // While the session is known to have ended, the summary's own 401 is the
  // same fact, not a second problem — the sign-in card is the whole story.
  const sessionEnded = list.status === "sessionExpired" || sessionExpired;
  const showSummary = !sessionEnded && list.status !== "unauthorized";
  // The card renders above the rows only when a MUTATION was refused; a refused
  // read shows the same card in the list slot instead (never both).
  const sessionEndedAboveRows = sessionExpired && list.status !== "sessionExpired";

  const when = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "";

  const chips = useMemo(
    () =>
      [
        { key: "all", label: t("filters.all"), active: filters.type === "all", on: () => setFilters((f) => ({ ...f, type: "all" })) },
        { key: "discovery", label: t("filters.discovery"), active: filters.type === "discovery", on: () => setFilters((f) => ({ ...f, type: "discovery" })) },
        { key: "partner", label: t("filters.partner"), active: filters.type === "partner", on: () => setFilters((f) => ({ ...f, type: "partner" })) },
        { key: "mine", label: t("filters.mine"), active: filters.mine, on: () => setFilters((f) => ({ ...f, mine: !f.mine })) },
        { key: "attention", label: t("filters.attention"), active: filters.attention, on: () => setFilters((f) => ({ ...f, attention: !f.attention })) },
      ] as const,
    [filters, t],
  );

  return (
    <div data-testid="leads-inbox" data-list-state={list.status} className="flex flex-col gap-4">
      {permissionChanged ? <PermissionChangedBanner /> : null}

      {/* Session ended (401 / SESSION_EXPIRED): distinct from "not authorized"
          (403) and from "unavailable" — the only exit is a new session. Rendered
          here (above the rows) when a mutation was refused; the list slot shows
          the same card when the read itself was refused. */}
      {sessionEndedAboveRows ? <SessionEndedCard t={t} signInRef={signInRef} /> : null}

      {/* Delivery needs attention / CRM off — from the summary read only. */}
      {showSummary && summary.status === "ready" && summary.summary.needsAttention > 0 ? (
        <div
          role="status"
          data-testid="leads-attention"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" aria-hidden />
          <p className="min-w-0 flex-1 text-sm font-bold text-red-800">
            {t("states.attention", { count: summary.summary.needsAttention })}
          </p>
          {!filters.attention ? (
            <Button variant="secondary" className={ACTION} onClick={() => setFilters((f) => ({ ...f, attention: true }))}>
              {t("states.attentionAction")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {showSummary && summary.status === "unavailable" ? (
        <p role="status" data-testid="leads-summary-unavailable" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t("states.attentionUnknown")}
        </p>
      ) : null}
      {showSummary && summary.status === "ready" && !summary.summary.crmConfigured ? (
        <p role="status" data-testid="leads-crm-off" className="flex items-start gap-2 rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-xs font-semibold text-slate-600">
          <PlugZap className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t("states.crmOff")}
        </p>
      ) : null}
      {!canManage ? (
        <p role="status" className="flex items-start gap-2 text-xs font-semibold text-slate-500">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t("states.readOnly")}
        </p>
      ) : null}

      {/* Filters — chips wrap at phone width; the active one is pressed. */}
      <div role="group" aria-label={t("filters.label")} className="flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={c.active}
            data-testid={`leads-filter-${c.key}`}
            onClick={c.on}
            className={cn(
              "min-h-[44px] rounded-full border px-4 text-xs font-bold transition",
              c.active ? "border-aivo-primary bg-aivo-primary/10 text-aivo-primary" : "border-plane-200 bg-white text-slate-600 hover:bg-plane-50",
            )}
          >
            {c.label}
          </button>
        ))}
        {filtersActive ? (
          <button
            type="button"
            data-testid="leads-filter-clear"
            onClick={() => setFilters(NO_FILTERS)}
            className="min-h-[44px] px-2 text-xs font-bold text-slate-500 underline-offset-2 hover:underline"
          >
            {t("filters.clear")}
          </button>
        ) : null}
        {list.status === "ready" || list.status === "unavailable" ? (
          <span className="ml-auto text-xs font-semibold text-slate-500" data-testid="leads-count">
            {list.status === "unavailable"
              ? common("unavailable")
              : list.total == null
                ? common("unavailable")
                : t("count", { count: list.total })}
          </span>
        ) : null}
      </div>

      {/* The queue is longer than the page on screen: say so from the server's
          own `total` versus the rows it returned (one page of 100; for the
          two-state attention read the merged rows versus the summed totals).
          The count line above names the whole queue; this line names what is
          actually visible — never a total presented as if it were all here. */}
      {list.status === "ready" && list.total != null && list.leads.length > 0 && list.leads.length < list.total ? (
        <p role="status" data-testid="leads-more" className="flex items-start gap-2 rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-xs font-semibold text-slate-600">
          <Inbox className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t("states.showing", { shown: list.leads.length, total: list.total })}
        </p>
      ) : null}

      {list.status === "loading" ? (
        <p role="status" data-testid="leads-loading" className="flex items-center gap-2 rounded-2xl border border-plane-200 bg-white p-6 text-sm font-semibold text-slate-500">
          <Clock3 className="h-4 w-4 shrink-0" aria-hidden />
          {t("states.loading")}
        </p>
      ) : null}

      {list.status === "sessionExpired" ? <SessionEndedCard t={t} signInRef={signInRef} /> : null}

      {list.status === "unauthorized" ? (
        <div role="alert" data-testid="leads-unauthorized" className="flex flex-col items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
          <ShieldAlert className="h-6 w-6 text-red-700" aria-hidden />
          <p className="text-sm font-extrabold text-red-800">{t("states.unauthorizedTitle")}</p>
          <p className="max-w-md text-sm text-red-800/80">{t("states.unauthorizedBody")}</p>
        </div>
      ) : null}

      {list.status === "unavailable" ? (
        <div role="alert" data-testid="leads-unavailable" className="flex flex-col items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-8 text-center">
          <AlertTriangle className="h-6 w-6 text-amber-800" aria-hidden />
          <p className="text-sm font-extrabold text-amber-900">{t("states.unavailableTitle")}</p>
          <p className="max-w-md text-sm text-amber-900/80">{t("states.unavailableBody")}</p>
          <button
            ref={retryRef}
            type="button"
            data-testid="leads-retry"
            onClick={() => void refreshAll()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400 bg-white px-4 text-sm font-bold text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-[3px] focus:ring-aivo-primary/30"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            {t("states.retry")}
          </button>
          {showDiagnostics ? (
            <details className="text-left">
              <summary className="cursor-pointer text-xs font-extrabold text-amber-900">
                {t("technicalDetails")}
              </summary>
              <p className="mt-1 font-mono text-xs text-amber-900">{list.reason}</p>
            </details>
          ) : null}
        </div>
      ) : null}

      {list.status === "ready" && list.leads.length === 0 ? (
        <div role="status" data-testid={filtersActive ? "leads-no-match" : "leads-empty"} className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-plane-300 bg-white p-8 text-center">
          <Inbox className="h-6 w-6 text-slate-500" aria-hidden />
          <p className="text-sm font-extrabold text-ink">{filtersActive ? t("states.noMatchTitle") : t("states.emptyTitle")}</p>
          <p className="max-w-md text-sm text-slate-500">{filtersActive ? t("states.noMatchBody") : t("states.emptyBody")}</p>
          {filtersActive ? (
            <Button variant="secondary" className={ACTION} onClick={() => setFilters(NO_FILTERS)}>
              {t("filters.clear")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {list.status === "ready" && list.leads.length > 0 ? (
        <ul data-testid="leads-list" className="flex flex-col gap-3">
          {list.leads.map((lead) => {
            const TypeIcon = TYPE_ICON[lead.type];
            const HandoffIcon = HANDOFF_ICON[lead.handoffStatus];
            const nextSteps = lead.status === "unknown" ? [] : LEAD_TRANSITIONS[lead.status];
            const mine = lead.ownerId != null && lead.ownerId === operatorId;
            const busy = busyId === lead.id;
            const attention = (LEAD_HANDOFF_ATTENTION as readonly string[]).includes(lead.handoffStatus);
            const rowNotice = notice?.id === lead.id ? notice : null;
            // Catalog words for the row's enums (a value this build does not
            // know is already "unknown" from the adapter, so each map is total).
            const typeWord = t(`types.${lead.type}`);
            const stageWord = t(`status.${lead.status}`);
            const handoffWord = t(`handoff.${lead.handoffStatus}`);
            const isFinalStage = nextSteps.length === 0 && lead.status !== "unknown";
            return (
              <li
                key={lead.id}
                data-testid="lead-row"
                data-lead-id={lead.id}
                data-status={lead.status}
                data-handoff={lead.handoffStatus}
                className={cn(
                  "rounded-2xl border bg-white p-4 shadow-sm",
                  attention ? "border-red-200" : "border-plane-200",
                )}
              >
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1.6fr)] md:items-start">
                  {/* Who */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={lead.type === "discovery" ? "info" : lead.type === "partner" ? "ok" : "neutral"}>
                        <TypeIcon className="mr-1 h-3 w-3" aria-hidden />
                        {typeWord}
                      </Badge>
                      <span className="break-words text-sm font-extrabold text-ink" data-testid="lead-name">{lead.name}</span>
                    </div>
                    {lead.company ? <p className="mt-0.5 break-words text-xs font-semibold text-slate-500">{lead.company}</p> : null}
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono text-xs text-ink" data-testid="lead-reference">
                        {lead.reference ?? t("noReference")}
                      </span>
                      {lead.createdAt ? <span>{t("columns.received")} {when(lead.createdAt)}</span> : null}
                    </p>
                  </div>

                  {/* Owner + lifecycle */}
                  <div className="min-w-0 flex flex-col gap-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                      <span className="text-xs font-extrabold text-slate-500">{t("columns.owner")}</span>{" "}
                      <span className="break-all text-ink" data-testid="lead-owner">
                        {mine ? t("owner.you") : (lead.ownerEmail ?? lead.ownerId ?? t("owner.unassigned"))}
                      </span>
                    </p>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-500">{t("columns.lifecycle")}</span>
                      <Badge tone={STATUS_TONE[lead.status]}>
                        <span data-testid="lead-status">{stageWord}</span>
                      </Badge>
                      {isFinalStage ? (
                        <span className="text-xs font-semibold text-slate-500">{t("lifecycle.final")}</span>
                      ) : null}
                    </p>
                  </div>

                  {/* Handoff */}
                  <div className="min-w-0 flex flex-col gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-500">{t("columns.handoff")}</span>
                      <Badge tone={HANDOFF_TONE[lead.handoffStatus]}>
                        <HandoffIcon className="mr-1 h-3 w-3" aria-hidden />
                        <span data-testid="lead-handoff">{handoffWord}</span>
                      </Badge>
                    </p>
                    <p className="text-xs font-semibold text-slate-500">
                      {lead.handoffStatus === "delivered" && lead.handoffDeliveredAt
                        ? t("handoff.deliveredAt", { when: when(lead.handoffDeliveredAt) })
                        : lead.handoffAttempts > 0
                          ? t("handoff.attempts", { count: lead.handoffAttempts })
                          : null}
                    </p>
                    {showDiagnostics && lead.handoffLastError ? (
                      <details data-testid="lead-diagnostics">
                        <summary className="cursor-pointer text-xs font-extrabold text-slate-500">
                          {t("technicalDetails")}
                        </summary>
                        <p className="mt-1 break-all font-mono text-xs text-slate-500">{lead.handoffLastError}</p>
                      </details>
                    ) : null}
                  </div>
                </div>

                {canManage ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-plane-100 pt-3">
                    {!mine ? (
                      <Button variant="secondary" className={ACTION} disabled={controlsDisabled || busy} onClick={() => void assignToMe(lead)}>
                        {t("owner.assignToMe")}
                      </Button>
                    ) : null}
                    {nextSteps.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`lead-move-${lead.id}`} className="text-xs font-bold text-slate-600">
                          {t("lifecycle.moveTo")}
                        </label>
                        <select
                          id={`lead-move-${lead.id}`}
                          className={FIELD}
                          value={chosenMove(lead)}
                          disabled={controlsDisabled || busy}
                          onChange={(e) => setMoveTo((m) => ({ ...m, [lead.id]: e.target.value as LeadStatus | "" }))}
                        >
                          <option value="">{t("lifecycle.choose")}</option>
                          {nextSteps.map((s) => (
                            <option key={s} value={s}>
                              {t(`status.${s}`)}
                            </option>
                          ))}
                        </select>
                        <Button
                          variant="primary"
                          className={ACTION}
                          disabled={controlsDisabled || busy || !chosenMove(lead)}
                          onClick={() => void applyMove(lead)}
                        >
                          {t("lifecycle.apply")}
                        </Button>
                      </div>
                    ) : null}
                    {(LEAD_HANDOFF_RETRYABLE as readonly string[]).includes(lead.handoffStatus) ? (
                      <Button
                        variant={attention ? "danger" : "secondary"}
                        className={ACTION}
                        disabled={controlsDisabled || busy}
                        onClick={() => void retryHandoff(lead)}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                        {t("retry.action")}
                      </Button>
                    ) : null}
                    <ButtonLink href={`/platform/leads/${encodeURIComponent(lead.id)}/deal`} variant="ghost" className={ACTION}>
                      {t("dealWorkspace")}
                    </ButtonLink>
                  </div>
                ) : null}

                {rowNotice ? (
                  <p
                    ref={noticeRef}
                    tabIndex={-1}
                    role={rowNotice.tone === "error" ? "alert" : "status"}
                    data-testid="lead-notice"
                    data-tone={rowNotice.tone}
                    className={cn(
                      "mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:ring-[3px] focus:ring-aivo-primary/30",
                      rowNotice.tone === "error" ? "bg-red-50 text-red-800" : "bg-sky-50 text-sky-800",
                    )}
                  >
                    {rowNotice.tone === "error" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    ) : (
                      <Clock3 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    )}
                    {t(`notices.${rowNotice.key}`)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <p className="text-xs font-semibold text-slate-500">{t("footer")}</p>
    </div>
  );
}

/**
 * "Your session ended" — role=alert, glyph + words, and a real link to the
 * sign-in page that returns here afterwards. The link is the focus target
 * (≥44px). No retry button: a retry cannot mint a session.
 */
function SessionEndedCard({
  t,
  signInRef,
}: {
  t: (key: "states.sessionExpiredTitle" | "states.sessionExpiredBody" | "states.signInAgain") => string;
  signInRef: RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <div role="alert" data-testid="leads-session-expired" className="flex flex-col items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-8 text-center">
      <KeyRound className="h-6 w-6 text-aivo-primary" aria-hidden />
      <p className="text-sm font-extrabold text-ink">{t("states.sessionExpiredTitle")}</p>
      <p className="max-w-md text-sm text-slate-600">{t("states.sessionExpiredBody")}</p>
      <a
        ref={signInRef}
        href={SIGN_IN_AGAIN_HREF}
        data-testid="leads-sign-in-again"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-aivo-primary bg-white px-4 text-sm font-bold text-aivo-primary hover:bg-violet-100 focus:outline-none focus:ring-[3px] focus:ring-aivo-primary/30"
      >
        <KeyRound className="h-4 w-4" aria-hidden />
        {t("states.signInAgain")}
      </a>
    </div>
  );
}
