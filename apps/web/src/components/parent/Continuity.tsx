"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ArrowRightLeft, CircleDollarSign, DoorOpen, School, ShieldCheck } from "lucide-react";
import { ParentPageSurface } from "./ParentPageSurface";
import { ParentSectionCard, ParentSectionHeader } from "./inner/ParentSectionHeader";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import {
  DESTINATION_QUERY_MIN,
  LINKABLE_CONTINUITY_SCOPES,
  destinationSearchStateFromResult,
  destinationSelectionComplete,
  type ContinuityDestination,
  type ContinuityEnvelope,
  type ContinuityErrorCode,
  type ContinuityReceipt,
  type CreateContinuityTransitionInput,
  type DestinationLookupKind,
  type DestinationSearchState,
  type DestinationSelection,
  type LearnerContinuityTransitionKind,
  type LearnerRecordLink,
  type LearnerRecordLinkScope,
} from "@/lib/contracts/continuity";
import type { Result } from "@/lib/contracts/types";

const TERMINAL_STATUSES = new Set(["committed", "failed", "cancelled", "compensated"]);
const IN_FLIGHT_STATUSES = new Set(["drafted", "previewed", "awaiting_decisions", "authorized", "committing", "failed"]);
/** Kinds whose draft names a destination found through the B16 school lookup. */
const DESTINATION_KINDS = new Set<LearnerContinuityTransitionKind>(["family_to_school_link", "school_change"]);
/** The server's default link scope (services/continuity/state.ts DEFAULT_LINK_SCOPE), offered pre-checked. */
const DEFAULT_LINK_SCOPE: readonly LearnerRecordLinkScope[] = ["profile_basics", "progress_summary", "mastery_estimates", "accommodations_active"];
/** Debounce between keystrokes and the directory call; tests pass 0. */
export const DESTINATION_SEARCH_DELAY_MS = 250;
const GUARDIAN_KINDS = new Set<LearnerContinuityTransitionKind>([
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
]);

function kindTitle(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("kinds.family_to_school_link.title");
    case "school_programme_exit": return t("kinds.school_programme_exit.title");
    case "school_change": return t("kinds.school_change.title");
    case "payer_change": return t("kinds.payer_change.title");
    default: return t("other");
  }
}

function kindDescription(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("kinds.family_to_school_link.description");
    case "school_programme_exit": return t("kinds.school_programme_exit.description");
    case "school_change": return t("kinds.school_change.description");
    case "payer_change": return t("kinds.payer_change.description");
    default: return t("other");
  }
}

function learningEffect(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("effects.family_to_school_link.learning");
    case "school_programme_exit": return t("effects.school_programme_exit.learning");
    case "school_change": return t("effects.school_change.learning");
    default: return t("other");
  }
}

function sharingEffect(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("effects.family_to_school_link.sharing");
    case "school_programme_exit": return t("effects.school_programme_exit.sharing");
    case "school_change": return t("effects.school_change.sharing");
    default: return t("other");
  }
}

export function continuityErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const value = error as { code?: unknown; details?: unknown };
  const details = value.details && typeof value.details === "object"
    ? (value.details as { error?: unknown; code?: unknown })
    : undefined;
  const nested = details?.error && typeof details.error === "object"
    ? (details.error as { code?: unknown }).code
    : undefined;
  for (const code of [nested, details?.code, value.code]) {
    if (typeof code === "string") return code;
  }
  return null;
}

export function continuityErrorKey(code: string | null): string {
  const keys: Record<string, string> = {
    TRANSITION_IN_FLIGHT: "errors.inFlight",
    STALE_PREVIEW: "errors.stalePreview",
    STALE_VERSION: "errors.staleVersion",
    VERIFICATION_REQUIRED: "errors.verificationRequired",
    SCOPE_NOT_ALLOWED: "errors.scopeNotAllowed",
    CROSS_TENANT_DENIED: "errors.crossTenantDenied",
    PARTY_NOT_REQUIRED: "errors.partyNotRequired",
    DECISION_ALREADY_RECORDED: "errors.decisionAlreadyRecorded",
    NOT_COMPENSABLE: "errors.notCompensable",
  };
  return keys[code ?? ""] ?? "errors.generic";
}

function overviewUrl(learnerId: string) {
  return `/parent/learners/${encodeURIComponent(learnerId)}/continuity`;
}

function ContinuityPage({ title, description, eyebrow, children }: {
  title: string; description?: string; eyebrow?: string; children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <ParentPageSurface>
      <section aria-labelledby={id} className="min-w-0 space-y-5 py-2">
        <ParentSectionHeader id={id} title={title} description={description} eyebrow={eyebrow} />
        {children}
      </section>
    </ParentPageSurface>
  );
}

function KindIcon({ kind }: { kind: LearnerContinuityTransitionKind }) {
  const Icon = kind === "payer_change" ? CircleDollarSign : kind === "school_programme_exit" ? DoorOpen
    : kind === "school_change" ? ArrowRightLeft : School;
  return <span className="grid size-10 shrink-0 place-items-center rounded-card bg-surface text-action">
    <Icon aria-hidden="true" className="size-5" />
  </span>;
}

function isScoped(envelope: ContinuityEnvelope | undefined | null, learnerId: string, transitionId: string) {
  return envelope?.transition?.id === transitionId && envelope?.transition?.learnerId === learnerId;
}

export async function pollContinuityUntilTerminal(
  transitionId: string,
  initial: ContinuityEnvelope,
  read: typeof api.getContinuityTransition = api.getContinuityTransition,
  pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 800)),
  isCurrent: () => boolean = () => true,
): Promise<Result<ContinuityEnvelope>> {
  let current = initial;
  while (!TERMINAL_STATUSES.has(current.transition.status)) {
    await pause();
    if (!isCurrent()) return { status: "error", error: { code: "ABORTED", message: "View closed" } };
    const next = await read(transitionId);
    if (next.status !== "success" || !next.data) {
      return { status: "error", error: next.error ?? { code: "CONTINUITY_UNAVAILABLE", message: "Transition status is unavailable." } };
    }
    if (!isScoped(next.data, initial.transition.learnerId, transitionId)) {
      return { status: "error", error: { code: "FORBIDDEN", message: "Request outside the current learner" } };
    }
    current = next.data;
  }
  return { status: "success", data: current };
}

function statusForError(code: string | null): "forbidden" | "empty" | "unavailable" {
  if (["SVC_401", "SVC_403", "FORBIDDEN", "CROSS_TENANT_DENIED", "AUTHORITY_REVOKED"].includes(code ?? "")) return "forbidden";
  if (code === "SVC_404" || code === "NOT_FOUND") return "empty";
  return "unavailable";
}

function StatusCard({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <ParentSectionCard role="status" className="min-w-0">
      <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
      {body ? <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </ParentSectionCard>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = "primary",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
}) {
  const colors = tone === "danger"
    ? "border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
    : tone === "secondary"
      ? "border-default bg-card text-ink-2 hover:bg-surface"
      : "border-action bg-action text-white hover:bg-action-hover";
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center rounded-action border px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55 ${colors}`}
    >
      {children}
    </button>
  );
}

function formatError(t: ReturnType<typeof useTranslations>, code: string | null) {
  return t(continuityErrorKey(code));
}

export function ParentContinuityOverviewView({ learnerId }: { learnerId: string }) {
  return <Overview key={learnerId} learnerId={learnerId} />;
}
function Overview({ learnerId }: { learnerId: string }) {
  const t = useTranslations("continuity");
  const [links, setLinks] = React.useState<LearnerRecordLink[] | null>(null);
  const [linksError, setLinksError] = React.useState<string | null>(null);
  const [transitions, setTransitions] = React.useState<ContinuityEnvelope[] | null>(null);
  const [transitionsError, setTransitionsError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const latestRead = React.useRef(0);
  const reload = React.useCallback(async () => {
    const read = latestRead.current + 1;
    latestRead.current = read;
    setLoading(true);
    const [linkResult, transitionResult] = await Promise.all([
      api.listContinuityLinks(learnerId),
      api.listContinuityTransitions(learnerId),
    ]);
    if (read !== latestRead.current) return;
    if (linkResult.status === "success" && linkResult.data?.every(link => link.learnerId === learnerId)) {
      setLinks(linkResult.data);
      setLinksError(null);
    } else {
      setLinks(null);
      setLinksError(linkResult.status === "success" ? "FORBIDDEN" : continuityErrorCode(linkResult.error) ?? "CONTINUITY_UNAVAILABLE");
    }
    if (transitionResult.status === "success" && transitionResult.data?.transitions.every(row => row.transition?.learnerId === learnerId)) {
      setTransitions(transitionResult.data.transitions);
      setTransitionsError(null);
    } else {
      setTransitions(null);
      setTransitionsError(transitionResult.status === "success" ? "FORBIDDEN" : continuityErrorCode(transitionResult.error) ?? "CONTINUITY_UNAVAILABLE");
    }
    setLoading(false);
  }, [learnerId]);

  React.useEffect(() => { void reload(); return () => { latestRead.current++; }; }, [reload]);

  if (loading) return <ContinuityPage title={t("overview.title")}><StatusCard title={t("states.loading")} /></ContinuityPage>;
  if (links === null && transitions === null) {
    const code = linksError ?? transitionsError;
    const status = statusForError(code);
    return <ContinuityPage title={t("overview.title")}><StatusCard title={t(`states.${status}`)} body={status === "forbidden" ? undefined : t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} /></ContinuityPage>;
  }

  const activeLinks = (links ?? []).filter((link) => link.status === "active");
  const inFlight = (transitions ?? []).find(({ transition }) => IN_FLIGHT_STATUSES.has(transition.status));
  const partial = linksError !== null || transitionsError !== null;

  return (
    <ContinuityPage title={t("overview.title")} description={t("overview.intro")}>
      {partial ? <StatusCard title={t("states.partial")} body={t("states.partialBody")} /> : null}

      {inFlight ? (
        <section className="rounded-panel border border-default border-s-4 border-s-action bg-surface p-5">
          <h2 className="font-heading text-lg font-bold text-ink">{t("overview.inFlight")}</h2>
          <p className="mt-1 text-sm text-muted">{kindTitle(t, inFlight.transition.kind)} - {t(`statuses.${inFlight.transition.status}`)}</p>
          <Link className="mt-3 inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlight.transition.id)}`}>
            {t("actions.openTransition")}
          </Link>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.links")}</h2>
        {linksError ? (
          <StatusCard title={t(`states.${statusForError(linksError)}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} />
        ) : activeLinks.length === 0 ? (
          <StatusCard title={t("states.empty")} body={t("overview.noLinks")} />
        ) : activeLinks.map((link) => (
          <article key={link.id} className="rounded-panel border border-ws-border bg-ws-panel p-4">
            <h3 className="font-bold text-ink">{t("overview.activeLink")}</h3>
            <p className="mt-1 text-sm text-muted">{t("overview.scope")}: {(link.scope ?? []).map((scope) => t(`scopes.${scope}`, { defaultValue: t("other") })).join(", ") || t("overview.noScopes")}</p>
          </article>
        ))}
      </section>

      {!inFlight && !transitionsError && <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.start")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["family_to_school_link", "school_programme_exit", "school_change", "payer_change"] as const).map((kind) => {
            const available = kind !== "school_programme_exit" || activeLinks.length > 0;
            return (
              <article key={kind} className="flex min-w-0 flex-col items-start rounded-panel border border-ws-border bg-ws-panel p-5">
                <div className="flex items-center gap-3"><KindIcon kind={kind} /><h3 className="font-heading text-base font-bold text-ink">{kindTitle(t, kind)}</h3></div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{kindDescription(t, kind)}</p>
                {available ? (
                  <Link aria-label={`${t("actions.start")} · ${kindTitle(t, kind)}`} className="mt-auto inline-flex min-h-11 items-center gap-2 pt-2 font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/new?kind=${kind}`}>
                    {t("actions.start")} <ArrowRight className="size-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                ) : (
                  <p className="mt-3 text-sm font-semibold text-muted">{t(linksError ? "states.unavailable" : "overview.noActiveLink")}</p>
                )}
              </article>
            );
          })}
        </div>
      </section>}

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.history")}</h2>
        {transitionsError ? (
          <StatusCard title={t(`states.${statusForError(transitionsError)}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} />
        ) : transitions?.length ? transitions.map(({ transition }) => (
          <Link key={transition.id} href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(transition.id)}`} className="block rounded-panel border border-ws-border bg-ws-panel p-4 hover:bg-surface">
            <span className="font-bold text-ink">{kindTitle(t, transition.kind)}</span>
            <span className="ms-2 text-sm text-muted">{t(`statuses.${transition.status}`)}</span>
          </Link>
        )) : (
          <StatusCard title={t("states.empty")} body={t("overview.noHistory")} />
        )}
      </section>

      {!partial && activeLinks.length + (transitions?.length ?? 0) > 0 ? <p className="text-xs text-muted">{t("states.success")}</p> : null}
    </ContinuityPage>
  );
}

/**
 * B16 — destination search + selection for family_to_school_link /
 * school_change. Typed states: idle (query too short), loading, empty, error
 * (retryable), forbidden, unavailable (the service refused / is unreachable —
 * the only state that renders the honest "cannot start here" copy), success.
 */
export function DestinationPicker({
  learnerId,
  kind,
  selection,
  onSelect,
  searchDelayMs = DESTINATION_SEARCH_DELAY_MS,
}: {
  learnerId: string;
  kind: DestinationLookupKind;
  selection: DestinationSelection | null;
  onSelect: (selection: DestinationSelection | null) => void;
  searchDelayMs?: number;
}) {
  const t = useTranslations("continuity");
  const [query, setQuery] = React.useState("");
  const [state, setState] = React.useState<DestinationSearchState>({ kind: "idle" });
  const [attempt, setAttempt] = React.useState(0);
  const seq = React.useRef(0);
  const [activeOption, setActiveOption] = React.useState(0);
  const searchField = React.useRef<HTMLInputElement>(null);
  const selectedHeading = React.useRef<HTMLHeadingElement>(null);
  const moved = React.useRef(false);
  const hasSelection = selection !== null;
  React.useEffect(() => {
    if (moved.current) (hasSelection ? selectedHeading.current : searchField.current)?.focus();
  }, [hasSelection]);

  React.useEffect(() => {
    const mine = seq.current + 1;
    seq.current = mine;
    setActiveOption(0);
    const q = query.trim();
    if (q.length < DESTINATION_QUERY_MIN) {
      setState({ kind: "idle" });
      return;
    }
    setState({ kind: "loading" });
    const timer = setTimeout(() => {
      void api.searchContinuityDestinations({ learnerId, q, kind }).then((result) => {
        if (mine !== seq.current) return;
        setState(destinationSearchStateFromResult(q, result));
      });
    }, searchDelayMs);
    return () => { clearTimeout(timer); seq.current++; };
  }, [query, learnerId, kind, attempt, searchDelayMs]);

  const loadMore = async () => {
    if (state.kind !== "success" || !state.nextCursor) return;
    const current = state;
    const mine = seq.current + 1;
    seq.current = mine;
    const result = await api.searchContinuityDestinations({ learnerId, q: current.query, kind, cursor: current.nextCursor });
    if (mine !== seq.current) return;
    const next = destinationSearchStateFromResult(current.query, result);
    if (next.kind === "success") {
      setState({ ...next, destinations: [...current.destinations, ...next.destinations] });
    } else if (next.kind !== "empty") {
      setState(next);
    } else {
      setState({ ...current, hasMore: false, nextCursor: null });
    }
  };

  const choose = (destination: ContinuityDestination) => {
    moved.current = true;
    seq.current++;
    const onlySchool = destination.schools.length === 1 ? destination.schools[0] : null;
    onSelect({
      tenantId: destination.tenantId,
      tenantName: destination.name,
      current: destination.current,
      schoolId: onlySchool?.id ?? null,
      schoolName: onlySchool?.name ?? null,
    });
  };

  const selectedDestination = selection && state.kind === "success"
    ? state.destinations.find((d) => d.tenantId === selection.tenantId) ?? null
    : null;

  if (selection) {
    const schools = selectedDestination?.schools ?? [];
    const needsSchool = kind === "school_change" && selection.current && !selection.schoolId;
    return (
      <section className="rounded-panel border border-ws-border bg-ws-panel p-4" aria-label={t("destinations.heading")}>
        <h2 tabIndex={-1} ref={selectedHeading} className="font-bold text-ink">{t("destinations.selected")}</h2>
        <p className="mt-1 text-sm text-ink">
          {selection.tenantName}
          {selection.current ? <span className="ms-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted">{t("destinations.current")}</span> : null}
        </p>
        {schools.length > 0 ? (
          <label className="mt-3 block text-sm font-bold text-ink">
            {t("destinations.schoolChoice")}
            <select
              value={selection.schoolId ?? ""}
              onChange={(event) => {
                const school = schools.find((s) => s.id === event.target.value) ?? null;
                onSelect({ ...selection, schoolId: school?.id ?? null, schoolName: school?.name ?? null });
              }}
              className="mt-2 min-h-11 w-full rounded-xl border border-default bg-card px-3 font-normal"
            >
              <option value="">{t("destinations.anySchool")}</option>
              {schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}{school.city || school.state ? ` — ${[school.city, school.state].filter(Boolean).join(", ")}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : selection.schoolName ? <p className="mt-1 text-sm text-muted">{selection.schoolName}</p> : null}
        {needsSchool ? <p className="mt-2 text-sm font-semibold text-amber-800" role="alert">{t("destinations.schoolRequired")}</p> : null}
        <p className="mt-3 text-sm text-muted">{t("destinations.inboxNote")}</p>
        <div className="mt-3">
          <ActionButton tone="secondary" onClick={() => onSelect(null)}>{t("destinations.change")}</ActionButton>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-panel border border-ws-border bg-ws-panel p-4" aria-label={t("destinations.heading")}>
      <h2 className="font-bold text-ink">{t("destinations.heading")}</h2>
      <label className="mt-2 block text-sm font-bold text-ink">
        {t("destinations.searchLabel")}
        <input
          type="search"
          ref={searchField}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("destinations.searchPlaceholder")}
          autoComplete="off"
          className="mt-2 min-h-11 w-full rounded-xl border border-default bg-card px-3 font-normal"
        />
      </label>
      <div className="mt-3" aria-live="polite">
        {state.kind === "idle" ? <p className="text-sm text-muted">{t("destinations.idle")}</p> : null}
        {state.kind === "loading" ? <p className="text-sm text-muted" role="status">{t("destinations.loading")}</p> : null}
        {state.kind === "empty" ? <p className="text-sm text-muted" role="status">{t("destinations.empty")}</p> : null}
        {state.kind === "forbidden" ? <p className="text-sm font-semibold text-muted" role="alert">{t("destinations.forbidden")}</p> : null}
        {state.kind === "error" ? (
          <div role="alert">
            <p className="text-sm font-semibold text-red-800">{t("destinations.error")}</p>
            <div className="mt-2"><ActionButton tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{t("destinations.retry")}</ActionButton></div>
          </div>
        ) : null}
        {state.kind === "unavailable" ? (
          <StatusCard title={t("states.unavailable")} body={t("destinations.unavailable")} action={<ActionButton tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{t("destinations.retry")}</ActionButton>} />
        ) : null}
        {state.kind === "success" ? (
          <div className="space-y-2">
          <ul className="space-y-2" role="listbox" aria-label={t("destinations.heading")} onKeyDown={(event) => {
            const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
            const currentIndex = options.indexOf(event.target as HTMLButtonElement);
            if (currentIndex < 0) return;
            const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
              : event.key === "ArrowDown" ? Math.min(options.length - 1, currentIndex + 1)
              : event.key === "ArrowUp" ? Math.max(0, currentIndex - 1) : null;
            if (next !== null) { event.preventDefault(); setActiveOption(next); options[next]?.focus(); }
          }}>
            {state.destinations.map((destination, index) => (
              <li key={destination.tenantId} role="none">
                <button
                  type="button"
                  role="option"
                  tabIndex={index === activeOption ? 0 : -1}
                  onFocus={() => setActiveOption(index)}
                  aria-selected={false}
                  onClick={() => choose(destination)}
                  className="flex min-h-11 w-full flex-col items-start rounded-xl border border-default bg-surface px-3 py-2 text-start hover:bg-card"
                >
                  <span className="font-semibold text-ink">{destination.name}</span>
                  <span className="text-xs text-muted">
                    {destination.kind === "district" ? t("destinations.kindDistrict") : t("destinations.kindSchool")}
                    {destination.current ? ` · ${t("destinations.current")}` : ""}
                    {destination.schools.length > 0 ? ` · ${destination.schools.map((school) => school.name).join(", ")}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {state.hasMore ? <ActionButton tone="secondary" onClick={() => void loadMore()}>{t("destinations.more")}</ActionButton> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ParentContinuityDraftView(props: { learnerId: string; kind: string | null; searchDelayMs?: number }) {
  return <Draft key={JSON.stringify([props.learnerId, props.kind])} {...props} />;
}
function Draft({ learnerId, kind, searchDelayMs }: { learnerId: string; kind: string | null; searchDelayMs?: number }) {
  const t = useTranslations("continuity");
  const router = useRouter();
  const [activeLinks, setActiveLinks] = React.useState<LearnerRecordLink[] | null>(null);
  const [selectedTenantId, setSelectedTenantId] = React.useState("");
  const [linksError, setLinksError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [inFlightId, setInFlightId] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [destination, setDestination] = React.useState<DestinationSelection | null>(null);
  const [scope, setScope] = React.useState<LearnerRecordLinkScope[]>([...DEFAULT_LINK_SCOPE]);
  const attempt = React.useRef<{ signature: string; key: string } | null>(null);
  const mounted = React.useRef(false);
  const writing = React.useRef(false);
  const [linkAttempt, setLinkAttempt] = React.useState(0);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const destinationKind = kind === "family_to_school_link" || kind === "school_change" ? (kind as DestinationLookupKind) : null;
  const supportedKind = kind === "school_programme_exit" || kind === "payer_change" || destinationKind !== null;

  React.useEffect(() => {
    if (kind !== "school_programme_exit") {
      setLoaded(true);
      return;
    }
    let current = true;
    setLoaded(false);
    setLinksError(null);
    void api.listContinuityLinks(learnerId).then((result) => {
      if (!current) return;
      if (result.status === "success" && result.data?.every(link => link.learnerId === learnerId)) {
        const active = result.data.filter((link) => link.status === "active");
        setActiveLinks(active);
        setSelectedTenantId(active.length === 1 ? active[0].linkedTenantId : "");
      } else {
        setActiveLinks(null);
        setSelectedTenantId("");
        setLinksError(result.status === "success" ? "FORBIDDEN" : continuityErrorCode(result.error) ?? "CONTINUITY_UNAVAILABLE");
      }
      setLoaded(true);
    });
    return () => { current = false; };
  }, [kind, learnerId, linkAttempt]);

  const toggleScope = (value: LearnerRecordLinkScope) => {
    setScope((current) => (current.includes(value) ? current.filter((s) => s !== value) : [...current, value]));
  };

  const create = async () => {
    if (!supportedKind || writing.current || busy || (kind === "school_programme_exit" && !selectedTenantId)) return;
    if (destinationKind && !destinationSelectionComplete(destinationKind, destination)) {
      setErrorCode("DESTINATION_REQUIRED");
      return;
    }
    writing.current = true;
    setBusy(true);
    setErrorCode(null);
    setInFlightId(null);
    const input: Omit<CreateContinuityTransitionInput, "idempotencyKey"> = kind === "school_programme_exit"
      ? {
          kind: "school_programme_exit" as const,
          learnerId,
          ...(selectedTenantId ? { destinationTenantId: selectedTenantId } : {}),
          request: {},
        }
      : kind === "payer_change"
        ? {
              kind: "payer_change" as const,
            learnerId,
            request: { toProviderOwnership: "aivo:household" },
          }
        : {
              kind: destinationKind as DestinationLookupKind,
            learnerId,
            destinationTenantId: destination!.tenantId,
            ...(destination!.schoolId ? { destinationSchoolId: destination!.schoolId } : {}),
            request: destinationKind === "school_change"
              ? { ...(destination!.schoolId ? { toSchoolId: destination!.schoolId } : {}), scope }
              : { scope },
          };
    const signature = JSON.stringify([input.kind, input.learnerId, input.destinationTenantId, input.destinationSchoolId,
      destinationKind ? [...scope].sort() : input.request]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    const result = await api.createContinuityTransition({ ...input, idempotencyKey: attempt.current.key });
    if (!mounted.current) return;
    if (result.status === "success" && result.data) {
      const created = result.data.transition;
      if (destinationKind) {
        // The destination's admins see the request in their inbox once it is
        // previewed, so compute the preview now; a failure here is not a
        // failure of the draft — the detail page offers the same action.
        await api.previewContinuityTransition(created.id, created.version);
      }
      if (!mounted.current) return;
      router.push(`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(created.id)}`);
      // Keep the submit locked until navigation completes.
      return;
    }
    const code = continuityErrorCode(result.error);
    setErrorCode(code ?? result.error?.code ?? "CONTINUITY_UNAVAILABLE");
    if (code === "TRANSITION_IN_FLIGHT") {
      const list = await api.listContinuityTransitions(learnerId);
      if (list.status === "success" && list.data) {
        const row = list.data.transitions.find(({ transition }) => transition.learnerId === learnerId && IN_FLIGHT_STATUSES.has(transition.status));
        if (row) setInFlightId(row.transition.id);
      }
    }
    writing.current = false;
    setBusy(false);
  };

  const title = supportedKind ? kindTitle(t, kind as LearnerContinuityTransitionKind) : t("overview.start");
  const back = <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={overviewUrl(learnerId)}>{t("actions.backToOverview")}</Link>;
  if (!supportedKind || !loaded || linksError || kind === "school_programme_exit" && !activeLinks?.length) {
    const status = !supportedKind ? "unavailable" : !loaded ? "loading" : linksError ? statusForError(linksError) : "empty";
    return <ContinuityPage title={title} eyebrow={t("overview.title")}>
      <StatusCard title={t(`states.${status}`)} body={!supportedKind ? t("draft.unknownKind") : status === "empty" ? t("overview.noActiveLink") : undefined}
        action={linksError ? <ActionButton tone="secondary" onClick={() => setLinkAttempt(n => n + 1)}>{t("actions.reload")}</ActionButton> : undefined} />
      {back}
    </ContinuityPage>;
  }

  const createDisabled =
    busy ||
    (kind === "school_programme_exit" && !selectedTenantId) ||
    (destinationKind !== null && (!destinationSelectionComplete(destinationKind, destination) || scope.length === 0));

  return (
    <ContinuityPage title={title} description={kindDescription(t, kind as LearnerContinuityTransitionKind)} eyebrow={t("overview.title")}>
      <fieldset aria-label={title} disabled={busy} className="min-w-0 space-y-5">
      {destinationKind ? (
        <>
          <DestinationPicker learnerId={learnerId} kind={destinationKind} selection={destination} onSelect={setDestination} searchDelayMs={searchDelayMs} />
          <fieldset className="rounded-panel border border-ws-border bg-ws-panel p-4">
            <legend className="px-1 font-bold text-ink">{t("draft.scopeHeading")}</legend>
            <p className="text-sm text-muted">{t("draft.scopeHelp")}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {LINKABLE_CONTINUITY_SCOPES.map((value) => (
                <label key={value} className="flex min-h-11 items-center gap-3 rounded-xl border border-default bg-surface px-3 text-sm text-ink">
                  <input type="checkbox" checked={scope.includes(value)} onChange={() => toggleScope(value)} className="h-4 w-4" />
                  {t(`scopes.${value}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      ) : kind === "school_programme_exit" ? (
        <label className="block text-sm font-bold text-ink">
          {t("draft.activeLink")}
          <select value={selectedTenantId} onChange={(event) => setSelectedTenantId(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-default bg-card px-3 font-normal">
            {activeLinks?.length !== 1 ? <option value="">{t("draft.chooseLink")}</option> : null}
            {activeLinks?.map((link, index) => <option value={link.linkedTenantId} key={link.id}>{t("draft.activeLinkChoice", { number: index + 1 })}</option>)}
          </select>
        </label>
      ) : (
        <section className="rounded-panel border border-ws-border bg-ws-panel p-4">
          <h2 className="font-bold text-ink">{t("headings.paymentResponsibility")}</h2>
          <p className="mt-1 text-sm text-muted">{t("draft.householdTarget")}</p>
          <p className="mt-2 font-semibold text-ink">{t("draft.householdPayer")}</p>
          <p className="mt-2 text-sm text-muted">{t("draft.sponsorUnavailable")}</p>
        </section>
      )}
      </fieldset>
      {errorCode ? (
        <StatusCard
          title={errorCode === "DESTINATION_REQUIRED" ? t("destinations.required") : formatError(t, errorCode as ContinuityErrorCode)}
          body={errorCode === "STALE_PREVIEW" || errorCode === "STALE_VERSION" ? t("actions.reloadLatest") : undefined}
          action={inFlightId ? <Link className="font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlightId)}`}>{t("actions.openTransition")}</Link> : null}
        />
      ) : null}
      <div className="flex flex-wrap gap-3">
        <ActionButton onClick={() => void create()} disabled={createDisabled}>
          {busy ? t("states.pending") : t("actions.createDraft")}
        </ActionButton>
        <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>
      </div>
    </ContinuityPage>
  );
}

function previewLabel(t: ReturnType<typeof useTranslations>, value: string): string {
  const known: Record<string, string> = {
    profile_basics: "scopes.profile_basics",
    progress_summary: "scopes.progress_summary",
    mastery_estimates: "scopes.mastery_estimates",
    accommodations_active: "scopes.accommodations_active",
    assessment_history: "scopes.assessment_history",
    iep_documents: "scopes.iep_documents",
    conversations: "scopes.conversations",
    evidence_compatibility: "previewItems.evidenceCompatibility",
    account_management: "previewItems.accountManagement",
    candidate: "previewItems.candidate",
    guardian_verification: "previewItems.guardianVerification",
    link: "previewItems.link",
    plan_assignment: "previewItems.planAssignment",
    second_guardian: "previewItems.secondGuardian",
    reassessment_routing: "previewItems.reassessment",
    external_school: "previewItems.affiliation",
    affiliation: "previewItems.affiliation",
    payer: "previewItems.payer",
    records: "previewItems.records",
    reassessment: "previewItems.reassessment",
    school_affiliation: "previewItems.affiliation",
  };
  return t(value.startsWith("staff:") ? "previewItems.staff" : known[value] ?? "other");
}

const RECEIPT_SUBJECTS: Record<string, string> = {
  record_link_created: "previewItems.link", record_link_ended: "previewItems.link",
  access_grant_created: "headings.sharingPermission", access_grant_revoked: "headings.sharingPermission",
  realtime_reauthorized: "headings.sharingPermission", affiliation_updated: "previewItems.affiliation",
  reassessment_routed: "previewItems.reassessment", plan_assignment_transitioned: "previewItems.planAssignment",
  duplicate_linked: "previewItems.candidate", manager_recovered: "previewItems.accountManagement",
};
function ReceiptList({ receipts, t }: { receipts: ContinuityReceipt[]; t: ReturnType<typeof useTranslations> }) {
  if (!receipts.length) return null;
  return (
    <section className="space-y-3" aria-label={t("detail.receipts")}>
      <h2 className="font-heading text-lg font-bold text-ink">{t("detail.receipts")}</h2>
      {receipts.map((receipt) => {
        const detailStatus = typeof receipt.detail?.status === "string" ? receipt.detail.status : null;
        const unavailableAffiliation = detailStatus === "unavailable" && receipt.effectKind === "affiliation_updated";
        return (
          <article key={receipt.id} className="rounded-panel border border-ws-border bg-ws-panel p-4">
            <p className="font-semibold text-ink">{t(RECEIPT_SUBJECTS[receipt.effectKind] ?? "other")}</p>
            <p className="mt-1 text-sm text-muted">{t("detail.outcome")}: {t(`receiptOutcomes.${receipt.outcome}`)}</p>
            {detailStatus ? <p className="mt-1 text-sm text-muted">{t("detail.externalStatus")}: {detailStatus === "unavailable" ? t("externalUnavailable") : detailStatus === "failed" ? t("receiptOutcomes.failed") : t("other")}</p> : null}
            {receipt.outcome === "not_compensable" ? <p className="mt-1 text-sm font-bold text-amber-800">{t("errors.notCompensable")}</p> : null}
            {unavailableAffiliation ? <p className="mt-2 text-sm text-muted">{t("detail.affiliationUnchanged")}</p> : null}
          </article>
        );
      })}
    </section>
  );
}

export function ParentContinuityDetailView({ learnerId, transitionId }: { learnerId: string; transitionId: string }) {
  return <Detail key={JSON.stringify([learnerId, transitionId])} learnerId={learnerId} transitionId={transitionId} />;
}
function Detail({ learnerId, transitionId }: { learnerId: string; transitionId: string }) {
  const t = useTranslations("continuity");
  const [envelope, setEnvelope] = React.useState<ContinuityEnvelope | null>(null);
  const [readStatus, setReadStatus] = React.useState<"loading" | "success" | "forbidden" | "empty" | "unavailable">("loading");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const generation = React.useRef(0);
  const submitting = React.useRef(false);

  const readLatest = React.useCallback(async () => {
    const read = generation.current + 1;
    generation.current = read;
    setReadStatus("loading");
    setEnvelope(null);
    const result = await api.getContinuityTransition(transitionId);
    if (read !== generation.current) return null;
    if (result.status === "success" && result.data && isScoped(result.data, learnerId, transitionId)) {
      setEnvelope(result.data);
      setReadStatus("success");
      return result.data;
    }
    setReadStatus(result.status === "success" ? "forbidden" : statusForError(continuityErrorCode(result.error)));
    setActionError(continuityErrorCode(result.error));
    return null;
  }, [learnerId, transitionId]);

  React.useEffect(() => { void readLatest(); return () => { generation.current++; }; }, [readLatest]);

  const current = envelope?.transition;
  React.useEffect(() => {
    if (!envelope || envelope.transition.status !== "committing") return;
    let active = true;
    void pollContinuityUntilTerminal(transitionId, envelope, api.getContinuityTransition, undefined, () => active).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data) {
        setEnvelope(result.data);
        setReadStatus("success");
      } else {
        setActionError(continuityErrorCode(result.error));
        setEnvelope(null);
        setReadStatus(statusForError(continuityErrorCode(result.error)));
      }
    });
    return () => { active = false; };
  }, [envelope, transitionId]);

  const applyEnvelope = (result: Result<ContinuityEnvelope>) => {
    if (result.status === "success" && result.data && isScoped(result.data, learnerId, transitionId)) {
      setEnvelope(result.data);
      setReadStatus("success");
      setActionError(null);
    } else {
      const code = result.status === "success" ? "FORBIDDEN" : continuityErrorCode(result.error);
      const status = statusForError(code);
      if (status === "forbidden" || status === "empty") {
        setEnvelope(null);
        setReadStatus(status);
      }
      setActionError(code ?? "CONTINUITY_UNAVAILABLE");
    }
  };

  const perform = async (action: "preview" | "approve" | "reject" | "commit" | "cancel" | "compensate") => {
    if (!current || submitting.current || busy || actionError === "STALE_VERSION" || actionError === "STALE_PREVIEW") return;
    if ((action === "approve" || action === "reject") && !canDecide) return;
    if (action === "commit" && !canCommit) return;
    submitting.current = true;
    const read = generation.current;
    setBusy(true);
    setActionError(null);
    let result: Result<ContinuityEnvelope>;
    if (action === "preview") {
      result = await api.previewContinuityTransition(transitionId, current.version);
    } else if (action === "approve" || action === "reject") {
      result = await api.decideContinuityTransition(transitionId, {
        expectedVersion: current.version,
        party: "source_guardian",
        decision: action,
        previewVersion: current.previewVersion,
        verification: { method: "jwt" },
      });
    } else if (action === "commit") {
      result = await api.commitContinuityTransition(transitionId, current.version);
    } else if (action === "cancel") {
      result = await api.cancelContinuityTransition(transitionId, current.version, reason.trim());
    } else {
      result = await api.compensateContinuityTransition(transitionId, current.version, reason.trim());
    }
    if (read !== generation.current) return;
    submitting.current = false;
    applyEnvelope(result);
    setBusy(false);
  };

  if (!envelope || readStatus !== "success") return <ContinuityPage title={t("detail.title")} eyebrow={t("overview.title")}>
    <StatusCard title={t(`states.${readStatus}`)} body={readStatus === "unavailable" ? t("states.readUnavailable") : undefined}
      action={readStatus !== "loading" ? <ActionButton tone="secondary" onClick={() => void readLatest()}>{t("actions.reload")}</ActionButton> : undefined} />
    <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={overviewUrl(learnerId)}>{t("actions.backToOverview")}</Link>
  </ContinuityPage>;
  const transition = envelope.transition;
  const transitionStatus = transition.status;
  const preview = transition.preview;
  const hasPreview = transition.previewVersion > 0 && !!preview && [
    preview.willLink, preview.willTransfer, preview.staysPrivate, preview.requiresReview, preview.unavailable,
    preview.evidence?.compatible, preview.evidence?.incompatible, preview.evidence?.stale, preview.irreversibleExternal,
  ].every(value => Array.isArray(value) && value.every(item => typeof item === "string"))
    && typeof preview.reassessmentRouted === "boolean";
  const canGeneratePreview = ["drafted", "previewed", "awaiting_decisions"].includes(transition.status);
  const stale = actionError === "STALE_VERSION" || actionError === "STALE_PREVIEW";
  const kind = transition.kind;
  const affectsSchoolContinuity = ["family_to_school_link", "school_programme_exit", "school_change"].includes(kind);
  const affectsLearning = affectsSchoolContinuity;
  const affectsSharing = affectsSchoolContinuity;
  const affectsPayment = kind === "payer_change";
  const cancellable = ["drafted", "previewed", "awaiting_decisions", "authorized", "failed"].includes(transition.status);
  const outstandingGuardian = transition.requiredDecisions?.some(({ party, alternatives, satisfiedBy }) =>
    !satisfiedBy && (party === "source_guardian" || alternatives?.includes("source_guardian")));
  const alreadyDecided = envelope.decisions?.some(decision =>
    decision.party === "source_guardian" && decision.previewVersion === transition.previewVersion);
  const canDecide = outstandingGuardian && !alreadyDecided && hasPreview && ["previewed", "awaiting_decisions"].includes(transition.status);
  const canCommit = hasPreview && ["authorized", "failed"].includes(transition.status);
  const canCompensate = transition.status === "committed";

  return (
    <ContinuityPage title={t("detail.title")} description={kindTitle(t, kind)} eyebrow={t("overview.title")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-pill bg-surface px-3 py-1 text-sm font-bold text-ink"><ShieldCheck className="size-4" aria-hidden="true" />{t(`statuses.${transition.status}`)}</span>
        <span className="text-sm text-muted">{t("detail.version")}: {transition.version}</span>
      </div>
      {actionError ? (
        <StatusCard
          title={formatError(t, actionError)}
          body={actionError === "STALE_PREVIEW" || actionError === "STALE_VERSION" ? t("detail.staleBody") : undefined}
          action={actionError === "STALE_PREVIEW" || actionError === "STALE_VERSION" ? <ActionButton tone="secondary" onClick={() => { setActionError(null); void readLatest(); }}>{t("actions.reloadLatest")}</ActionButton> : undefined}
        />
      ) : null}

      <section className={`grid gap-3 ${affectsLearning && affectsSharing ? "sm:grid-cols-2" : ""}`} aria-label={t("detail.effects")}>
        {affectsLearning ? <article className="rounded-panel border border-ws-border bg-ws-panel p-4"><h2 className="font-bold text-ink">{t("headings.learningRecords")}</h2><p className="mt-1 text-sm text-muted">{learningEffect(t, kind)}</p></article> : null}
        {affectsSharing ? <article className="rounded-panel border border-ws-border bg-ws-panel p-4"><h2 className="font-bold text-ink">{t("headings.sharingPermission")}</h2><p className="mt-1 text-sm text-muted">{sharingEffect(t, kind)}</p></article> : null}
        {affectsPayment ? <article className="rounded-panel border border-ws-border bg-ws-panel p-4"><h2 className="font-bold text-ink">{t("headings.paymentResponsibility")}</h2><p className="mt-1 text-sm text-muted">{t("effects.payer_change.payment")}</p><p className="mt-1 text-sm text-muted">{t("effects.payer_change.unchanged")}</p></article> : null}
      </section>

      <section className="space-y-3" aria-label={t("detail.preview")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-bold text-ink">{t("detail.preview")}</h2>
          {hasPreview ? <p className="text-sm text-muted">{t("detail.previewVersion")}: {transition.previewVersion}</p> : null}
        </div>
        {!hasPreview ? (
          canGeneratePreview ? <p className="rounded-panel border border-ws-border bg-ws-panel p-4 text-sm text-muted">{t("detail.previewPending")}</p> :
          <StatusCard title={t("states.unavailable")} body={t("states.readUnavailable")} action={<ActionButton tone="secondary" onClick={() => void readLatest()}>{t("actions.reloadLatest")}</ActionButton>} />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">{([
              ["shared", [...(preview?.willLink ?? []), ...(preview?.willTransfer ?? [])]],
              ["private", preview?.staysPrivate ?? []],
              ["review", preview?.requiresReview ?? []],
              ["unavailable", preview?.unavailable ?? []],
            ] as const).map(([section, items]) => (
              <section key={section} className="rounded-panel border border-ws-border bg-ws-panel p-4">
                <h3 className="font-bold text-ink">{t(`previewSections.${section}`)}</h3>
                {items.length ? <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted">{items.map((item, index) => <li key={`${item}-${index}`}>{previewLabel(t, item)}</li>)}</ul> : <p className="mt-2 text-sm text-muted">{t("detail.none")}</p>}
              </section>
            ))}</div>
            <div className="rounded-panel border border-ws-border bg-ws-panel p-4">
              <h3 className="font-bold text-ink">{t("detail.evidence")}</h3>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="font-semibold text-ink">{t("evidence.compatible")}</dt><dd className="text-muted">{(preview?.evidence?.compatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
                <div><dt className="font-semibold text-ink">{t("evidence.incompatible")}</dt><dd className="text-muted">{(preview?.evidence?.incompatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
                <div><dt className="font-semibold text-ink">{t("evidence.stale")}</dt><dd className="text-muted">{(preview?.evidence?.stale ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
              </dl>
              <p className="mt-3 text-sm text-muted">{t("detail.reassessment")}: {preview?.reassessmentRouted ? t("detail.yes") : t("detail.no")}</p>
              {(preview?.irreversibleExternal?.length ?? 0) > 0 ? <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{t("detail.irreversibleWarning", { count: preview?.irreversibleExternal?.length ?? 0 })}</p> : null}
            </div>
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        {!hasPreview && canGeneratePreview ? <ActionButton onClick={() => void perform("preview")} disabled={busy || stale}>{t("actions.preview")}</ActionButton> : null}
        {canDecide ? <>
          <ActionButton onClick={() => void perform("approve")} disabled={busy || stale}>{t("actions.approve")}</ActionButton>
          <ActionButton onClick={() => void perform("reject")} disabled={busy || stale} tone="secondary">{t("actions.reject")}</ActionButton>
        </> : null}
        {canCommit ? <ActionButton onClick={() => void perform("commit")} disabled={busy || stale}>{busy ? t("states.pending") : t("actions.commit")}</ActionButton> : null}
      </div>

      {busy && transitionStatus !== "committing" ? <p role="status" className="text-sm font-semibold text-muted">{t("states.pending")}</p> : null}
      {cancellable || canCompensate ? (
        <section className="space-y-3 rounded-panel border border-ws-border bg-surface p-4">
          <label className="block text-sm font-semibold text-ink">
            {t("detail.reason")}
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={1000} className="mt-2 w-full rounded-xl border border-default bg-card p-3 font-normal" />
          </label>
          {cancellable ? <ActionButton tone="secondary" disabled={busy || stale || reason.trim().length === 0} onClick={() => void perform("cancel")}>{t("actions.cancel")}</ActionButton> : null}
          {canCompensate ? <ActionButton tone="danger" disabled={busy || stale || reason.trim().length === 0} onClick={() => void perform("compensate")}>{t("actions.compensate")}</ActionButton> : null}
        </section>
      ) : null}

      {transition.status === "committing" ? <StatusCard title={t("states.pending")} body={t("detail.commitPending")} /> : null}
      {transition.status === "failed" ? <StatusCard title={t("states.partial")} body={t("detail.commitFailed")} /> : null}
      {TERMINAL_STATUSES.has(transitionStatus) && transitionStatus !== "failed" ? <StatusCard title={t("states.success")} body={t(`statuses.${transitionStatus}`)} /> : null}

      <ReceiptList receipts={envelope.receipts ?? []} t={t} />
      <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>
    </ContinuityPage>
  );
}
