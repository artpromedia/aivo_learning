import * as React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { ParentPressable as Pressable, StatusPill } from "@mobile/components/mobile-parent";
import { api } from "@mobile/shared";
import {
  CONTINUITY_RECEIPT_OUTCOMES,
  DESTINATION_QUERY_MIN,
  LINKABLE_CONTINUITY_SCOPES,
  destinationSearchStateFromResult,
  destinationSelectionComplete,
  type ContinuityDestination,
  type ContinuityEnvelope,
  type DestinationLookupKind,
  type DestinationSearchState,
  type DestinationSelection,
  type LearnerContinuityTransitionKind,
  type LearnerRecordLink,
  type LearnerRecordLinkScope,
} from "@/lib/contracts/continuity";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { EmptyState, Loading } from "@mobile/components/StateKit";

const KINDS: LearnerContinuityTransitionKind[] = [
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
];
const SCOPE_KEYS = ["profile_basics", "progress_summary", "mastery_estimates", "accommodations_active", "assessment_history", "iep_documents"] as const;
const TRANSITION_STATUSES = new Set(["drafted", "previewed", "awaiting_decisions", "authorized", "committing", "failed"]);
/** The server's default link scope (family-svc DEFAULT_LINK_SCOPE), offered pre-selected. */
const DEFAULT_LINK_SCOPE: readonly LearnerRecordLinkScope[] = ["profile_basics", "progress_summary", "mastery_estimates", "accommodations_active"];
const DESTINATION_SEARCH_DELAY_MS = 250;

function makeIntent(screen: string, path: string, params: Record<string, string>, query: Record<string, string> = {}) {
  return {
    v: 1 as const,
    canonicalPath: path,
    role: "parent" as const,
    screen,
    params,
    query,
    fragment: null,
    subview: null,
    mode: null,
    learnerContext: params.learnerId ?? null,
    parentDestination: "home",
    source: "internal_link" as const,
    receivedAt: new Date().toISOString(),
  };
}

function useLearnerFromIntent(screen: string) {
  return useRouteIntent(screen)?.params.learnerId ?? "";
}

function Heading({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={s.heading}>{children}</Text>;
}

const ADULT = NATIVE_TOKENS.access;

function WorkspaceHeader({ title, body, label }: { title: string; body?: string; label?: string }) {
  return <View style={s.hero}>
    {label ? <Text style={s.eyebrow}>{label}</Text> : null}
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    {body ? <Text style={s.body}>{body}</Text> : null}
  </View>;
}

// A route change unmounts the old workspace before its request can navigate or
// show a receipt in the next learner's workspace.
function useRequestGuard() {
  const live = React.useRef(false);
  const writing = React.useRef(false);
  React.useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  return { live, writing };
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

function errorMessage(t: ReturnType<typeof useTranslations>, code?: string) {
  if (code === "SVC_401" || code === "SVC_403" || code === "FORBIDDEN" || code === "AUTHORITY_REVOKED") return t("states.forbidden");
  if (code === "SVC_404" || code === "NOT_FOUND") return t("states.empty");
  if (code === "STALE_PREVIEW") return t("errors.stalePreview");
  if (code === "STALE_VERSION") return t("errors.staleVersion");
  if (code === "VERIFICATION_REQUIRED") return t("errors.verificationRequired");
  if (code === "SCOPE_NOT_ALLOWED") return t("errors.scopeNotAllowed");
  if (code === "CROSS_TENANT_DENIED") return t("errors.crossTenantDenied");
  if (code === "PARTY_NOT_REQUIRED") return t("errors.partyNotRequired");
  if (code === "DECISION_ALREADY_RECORDED") return t("errors.decisionAlreadyRecorded");
  if (code === "TRANSITION_IN_FLIGHT") return t("errors.inFlight");
  return t("states.unavailable");
}

/** Receipt `detail.status` wire values (services/family-svc continuity effects)
 * → reviewed copy; an unrecognised value renders the unknown label, never the
 * code itself (gate UI-STR-03). */
const EXTERNAL_STATUS_KEYS: Record<string, string> = {
  active: "externalStatuses.active",
  committed: "externalStatuses.committed",
  dismissed: "externalStatuses.dismissed",
  ended: "externalStatuses.ended",
  failed: "externalStatuses.failed",
  linked: "externalStatuses.linked",
  unavailable: "externalUnavailable",
};

function previewLabel(t: ReturnType<typeof useTranslations>, value: string) {
  const keys: Record<string, string> = {
    profile_basics: "scopes.profile_basics",
    progress_summary: "scopes.progress_summary",
    mastery_estimates: "scopes.mastery_estimates",
    accommodations_active: "scopes.accommodations_active",
    assessment_history: "scopes.assessment_history",
    iep_documents: "scopes.iep_documents",
    conversations: "scopes.conversations",
    external_school: "previewItems.affiliation",
    reassessment_routing: "previewItems.reassessment",
    evidence_compatibility: "previewItems.evidenceCompatibility",
    account_management: "previewItems.accountManagement",
    candidate: "previewItems.candidate",
    guardian_verification: "previewItems.guardianVerification",
    link: "previewItems.link",
    record_link_created: "previewItems.link",
    record_link_ended: "previewItems.link",
    plan_assignment: "previewItems.planAssignment",
    plan_assignment_transitioned: "previewItems.planAssignment",
    manager_recovered: "previewItems.accountManagement",
    second_guardian: "previewItems.secondGuardian",
    affiliation: "previewItems.affiliation",
    school_affiliation: "previewItems.affiliation",
    affiliation_updated: "previewItems.affiliation",
    payer: "previewItems.payer",
    records: "previewItems.records",
    reassessment: "previewItems.reassessment",
  };
  return t(value.startsWith("staff:") ? "previewItems.staff" : Object.hasOwn(keys, value) ? keys[value] : "other");
}

function kindTitle(t: ReturnType<typeof useTranslations>, kind: string) {
  return KINDS.includes(kind as LearnerContinuityTransitionKind)
    ? t(`kinds.${kind}.title`)
    : t("other");
}

function inFlightTransitionId(details: Record<string, unknown> | undefined): string | null {
  if (!details) return null;
  for (const value of [details.transitionId, details.inFlightTransitionId]) {
    if (typeof value === "string") return value;
  }
  const transition = details.transition;
  return transition && typeof transition === "object" && typeof (transition as { id?: unknown }).id === "string"
    ? (transition as { id: string }).id
    : null;
}

function Button({ label, onPress, accessibilityLabel, secondary = false, disabled = false }: { label: string; accessibilityLabel?: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, secondary && s.buttonSecondary, disabled && s.disabled]}>
      <Text style={[s.buttonText, secondary && s.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

function BackToContinuity({ learnerId }: { learnerId: string }) {
  const t = useTranslations("continuity");
  const { navigate } = useApp();
  return <Pressable accessibilityRole="link" style={s.backLink} onPress={() => navigate("parent-continuity", {
    detail: { kind: "learner", id: learnerId, title: "" },
    intent: makeIntent("parent-continuity", `/parent/learners/${encodeURIComponent(learnerId)}/continuity`, { learnerId }),
  })}><Text style={s.linkText}>{t("actions.backToOverview")}</Text></Pressable>;
}

export function ParentContinuityOverview() {
  const t = useTranslations("continuity");
  const learnerId = useLearnerFromIntent("parent-continuity");
  if (!learnerId) return <EmptyState title={t("states.unavailable")} body={t("states.readUnavailable")} />;
  return <OverviewWorkspace key={learnerId} learnerId={learnerId} />;
}

function OverviewWorkspace({ learnerId }: { learnerId: string }) {
  const t = useTranslations("continuity");
  const { navigate } = useApp();
  const links = useData(() => api.listContinuityLinks(learnerId), [learnerId], []);
  const transitions = useData(() => api.listContinuityTransitions(learnerId), [learnerId], {
    transitions: [],
    source: { service: "family-svc", contract: "continuity" },
    asOf: "",
  });
  const linkRows = links.status === "success" && Array.isArray(links.data) ? links.data : null;
  const activeLinks = (linkRows ?? []).filter((link: LearnerRecordLink) => link.status === "active" && link.learnerId === learnerId);
  const history = transitions.status === "success" && Array.isArray(transitions.data?.transitions) && transitions.data.transitions.every(({ transition }) => transition?.learnerId === learnerId)
    ? transitions.data.transitions : null;
  const inFlight = history?.find(({ transition }: ContinuityEnvelope) => TRANSITION_STATUSES.has(transition.status));
  const goDraft = (kind: LearnerContinuityTransitionKind) => {
    const path = `/parent/learners/${encodeURIComponent(learnerId)}/continuity/new?kind=${kind}`;
    navigate("parent-continuity-draft", {
      detail: { kind: "learner", id: learnerId, title: "" },
      intent: makeIntent("parent-continuity-draft", path, { learnerId }, { kind }),
    });
  };
  const goDetail = (transitionId: string) => {
    const path = `/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(transitionId)}`;
    navigate("parent-continuity-detail", {
      detail: { kind: "learner", id: learnerId, title: "" },
      intent: makeIntent("parent-continuity-detail", path, { learnerId, transitionId }),
    });
  };

  if (links.status === "loading" || transitions.status === "loading") return <Loading />;
  return (
    <ScrollView contentContainerStyle={s.container}>
      <WorkspaceHeader title={t("overview.title")} body={t("overview.intro")} />
      {(!linkRows || !history) ? <View style={s.banner}><Text accessibilityRole="alert" style={s.error}>{errorMessage(t, links.error?.code ?? transitions.error?.code)}</Text><Button label={t("actions.reload")} onPress={() => { links.reload(); transitions.reload(); }} secondary /></View> : <Text style={s.body}>{t("states.success")}</Text>}
      {inFlight ? <Card><Heading>{t("overview.inFlight")}</Heading><Text style={s.body}>{kindTitle(t, inFlight.transition.kind)} - {t(`statuses.${inFlight.transition.status}`)}</Text><Button label={t("actions.openTransition")} onPress={() => goDetail(inFlight.transition.id)} /></Card> : null}
      {linkRows ? <Card>
        <Heading>{t("overview.links")}</Heading>
        {activeLinks.length === 0 ? <Text style={s.body}>{t("overview.noLinks")}</Text> : activeLinks.map((link) => (
          <View key={link.id} style={s.row}>
            <Text style={s.cardTitle}>{t("overview.activeLink")}</Text>
            <Text style={s.body}>{t("overview.scope")}: {(link.scope ?? []).filter((scope) => (SCOPE_KEYS as readonly string[]).includes(scope)).map((scope) => t(`scopes.${scope}`)).join(", ") || t("overview.noScopes")}</Text>
          </View>
        ))}
      </Card> : null}
      {history && !inFlight ? <Card>
        <Heading>{t("overview.start")}</Heading>
        {KINDS.map((kind) => (
          <View key={kind} style={s.row}>
            <Text style={s.cardTitle}>{t(`kinds.${kind}.title`)}</Text>
            <Text style={s.body}>{t(`kinds.${kind}.description`)}</Text>
            {kind === "school_programme_exit" && activeLinks.length === 0
              ? <Text style={s.body}>{t(linkRows ? "overview.noActiveLink" : "states.readUnavailable")}</Text>
              : <Button label={t("actions.start")} accessibilityLabel={t(`kinds.${kind}.title`)} onPress={() => goDraft(kind)} />}
          </View>
        ))}
      </Card> : null}
      {history ? <Card>
        <Heading>{t("overview.history")}</Heading>
        {history.length === 0 ? <EmptyState title={t("states.empty")} body={t("overview.noHistory")} /> : history.map(({ transition }) => (
          <Pressable key={transition.id} accessibilityRole="button" onPress={() => goDetail(transition.id)} style={s.row}>
            <Text style={s.cardTitle}>{kindTitle(t, transition.kind)}</Text>
            <Text style={s.body}>{t(`statuses.${transition.status}`)}</Text>
          </Pressable>
        ))}
      </Card> : null}
    </ScrollView>
  );
}

/**
 * B16 — destination search + selection (family_to_school_link / school_change).
 * Typed states: idle, loading, empty, error (retryable), forbidden,
 * unavailable (the service refused / is unreachable — the ONLY state that
 * says the request cannot be started here), success.
 */
export function DestinationPicker({
  learnerId,
  kind,
  selection,
  onSelect,
  disabled = false,
  searchDelayMs = DESTINATION_SEARCH_DELAY_MS,
}: {
  learnerId: string;
  kind: DestinationLookupKind;
  selection: DestinationSelection | null;
  onSelect: (selection: DestinationSelection | null) => void;
  disabled?: boolean;
  searchDelayMs?: number;
}) {
  const t = useTranslations("continuity");
  const [searchText, setSearchText] = React.useState("");
  const [state, setState] = React.useState<DestinationSearchState>({ kind: "idle" });
  const [attempt, setAttempt] = React.useState(0);
  const seq = React.useRef(0);
  const paging = React.useRef(false);
  const [loadingMore, setLoadingMore] = React.useState(false);

  React.useEffect(() => {
    const q = searchText.trim();
    const mine = ++seq.current;
    paging.current = false;
    setLoadingMore(false);
    if (q.length < DESTINATION_QUERY_MIN) {
      setState({ kind: "idle" });
      return;
    }
    setState({ kind: "loading" });
    const timer = setTimeout(() => {
      void api.searchContinuityDestinations({ learnerId, q, kind }).then((result) => {
        if (mine !== seq.current) return;
        setState(destinationSearchStateFromResult(q, result));
      }).catch(() => { if (mine === seq.current) setState({ kind: "unavailable", code: "SERVICE_UNREACHABLE" }); });
    }, searchDelayMs);
    return () => { clearTimeout(timer); seq.current = mine + 1; };
  }, [searchText, learnerId, kind, attempt, searchDelayMs]);

  const loadMore = async () => {
    if (disabled || state.kind !== "success" || !state.nextCursor || paging.current) return;
    paging.current = true;
    setLoadingMore(true);
    const mine = seq.current;
    const current = state;
    const result = await api.searchContinuityDestinations({ learnerId, q: current.query, kind, cursor: current.nextCursor })
      .catch(() => ({ status: "error", error: { code: "SERVICE_UNREACHABLE" } }));
    if (mine !== seq.current) return;
    paging.current = false;
    setLoadingMore(false);
    const next = destinationSearchStateFromResult(current.query, result);
    if (next.kind === "success") setState({ ...next, destinations: [...current.destinations, ...next.destinations] });
    else if (next.kind !== "empty") setState(next);
    else setState({ ...current, hasMore: false, nextCursor: null });
  };

  const choose = (destination: ContinuityDestination) => {
    const onlySchool = destination.schools.length === 1 ? destination.schools[0] : null;
    onSelect({
      tenantId: destination.tenantId,
      tenantName: destination.name,
      current: destination.current,
      schoolId: onlySchool?.id ?? null,
      schoolName: onlySchool?.name ?? null,
    });
  };

  if (selection) {
    const chosen = state.kind === "success" ? state.destinations.find((d) => d.tenantId === selection.tenantId) ?? null : null;
    const schools = chosen?.schools ?? [];
    const needsSchool = kind === "school_change" && selection.current && !selection.schoolId;
    return (
      <Card>
        <Heading>{t("destinations.selected")}</Heading>
        <Text style={s.cardTitle}>{selection.tenantName}</Text>
        {selection.current ? <Text style={s.body}>{t("destinations.current")}</Text> : null}
        {schools.length > 0 ? (
          <View style={s.row}>
            <Text style={s.cardTitle}>{t("destinations.schoolChoice")}</Text>
            <Pressable disabled={disabled} accessibilityRole="radio" accessibilityState={{ disabled, checked: !selection.schoolId }} onPress={() => onSelect({ ...selection, schoolId: null, schoolName: null })} style={s.row}>
              <Text style={s.body}>{t("destinations.anySchool")}</Text>
            </Pressable>
            {schools.map((school) => (
              <Pressable key={school.id} disabled={disabled} accessibilityRole="radio" accessibilityState={{ disabled, checked: selection.schoolId === school.id }} onPress={() => onSelect({ ...selection, schoolId: school.id, schoolName: school.name })} style={s.row}>
                <Text style={s.body}>{school.name}{school.city || school.state ? ` — ${[school.city, school.state].filter(Boolean).join(", ")}` : ""}</Text>
              </Pressable>
            ))}
          </View>
        ) : selection.schoolName ? <Text style={s.body}>{selection.schoolName}</Text> : null}
        {needsSchool ? <Text accessibilityRole="alert" style={s.error}>{t("destinations.schoolRequired")}</Text> : null}
        <Text style={s.body}>{t("destinations.inboxNote")}</Text>
        <Button disabled={disabled} label={t("destinations.change")} onPress={() => onSelect(null)} secondary />
      </Card>
    );
  }

  return (
    <Card>
      <Heading>{t("destinations.heading")}</Heading>
      <Text style={s.cardTitle}>{t("destinations.searchLabel")}</Text>
      <TextInput
        editable={!disabled}
        value={searchText}
        onChangeText={setSearchText}
        placeholder={t("destinations.searchPlaceholder")}
        accessibilityLabel={t("destinations.searchLabel")}
        autoCapitalize="words"
        autoCorrect={false}
        style={s.input}
      />
      {state.kind === "idle" ? <Text style={s.body}>{t("destinations.idle")}</Text> : null}
      {state.kind === "loading" ? <Text style={s.body}>{t("destinations.loading")}</Text> : null}
      {state.kind === "empty" ? <Text style={s.body}>{t("destinations.empty")}</Text> : null}
      {state.kind === "forbidden" ? <Text accessibilityRole="alert" style={s.error}>{t("destinations.forbidden")}</Text> : null}
      {state.kind === "error" ? (
        <View style={s.banner}>
          <Text accessibilityRole="alert" style={s.error}>{t("destinations.error")}</Text>
          <Button disabled={disabled} label={t("destinations.retry")} onPress={() => setAttempt((n) => n + 1)} secondary />
        </View>
      ) : null}
      {state.kind === "unavailable" ? (
        <View style={s.banner}>
          <Text style={s.cardTitle}>{t("states.unavailable")}</Text>
          <Text style={s.body}>{t("destinations.unavailable")}</Text>
          <Button disabled={disabled} label={t("destinations.retry")} onPress={() => setAttempt((n) => n + 1)} secondary />
        </View>
      ) : null}
      {state.kind === "success" ? (
        <View accessibilityRole="list">
          {state.destinations.map((destination) => (
            <Pressable key={destination.tenantId} disabled={disabled} accessibilityState={{ disabled }} accessibilityRole="button" onPress={() => choose(destination)} style={s.row}>
              <Text style={s.cardTitle}>{destination.name}</Text>
              <Text style={s.body}>
                {destination.kind === "district" ? t("destinations.kindDistrict") : t("destinations.kindSchool")}
                {destination.current ? ` · ${t("destinations.current")}` : ""}
                {destination.schools.length > 0 ? ` · ${destination.schools.map((school) => school.name).join(", ")}` : ""}
              </Text>
            </Pressable>
          ))}
          {state.hasMore ? <Button label={t("destinations.more")} disabled={disabled || loadingMore} onPress={() => void loadMore()} secondary /> : null}
        </View>
      ) : null}
    </Card>
  );
}

export function ParentContinuityDraft({ searchDelayMs }: { searchDelayMs?: number } = {}) {
  const t = useTranslations("continuity");
  const intent = useRouteIntent("parent-continuity-draft");
  const learnerId = intent?.params.learnerId ?? "";
  const kind = intent?.query.kind as LearnerContinuityTransitionKind | undefined;
  if (!learnerId || !kind || !KINDS.includes(kind)) return <EmptyState title={t("states.unavailable")} body={t(!learnerId ? "states.readUnavailable" : "draft.unknownKind")} />;
  return kind === "school_programme_exit"
    ? <ExitDraft key={learnerId} learnerId={learnerId} />
    : <DraftWorkspace key={JSON.stringify([learnerId, kind])} learnerId={learnerId} kind={kind} searchDelayMs={searchDelayMs} />;
}

function ExitDraft({ learnerId }: { learnerId: string }) {
  const t = useTranslations("continuity");
  const links = useData(() => api.listContinuityLinks(learnerId), [learnerId], []);
  if (links.status === "loading") return <Loading />;
  if (links.status !== "success" || !Array.isArray(links.data)) return <View style={s.banner}>
    <Text accessibilityRole="alert" style={s.error}>{errorMessage(t, links.error?.code)}</Text>
    <Button label={t("actions.reload")} onPress={links.reload} secondary />
  </View>;
  const activeLinks = links.data.filter(link => link.learnerId === learnerId && link.status === "active");
  if (activeLinks.length === 0) return <EmptyState title={t("states.empty")} body={t("overview.noActiveLink")} />;
  return <DraftWorkspace learnerId={learnerId} kind="school_programme_exit" activeLinks={activeLinks} />;
}

function DraftWorkspace({ learnerId, kind, searchDelayMs, activeLinks = [] }: {
  learnerId: string; kind: LearnerContinuityTransitionKind; searchDelayMs?: number; activeLinks?: LearnerRecordLink[];
}) {
  const t = useTranslations("continuity");
  const { live, writing } = useRequestGuard();
  const { navigate } = useApp();
  const [selectedTenant, setSelectedTenant] = React.useState("");
  const [destination, setDestination] = React.useState<DestinationSelection | null>(null);
  const [scope, setScope] = React.useState<LearnerRecordLinkScope[]>([...DEFAULT_LINK_SCOPE]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const retry = React.useRef<{ payload: string; key: string } | null>(null);
  const destinationKind: DestinationLookupKind | null = kind === "family_to_school_link" || kind === "school_change" ? kind : null;

  const toggleScope = (value: LearnerRecordLinkScope) =>
    setScope((current) => (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]));

  const goDetail = (transitionId: string) => {
    const path = `/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(transitionId)}`;
    navigate("parent-continuity-detail", {
      detail: { kind: "learner", id: learnerId, title: "" },
      intent: makeIntent("parent-continuity-detail", path, { learnerId, transitionId }),
    });
  };

  const create = async () => {
    if (writing.current) return;
    const exitTenant = selectedTenant || (activeLinks.length === 1 ? activeLinks[0].linkedTenantId : undefined);
    if (kind === "school_programme_exit" && !activeLinks.some((link) => link.linkedTenantId === exitTenant)) return;
    if (destinationKind && (!scope.length || !destinationSelectionComplete(destinationKind, destination))) {
      setError("DESTINATION_REQUIRED");
      return;
    }
    writing.current = true;
    setPending(true);
    setError(null);
    const payload = destinationKind
        ? {
            learnerId,
            kind: destinationKind,
            destinationTenantId: destination!.tenantId,
            ...(destination!.schoolId ? { destinationSchoolId: destination!.schoolId } : {}),
            request: destinationKind === "school_change"
              ? { ...(destination!.schoolId ? { toSchoolId: destination!.schoolId } : {}), scope }
              : { scope },
          }
        : {
            learnerId,
            kind,
            destinationTenantId: kind === "school_programme_exit" ? exitTenant : undefined,
            request: kind === "school_programme_exit" ? {} : { toProviderOwnership: "aivo:household" },
          };
    // Toggling a scope off and back on does not change the request.
    const signature = JSON.stringify({ ...payload, request: { ...payload.request, ...(destinationKind ? { scope: [...scope].sort() } : {}) } });
    if (retry.current?.payload !== signature) retry.current = { payload: signature, key: `continuity-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    try {
      const result = await api.createContinuityTransition({ ...payload, idempotencyKey: retry.current.key });
      if (!live.current) return;
      if (result.status === "success" && result.data?.transition.learnerId === learnerId && result.data.transition.id && result.data.transition.kind === kind) {
        const created = result.data.transition;
        // Destination admins can review the request once it is previewed; a
        // preview failure is not a draft failure (the detail screen offers it).
        if (destinationKind) await api.previewContinuityTransition(created.id, created.version).catch(() => undefined);
        if (live.current) goDetail(created.id);
      } else {
        setError(result.error?.code ?? "CONTINUITY_UNAVAILABLE");
      }
    } catch {
      if (live.current) setError("CONTINUITY_UNAVAILABLE");
    } finally {
      writing.current = false;
      if (live.current) setPending(false);
    }
  };

  const createDisabled =
    pending ||
    (kind === "school_programme_exit" && activeLinks.length > 1 && !selectedTenant) ||
    (destinationKind !== null && (!destinationSelectionComplete(destinationKind, destination) || scope.length === 0));
  return (
    <ScrollView contentContainerStyle={s.container}>
      <BackToContinuity learnerId={learnerId} />
      <WorkspaceHeader label={t("draft.title")} title={t(`kinds.${kind}.title`)} body={t(`kinds.${kind}.description`)} />
      {destinationKind ? (
        <>
          <DestinationPicker learnerId={learnerId} kind={destinationKind} disabled={pending} selection={destination} onSelect={setDestination} searchDelayMs={searchDelayMs} />
          <Card>
            <Heading>{t("draft.scopeHeading")}</Heading>
            <Text style={s.body}>{t("draft.scopeHelp")}</Text>
            {LINKABLE_CONTINUITY_SCOPES.map((value) => (
              <Pressable key={value} disabled={pending} accessibilityLabel={t(`scopes.${value}`)} accessibilityRole="checkbox" accessibilityState={{ disabled: pending, checked: scope.includes(value) }} onPress={() => toggleScope(value)} style={s.row}>
                <Text style={s.body}>{scope.includes(value) ? "☑ " : "☐ "}{t(`scopes.${value}`)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : kind === "school_programme_exit" ? (
        <Card>
          <Heading>{t("draft.activeLink")}</Heading>
          {activeLinks.length > 1 ? activeLinks.map((link, index) => (
            <Pressable key={link.id} disabled={pending} accessibilityRole="radio" accessibilityState={{ disabled: pending, checked: selectedTenant === link.linkedTenantId }} onPress={() => setSelectedTenant(link.linkedTenantId)} style={s.row}>
              <Text style={s.body}>{t("draft.activeLinkChoice", { number: index + 1 })}</Text>
            </Pressable>
          )) : <Text style={s.body}>{t("draft.activeLinkChoice", { number: 1 })}</Text>}
        </Card>
      ) : (
        <Card><Heading>{t("headings.paymentResponsibility")}</Heading><Text style={s.body}>{t("draft.householdTarget")}</Text><Text style={s.cardTitle}>{t("draft.householdPayer")}</Text><Text style={s.body}>{t("draft.sponsorUnavailable")}</Text></Card>
      )}
      {error ? <Text accessibilityRole="alert" style={s.error}>{error === "DESTINATION_REQUIRED" ? t("destinations.required") : errorMessage(t, error)}</Text> : null}
      <Button label={pending ? t("states.pending") : t("actions.createDraft")} onPress={() => void create()} disabled={createDisabled} />
    </ScrollView>
  );
}

export function ParentContinuityDetail() {
  const t = useTranslations("continuity");
  const intent = useRouteIntent("parent-continuity-detail");
  const transitionId = intent?.params.transitionId ?? "";
  const learnerId = intent?.params.learnerId ?? "";
  if (!learnerId || !transitionId) return <EmptyState title={t("states.unavailable")} body={t("states.readUnavailable")} />;
  return <DetailWorkspace key={JSON.stringify([learnerId, transitionId])} learnerId={learnerId} transitionId={transitionId} />;
}

function DetailWorkspace({ learnerId, transitionId }: { learnerId: string; transitionId: string }) {
  const t = useTranslations("continuity");
  const { navigate } = useApp();
  const { live, writing } = useRequestGuard();
  const transitionResult = useData(() => api.getContinuityTransition(transitionId), [learnerId, transitionId], undefined as never);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [inFlightId, setInFlightId] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const received = transitionResult.data?.transition;
  const transition = transitionResult.status === "success" && received?.id === transitionId && received.learnerId === learnerId ? received : undefined;
  const preview = transition?.preview;
  const previewComplete = Boolean(preview)
    && Array.isArray(preview?.willLink)
    && Array.isArray(preview?.willTransfer)
    && Array.isArray(preview?.staysPrivate)
    && Array.isArray(preview?.requiresReview)
    && Array.isArray(preview?.unavailable)
    && Array.isArray(preview?.evidence?.compatible)
    && Array.isArray(preview?.evidence?.incompatible)
    && Array.isArray(preview?.evidence?.stale)
    && Array.isArray(preview?.irreversibleExternal)
    && typeof preview?.reassessmentRouted === "boolean";

  const stale = error === "STALE_VERSION" || error === "STALE_PREVIEW";
  const needsGuardian = transition?.requiredDecisions?.some(({ party, alternatives, satisfiedBy }) =>
    !satisfiedBy && (party === "source_guardian" || alternatives?.includes("source_guardian")));
  const guardianDecided = transitionResult.data?.decisions?.some((decision) =>
    decision.party === "source_guardian" && decision.previewVersion === transition?.previewVersion);
  const canDecide = needsGuardian && !guardianDecided && previewComplete && (transition?.previewVersion ?? 0) > 0;
  const reloadData = transitionResult.reload;
  const reload = () => { setError(null); setInFlightId(null); reloadData(); };
  React.useEffect(() => {
    if (transition?.status !== "committing") return;
    const timer = setTimeout(reloadData, 800);
    return () => clearTimeout(timer);
  }, [transition, reloadData]);
  const mutate = async (action: "preview" | "approve" | "reject" | "commit" | "cancel" | "compensate") => {
    if (!transition || stale || writing.current) return;
    if ((action === "approve" || action === "reject") && !canDecide) return;
    if (action === "commit" && (!previewComplete || transition.previewVersion < 1)) return;
    writing.current = true;
    setBusy(true);
    setError(null);
    setInFlightId(null);
    try {
      let result;
      if (action === "preview") result = await api.previewContinuityTransition(transitionId, transition.version);
      else if (action === "approve" || action === "reject") result = await api.decideContinuityTransition(transitionId, {
        expectedVersion: transition.version, party: "source_guardian", decision: action, previewVersion: transition.previewVersion, verification: { method: "jwt" },
      });
      else if (action === "commit") result = await api.commitContinuityTransition(transitionId, transition.version);
      else if (action === "cancel") result = await api.cancelContinuityTransition(transitionId, transition.version, reason.trim());
      else result = await api.compensateContinuityTransition(transitionId, transition.version, reason.trim());
      if (!live.current) return;
      if (result.status === "success" && result.data?.transition.id === transitionId && result.data.transition.learnerId === learnerId) reload();
      else {
        const code = result.error?.code ?? "CONTINUITY_UNAVAILABLE";
        setError(code);
        if (code === "TRANSITION_IN_FLIGHT") setInFlightId(inFlightTransitionId(result.error?.details));
      }
    } catch {
      if (live.current) setError("CONTINUITY_UNAVAILABLE");
    } finally {
      writing.current = false;
      if (live.current) setBusy(false);
    }
  };

  if (transitionResult.status === "loading") return <Loading />;
  if (!transition) return <View style={s.banner}><Text accessibilityRole="alert" style={s.error}>{transitionResult.error ? errorMessage(t, transitionResult.error.code) : t("states.readUnavailable")}</Text><Button label={t("actions.reload")} onPress={reload} secondary /></View>;
  const sections = previewComplete ? [
    ["shared", [...(preview?.willLink ?? []), ...(preview?.willTransfer ?? [])]],
    ["private", preview?.staysPrivate ?? []],
    ["review", preview?.requiresReview ?? []],
    ["unavailable", preview?.unavailable ?? []],
  ] as const : [];
  return (
    <ScrollView contentContainerStyle={s.container}>
      <BackToContinuity learnerId={learnerId} />
      <WorkspaceHeader label={t("detail.title")} title={kindTitle(t, transition.kind)} />
      <View style={s.statusRow}><StatusPill label={t(`statuses.${transition.status}`)} tone={transition.status === "failed" ? "danger" : transition.status === "committed" ? "ok" : "info"} /><Text style={s.body}>{t("detail.version")}: {transition.version}</Text></View>
      {error ? <View style={s.banner}><Text accessibilityRole="alert" style={s.error}>{errorMessage(t, error)}</Text>{error.startsWith("STALE_") ? <Button label={t("actions.reloadLatest")} onPress={reload} secondary /> : null}{error === "TRANSITION_IN_FLIGHT" && inFlightId ? <Button label={t("actions.openTransition")} onPress={() => navigate("parent-continuity-detail", { detail: { kind: "learner", id: learnerId, title: "" }, intent: makeIntent("parent-continuity-detail", `/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlightId)}`, { learnerId, transitionId: inFlightId }) })} secondary /> : null}</View> : null}
      <Card>
        <Heading>{t("detail.preview")}</Heading>
        {transition.previewVersion > 0 ? <Text style={s.body}>{t("detail.previewVersion")}: {transition.previewVersion}</Text> : null}
        {transition.previewVersion === 0 ? (
          <Text style={s.body}>{t("detail.previewPending")}</Text>
        ) : !previewComplete ? (
          <View style={s.banner}>
            <Text style={s.error}>{t("states.readUnavailable")}</Text>
            <Button label={t("actions.reload")} onPress={reload} secondary />
          </View>
        ) : (
          <>
            {sections.map(([name, items]) => <View key={name} style={s.row}>
              <Text style={s.cardTitle}>{t(`previewSections.${name}`)}</Text>
              <Text style={s.body}>{items.length ? items.map((item) => previewLabel(t, item)).join(", ") : t("detail.none")}</Text>
            </View>)}
            <Heading>{t("detail.evidence")}</Heading>
            <Text style={s.body}>{t("evidence.compatible")}: {(preview?.evidence?.compatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</Text>
            <Text style={s.body}>{t("evidence.incompatible")}: {(preview?.evidence?.incompatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</Text>
            <Text style={s.body}>{t("evidence.stale")}: {(preview?.evidence?.stale ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</Text>
            <Text style={s.body}>{t("detail.reassessment")}: {preview?.reassessmentRouted ? t("detail.yes") : t("detail.no")}</Text>
            {preview!.irreversibleExternal.length > 0 ? <Text style={s.error}>{t("detail.irreversibleWarning", { count: preview!.irreversibleExternal.length })}</Text> : null}
          </>
        )}
      </Card>
      {transition.kind === "payer_change"
        ? <Card><Heading>{t("headings.paymentResponsibility")}</Heading><Text style={s.body}>{t("effects.payer_change.payment")}</Text><Text style={s.body}>{t("effects.payer_change.unchanged")}</Text></Card>
        : ["family_to_school_link", "school_programme_exit", "school_change"].includes(transition.kind)
          ? <Card><Heading>{t("headings.learningRecords")}</Heading><Text style={s.body}>{t(`effects.${transition.kind}.learning`)}</Text><Heading>{t("headings.sharingPermission")}</Heading><Text style={s.body}>{t(`effects.${transition.kind}.sharing`)}</Text></Card>
          : null}
      <Card><Heading>{t("detail.receipts")}</Heading>{(transitionResult.data?.receipts ?? []).map((receipt) => <View key={receipt.id} style={s.row}><Text style={s.cardTitle}>{previewLabel(t, receipt.effectKind)}</Text><Text style={s.body}>{t("detail.outcome")}: {CONTINUITY_RECEIPT_OUTCOMES.includes(receipt.outcome) ? t(`receiptOutcomes.${receipt.outcome}`) : t("other")}</Text>{typeof receipt.detail?.status === "string" ? <Text style={s.body}>{t("detail.externalStatus")}: {t(EXTERNAL_STATUS_KEYS[receipt.detail.status] ?? "externalStatuses.unknown")}</Text> : null}{receipt.outcome === "not_compensable" ? <Text style={s.error}>{t("errors.notCompensable")}</Text> : null}{receipt.effectKind === "affiliation_updated" && receipt.detail?.status === "unavailable" ? <Text style={s.body}>{t("detail.affiliationUnchanged")}</Text> : null}</View>)}</Card>
      {transition.status === "committing" ? <Text style={s.body}>{t("detail.commitPending")}</Text> : null}
      {transition.status === "committed" ? <Text style={s.body}>{t("states.success")}</Text> : null}
      {transition.status === "failed" ? <View style={s.banner}><Text style={s.error}>{t("states.partial")}</Text><Text style={s.body}>{t("detail.commitFailed")}</Text></View> : null}
      {transition.status === "drafted" && !transition.previewVersion ? <Button label={t("actions.preview")} onPress={() => void mutate("preview")} disabled={busy || stale} /> : null}
      {["previewed", "awaiting_decisions"].includes(transition.status) && canDecide ? <View style={s.row}><Button label={t("actions.approve")} onPress={() => void mutate("approve")} disabled={busy || stale || !previewComplete || !transition.previewVersion} /><Button label={t("actions.reject")} onPress={() => void mutate("reject")} disabled={busy || stale} secondary /></View> : null}
      {["authorized", "failed"].includes(transition.status) ? <Button label={t("actions.commit")} onPress={() => void mutate("commit")} disabled={busy || stale || !previewComplete || !transition.previewVersion} /> : null}
      {["drafted", "previewed", "awaiting_decisions", "authorized", "failed", "committed"].includes(transition.status) ? <Card><Text accessibilityRole="header" style={s.heading}>{t("detail.reason")}</Text><TextInput value={reason} onChangeText={setReason} accessibilityLabel={t("detail.reason")} placeholder={t("detail.reason")} style={s.input} />{transition.status === "committed" ? <Button label={t("actions.compensate")} onPress={() => void mutate("compensate")} disabled={busy || stale || !reason.trim()} secondary /> : <Button label={t("actions.cancel")} onPress={() => void mutate("cancel")} disabled={busy || stale || !reason.trim()} secondary />}</Card> : null}
    </ScrollView>
  );
}

export function ParentContinuity({ screen }: { screen: string }) {
  if (screen === "parent-continuity-draft") return <ParentContinuityDraft />;
  if (screen === "parent-continuity-detail") return <ParentContinuityDetail />;
  return <ParentContinuityOverview />;
}

const s = StyleSheet.create({
  hero: { backgroundColor: ADULT.tint, borderWidth: 1, borderColor: ADULT.line, borderRadius: ADULT.cardRadius, padding: 20, gap: 8 },
  eyebrow: { fontFamily: FONT.adultBold, fontSize: 14, color: ADULT.accent },
  backLink: { alignSelf: "flex-start", minHeight: ADULT.adultTarget, justifyContent: "center", paddingHorizontal: 4 },
  linkText: { fontFamily: FONT.adultBold, fontSize: 16, color: ADULT.accent, textDecorationLine: "underline" },
  statusRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 },
  container: { backgroundColor: ADULT.page, flexGrow: 1, padding: 16, gap: 16, paddingBottom: 36 },
  title: { fontFamily: FONT.adultExtraBold, fontSize: 28, color: ADULT.ink },
  heading: { fontFamily: FONT.adultBold, fontSize: 20, color: ADULT.ink },
  cardTitle: { fontFamily: FONT.adultBold, fontSize: 16, color: ADULT.ink },
  body: { fontFamily: FONT.adultRegular, fontSize: 16, color: ADULT.muted, lineHeight: 24 },
  card: { backgroundColor: ADULT.surface, borderWidth: 1, borderColor: ADULT.line, borderRadius: ADULT.cardRadius, padding: 18, gap: 12 },
  row: { minHeight: ADULT.adultTarget, justifyContent: "center", gap: 6, paddingVertical: 8 },
  button: { minHeight: ADULT.adultTarget, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, borderRadius: ADULT.fieldRadius, backgroundColor: ADULT.accent },
  buttonSecondary: { backgroundColor: ADULT.surface, borderColor: ADULT.line, borderWidth: 1 },
  buttonText: { fontFamily: FONT.adultBold, color: ADULT.surface, fontSize: 16 },
  buttonTextSecondary: { color: ADULT.ink },
  disabled: { opacity: 0.5 },
  error: { fontFamily: FONT.adultBold, color: C.dangerInk, fontSize: 14 },
  banner: { backgroundColor: C.dangerWashWarm, padding: 12, borderRadius: 12, gap: 8 },
  input: { minHeight: ADULT.adultTarget, fontSize: 16, borderWidth: 1, borderColor: ADULT.muted, borderRadius: ADULT.fieldRadius, padding: 10, color: C.ink, fontFamily: FONT.adultRegular },
});
