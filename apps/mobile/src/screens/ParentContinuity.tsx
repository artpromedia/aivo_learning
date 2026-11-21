import * as React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { ParentPressable as Pressable } from "@mobile/components/mobile-parent";
import { api } from "@mobile/shared";
import {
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
  return <Text style={s.heading}>{children}</Text>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

function errorMessage(t: ReturnType<typeof useTranslations>, code?: string) {
  if (code === "SVC_403" || code === "FORBIDDEN") return t("states.forbidden");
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
  unavailable: "externalStatuses.unavailable",
};

function previewLabel(t: ReturnType<typeof useTranslations>, value: string) {
  const keys: Record<string, string> = {
    profile_basics: "scopes.profile_basics",
    progress_summary: "scopes.progress_summary",
    mastery_estimates: "scopes.mastery_estimates",
    accommodations_active: "scopes.accommodations_active",
    assessment_history: "scopes.assessment_history",
    iep_documents: "scopes.iep_documents",
    affiliation: "previewItems.affiliation",
    school_affiliation: "previewItems.affiliation",
    affiliation_updated: "previewItems.affiliation",
    payer: "previewItems.payer",
    records: "previewItems.records",
    reassessment: "previewItems.reassessment",
  };
  return t(keys[value] ?? "other");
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

function Button({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, secondary && s.buttonSecondary, disabled && s.disabled]}>
      <Text style={[s.buttonText, secondary && s.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

export function ParentContinuityOverview() {
  const t = useTranslations("continuity");
  const { navigate } = useApp();
  const learnerId = useLearnerFromIntent("parent-continuity");
  const links = useData(() => api.listContinuityLinks(learnerId), [learnerId], []);
  const transitions = useData(() => api.listContinuityTransitions(learnerId), [learnerId], {
    transitions: [],
    source: { service: "family-svc", contract: "continuity" },
    asOf: "",
  });
  const activeLinks = links.status === "success" ? (links.data ?? []).filter((link: LearnerRecordLink) => link.status === "active") : [];
  const inFlight = transitions.status === "success"
    ? (transitions.data?.transitions ?? []).find(({ transition }: ContinuityEnvelope) => TRANSITION_STATUSES.has(transition.status))
    : undefined;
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
      <Text style={s.title}>{t("overview.title")}</Text>
      <Text style={s.body}>{t("overview.intro")}</Text>
      {links.status === "error" || transitions.status === "error" ? <View style={s.banner}><Text style={s.error}>{errorMessage(t, links.error?.code ?? transitions.error?.code)}</Text><Button label={t("actions.reload")} onPress={() => { links.reload(); transitions.reload(); }} secondary /></View> : <Text style={s.body}>{t("states.success")}</Text>}
      {inFlight ? <Card><Heading>{t("overview.inFlight")}</Heading><Text style={s.body}>{kindTitle(t, inFlight.transition.kind)} - {t(`statuses.${inFlight.transition.status}`)}</Text><Button label={t("actions.openTransition")} onPress={() => goDetail(inFlight.transition.id)} /></Card> : null}
      {links.status === "success" ? <Card>
        <Heading>{t("overview.links")}</Heading>
        {activeLinks.length === 0 ? <Text style={s.body}>{t("overview.noLinks")}</Text> : activeLinks.map((link) => (
          <View key={link.id} style={s.row}>
            <Text style={s.cardTitle}>{t("overview.activeLink")}</Text>
            <Text style={s.body}>{t("overview.scope")}: {(link.scope ?? []).filter((scope) => (SCOPE_KEYS as readonly string[]).includes(scope)).map((scope) => t(`scopes.${scope}`)).join(", ") || t("overview.noScopes")}</Text>
          </View>
        ))}
      </Card> : null}
      {links.status === "success" ? <Card>
        <Heading>{t("overview.start")}</Heading>
        {KINDS.map((kind) => (
          <View key={kind} style={s.row}>
            <Text style={s.cardTitle}>{t(`kinds.${kind}.title`)}</Text>
            <Text style={s.body}>{t(`kinds.${kind}.description`)}</Text>
            {kind === "school_programme_exit" && activeLinks.length === 0
              ? <Text style={s.body}>{t("overview.noActiveLink")}</Text>
              : <Button label={t("actions.start")} onPress={() => goDraft(kind)} />}
          </View>
        ))}
      </Card> : null}
      {transitions.status === "success" ? <Card>
        <Heading>{t("overview.history")}</Heading>
        {(transitions.data?.transitions ?? []).length === 0 ? <EmptyState title={t("states.empty")} body={t("overview.noHistory")} /> : transitions.data?.transitions.map(({ transition }) => (
          <Pressable key={transition.id} onPress={() => goDetail(transition.id)} style={s.row}>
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
  searchDelayMs = DESTINATION_SEARCH_DELAY_MS,
}: {
  learnerId: string;
  kind: DestinationLookupKind;
  selection: DestinationSelection | null;
  onSelect: (selection: DestinationSelection | null) => void;
  searchDelayMs?: number;
}) {
  const t = useTranslations("continuity");
  const [searchText, setSearchText] = React.useState("");
  const [state, setState] = React.useState<DestinationSearchState>({ kind: "idle" });
  const [attempt, setAttempt] = React.useState(0);
  const seq = React.useRef(0);

  React.useEffect(() => {
    const q = searchText.trim();
    if (q.length < DESTINATION_QUERY_MIN) {
      setState({ kind: "idle" });
      return;
    }
    const mine = ++seq.current;
    setState({ kind: "loading" });
    const timer = setTimeout(() => {
      void api.searchContinuityDestinations({ learnerId, q, kind }).then((result) => {
        if (mine !== seq.current) return;
        setState(destinationSearchStateFromResult(q, result));
      });
    }, searchDelayMs);
    return () => clearTimeout(timer);
  }, [searchText, learnerId, kind, attempt, searchDelayMs]);

  const loadMore = async () => {
    if (state.kind !== "success" || !state.nextCursor) return;
    const current = state;
    const result = await api.searchContinuityDestinations({ learnerId, q: current.query, kind, cursor: current.nextCursor });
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
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: !selection.schoolId }} onPress={() => onSelect({ ...selection, schoolId: null, schoolName: null })} style={s.row}>
              <Text style={s.body}>{t("destinations.anySchool")}</Text>
            </Pressable>
            {schools.map((school) => (
              <Pressable key={school.id} accessibilityRole="radio" accessibilityState={{ checked: selection.schoolId === school.id }} onPress={() => onSelect({ ...selection, schoolId: school.id, schoolName: school.name })} style={s.row}>
                <Text style={s.body}>{school.name}{school.city || school.state ? ` — ${[school.city, school.state].filter(Boolean).join(", ")}` : ""}</Text>
              </Pressable>
            ))}
          </View>
        ) : selection.schoolName ? <Text style={s.body}>{selection.schoolName}</Text> : null}
        {needsSchool ? <Text accessibilityRole="alert" style={s.error}>{t("destinations.schoolRequired")}</Text> : null}
        <Text style={s.body}>{t("destinations.inboxNote")}</Text>
        <Button label={t("destinations.change")} onPress={() => onSelect(null)} secondary />
      </Card>
    );
  }

  return (
    <Card>
      <Heading>{t("destinations.heading")}</Heading>
      <Text style={s.cardTitle}>{t("destinations.searchLabel")}</Text>
      <TextInput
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
          <Button label={t("destinations.retry")} onPress={() => setAttempt((n) => n + 1)} secondary />
        </View>
      ) : null}
      {state.kind === "unavailable" ? (
        <View style={s.banner}>
          <Text style={s.cardTitle}>{t("states.unavailable")}</Text>
          <Text style={s.body}>{t("destinations.unavailable")}</Text>
          <Button label={t("destinations.retry")} onPress={() => setAttempt((n) => n + 1)} secondary />
        </View>
      ) : null}
      {state.kind === "success" ? (
        <View accessibilityRole="list">
          {state.destinations.map((destination) => (
            <Pressable key={destination.tenantId} accessibilityRole="button" onPress={() => choose(destination)} style={s.row}>
              <Text style={s.cardTitle}>{destination.name}</Text>
              <Text style={s.body}>
                {destination.kind === "district" ? t("destinations.kindDistrict") : t("destinations.kindSchool")}
                {destination.current ? ` · ${t("destinations.current")}` : ""}
                {destination.schools.length > 0 ? ` · ${destination.schools.map((school) => school.name).join(", ")}` : ""}
              </Text>
            </Pressable>
          ))}
          {state.hasMore ? <Button label={t("destinations.more")} onPress={() => void loadMore()} secondary /> : null}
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
  const { navigate } = useApp();
  const links = useData(() => api.listContinuityLinks(learnerId), [learnerId], []);
  const [selectedTenant, setSelectedTenant] = React.useState("");
  const [destination, setDestination] = React.useState<DestinationSelection | null>(null);
  const [scope, setScope] = React.useState<LearnerRecordLinkScope[]>([...DEFAULT_LINK_SCOPE]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const idempotencyKey = React.useRef(`continuity-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const activeLinks = (links.data ?? []).filter((link: LearnerRecordLink) => link.status === "active");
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
    if (!kind) return;
    if (destinationKind && !destinationSelectionComplete(destinationKind, destination)) {
      setError("DESTINATION_REQUIRED");
      return;
    }
    setPending(true);
    setError(null);
    const result = await api.createContinuityTransition(
      destinationKind
        ? {
            learnerId,
            kind: destinationKind,
            destinationTenantId: destination!.tenantId,
            ...(destination!.schoolId ? { destinationSchoolId: destination!.schoolId } : {}),
            request: destinationKind === "school_change"
              ? { ...(destination!.schoolId ? { toSchoolId: destination!.schoolId } : {}), scope }
              : { scope },
            idempotencyKey: idempotencyKey.current,
          }
        : {
            learnerId,
            kind,
            destinationTenantId: kind === "school_programme_exit" ? selectedTenant || (activeLinks.length === 1 ? activeLinks[0].linkedTenantId : undefined) : undefined,
            request: kind === "school_programme_exit" ? {} : { toProviderOwnership: "aivo:household" },
            idempotencyKey: idempotencyKey.current,
          },
    );
    if (result.status === "success" && result.data) {
      const created = result.data.transition;
      // The destination's admins see the request once it is previewed; a
      // preview failure is not a draft failure (the detail screen offers it).
      if (destinationKind) await api.previewContinuityTransition(created.id, created.version);
      setPending(false);
      goDetail(created.id);
    } else {
      setPending(false);
      setError(result.error?.code ?? "CONTINUITY_UNAVAILABLE");
    }
  };

  if (!kind || !KINDS.includes(kind)) return <EmptyState title={t("states.unavailable")} body={t("draft.unknownKind")} />;
  if (links.status === "loading") return <Loading />;
  if (links.status === "error") return <View style={s.banner}><Text style={s.error}>{errorMessage(t, links.error?.code)}</Text><Button label={t("actions.reload")} onPress={links.reload} secondary /></View>;
  if (kind === "school_programme_exit" && activeLinks.length === 0) return <EmptyState title={t("states.empty")} body={t("overview.noActiveLink")} />;
  const createDisabled =
    pending ||
    (kind === "school_programme_exit" && activeLinks.length > 1 && !selectedTenant) ||
    (destinationKind !== null && (!destinationSelectionComplete(destinationKind, destination) || scope.length === 0));
  return (
    <ScrollView contentContainerStyle={s.container}>
      <Text style={s.title}>{t("kinds." + kind + ".title")}</Text>
      <Text style={s.body}>{t(`kinds.${kind}.description`)}</Text>
      {destinationKind ? (
        <>
          <DestinationPicker learnerId={learnerId} kind={destinationKind} selection={destination} onSelect={setDestination} searchDelayMs={searchDelayMs} />
          <Card>
            <Heading>{t("draft.scopeHeading")}</Heading>
            <Text style={s.body}>{t("draft.scopeHelp")}</Text>
            {LINKABLE_CONTINUITY_SCOPES.map((value) => (
              <Pressable key={value} accessibilityRole="checkbox" accessibilityState={{ checked: scope.includes(value) }} onPress={() => toggleScope(value)} style={s.row}>
                <Text style={s.body}>{scope.includes(value) ? "☑ " : "☐ "}{t(`scopes.${value}`)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : kind === "school_programme_exit" ? (
        <Card>
          <Heading>{t("draft.activeLink")}</Heading>
          {activeLinks.length > 1 ? activeLinks.map((link, index) => (
            <Pressable key={link.id} accessibilityRole="radio" accessibilityState={{ checked: selectedTenant === link.linkedTenantId }} onPress={() => setSelectedTenant(link.linkedTenantId)} style={s.row}>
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
  const { navigate } = useApp();
  const intent = useRouteIntent("parent-continuity-detail");
  const transitionId = intent?.params.transitionId ?? "";
  const learnerId = intent?.params.learnerId ?? "";
  const transitionResult = useData(() => api.getContinuityTransition(transitionId), [transitionId], undefined as never);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [inFlightId, setInFlightId] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const transition = transitionResult.data?.transition;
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

  const reload = () => transitionResult.reload();
  React.useEffect(() => {
    if (transition?.status !== "committing") return;
    const timer = setTimeout(() => transitionResult.reload(), 800);
    return () => clearTimeout(timer);
  }, [transition?.status, transitionResult.reload]);
  const mutate = async (action: "preview" | "approve" | "reject" | "commit" | "cancel" | "compensate") => {
    if (!transition) return;
    setBusy(true);
    setError(null);
    setInFlightId(null);
    let result;
    if (action === "preview") result = await api.previewContinuityTransition(transitionId, transition.version);
    else if (action === "approve" || action === "reject") result = await api.decideContinuityTransition(transitionId, {
      expectedVersion: transition.version, party: "source_guardian", decision: action, previewVersion: transition.previewVersion, verification: { method: "jwt" },
    });
    else if (action === "commit") result = await api.commitContinuityTransition(transitionId, transition.version);
    else if (action === "cancel") result = await api.cancelContinuityTransition(transitionId, transition.version, reason.trim());
    else result = await api.compensateContinuityTransition(transitionId, transition.version, reason.trim());
    setBusy(false);
    if (result.status === "success") reload();
    else {
      const code = result.error?.code ?? "CONTINUITY_UNAVAILABLE";
      setError(code);
      if (code === "TRANSITION_IN_FLIGHT") setInFlightId(inFlightTransitionId(result.error?.details));
    }
  };

  if (transitionResult.status === "loading") return <Loading />;
  if (!learnerId) return <EmptyState title={t("states.unavailable")} body={t("states.readUnavailable")} />;
  if (transitionResult.status === "error" || !transition) return <View style={s.banner}><Text style={s.error}>{errorMessage(t, transitionResult.error?.code)}</Text><Button label={t("actions.reload")} onPress={reload} secondary /></View>;
  const sections = [
    ["shared", [...(preview?.willLink ?? []), ...(preview?.willTransfer ?? [])]],
    ["private", preview?.staysPrivate ?? []],
    ["review", preview?.requiresReview ?? []],
    ["unavailable", preview?.unavailable ?? []],
  ] as const;
  return (
    <ScrollView contentContainerStyle={s.container}>
      <Text style={s.title}>{t("detail.title")}</Text>
      <Text style={s.body}>{kindTitle(t, transition.kind)} - {t(`statuses.${transition.status}`)}</Text>
      <Text style={s.body}>{t("detail.version")}: {transition.version}</Text>
      {error ? <View style={s.banner}><Text style={s.error}>{errorMessage(t, error)}</Text>{error.startsWith("STALE_") ? <Button label={t("actions.reloadLatest")} onPress={reload} secondary /> : null}{error === "TRANSITION_IN_FLIGHT" && inFlightId ? <Button label={t("actions.openTransition")} onPress={() => navigate("parent-continuity-detail", { detail: { kind: "learner", id: learnerId, title: "" }, intent: makeIntent("parent-continuity-detail", `/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlightId)}`, { learnerId, transitionId: inFlightId }) })} secondary /> : null}</View> : null}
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
      <Card><Heading>{t("detail.receipts")}</Heading>{(transitionResult.data?.receipts ?? []).map((receipt) => <View key={receipt.id} style={s.row}><Text style={s.cardTitle}>{previewLabel(t, receipt.effectKind)}</Text><Text style={s.body}>{t("detail.outcome")}: {receipt.outcome}</Text>{typeof receipt.detail?.status === "string" ? <Text style={s.body}>{t("detail.externalStatus")}: {t(EXTERNAL_STATUS_KEYS[receipt.detail.status] ?? "externalStatuses.unknown")}</Text> : null}{receipt.outcome === "not_compensable" ? <Text style={s.error}>{t("errors.notCompensable")}</Text> : null}{receipt.effectKind === "affiliation_updated" && receipt.detail?.status === "unavailable" ? <Text style={s.body}>{t("detail.affiliationUnchanged")}</Text> : null}</View>)}</Card>
      {transition.status === "committing" ? <Text style={s.body}>{t("detail.commitPending")}</Text> : null}
      {transition.status === "committed" ? <Text style={s.body}>{t("states.success")}</Text> : null}
      {transition.status === "failed" ? <View style={s.banner}><Text style={s.error}>{t("states.partial")}</Text><Text style={s.body}>{t("detail.commitFailed")}</Text></View> : null}
      {!transition.previewVersion ? <Button label={t("actions.preview")} onPress={() => void mutate("preview")} disabled={busy} /> : null}
      {["previewed", "awaiting_decisions"].includes(transition.status) ? <View style={s.row}><Button label={t("actions.approve")} onPress={() => void mutate("approve")} disabled={busy} /><Button label={t("actions.reject")} onPress={() => void mutate("reject")} disabled={busy} secondary /></View> : null}
      {["authorized", "failed"].includes(transition.status) ? <Button label={t("actions.commit")} onPress={() => void mutate("commit")} disabled={busy} /> : null}
      {["drafted", "previewed", "awaiting_decisions", "authorized", "failed", "committed"].includes(transition.status) ? <Card><TextInput value={reason} onChangeText={setReason} placeholder={t("detail.reason")} style={s.input} />{transition.status === "committed" ? <Button label={t("actions.compensate")} onPress={() => void mutate("compensate")} disabled={busy || !reason.trim()} secondary /> : <Button label={t("actions.cancel")} onPress={() => void mutate("cancel")} disabled={busy || !reason.trim()} secondary />}</Card> : null}
    </ScrollView>
  );
}

export function ParentContinuity({ screen }: { screen: string }) {
  if (screen === "parent-continuity-draft") return <ParentContinuityDraft />;
  if (screen === "parent-continuity-detail") return <ParentContinuityDetail />;
  return <ParentContinuityOverview />;
}

const s = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 36 },
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  heading: { fontFamily: FONT.adultBold, fontSize: 16, color: C.ink, marginBottom: 6 },
  cardTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.muted, lineHeight: 21 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 14, gap: 8 },
  row: { gap: 8, paddingVertical: 8 },
  button: { minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, borderRadius: 12, backgroundColor: C.actionBg },
  buttonSecondary: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1 },
  buttonText: { fontFamily: FONT.adultBold, color: C.actionFg, fontSize: 14 },
  buttonTextSecondary: { color: C.ink },
  disabled: { opacity: 0.5 },
  error: { fontFamily: FONT.adultBold, color: C.dangerInk, fontSize: 12 },
  banner: { backgroundColor: C.dangerWashWarm, padding: 12, borderRadius: 12, gap: 8 },
  input: { minHeight: 44, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 10, color: C.ink, fontFamily: FONT.adultRegular },
});
