import * as React from "react";
import { CanonicalIepRoute } from "@mobile/components/mobile-foundation/CanonicalIepRoute";
import { FamilySignatureCard, FamilyRequestsCard, FamilyReportsCard } from "@mobile/screens/ParentIepFamilyActions";
import { View, Pressable, StyleSheet, AccessibilityInfo, Platform } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
// D01 §3 / C07 — the SAME binding-view derivation the web consent page uses
// (apps/web/src/lib/iep/consentBindingView.ts, resolved by the `@` alias like
// `@/lib/errors/presentation` above): waiting / stale / unreadable / none come
// from the server's `binding` verdict, never re-derived from ids here.
import {
  CONSENT_STATES_WITH_LABEL,
  consentBindingView,
  refusalWarrantsReread,
  tagConsentsWithLearner,
  type LearnerConsents,
} from "@/lib/iep/consentBindingView";
// The merge rule the web pages apply to a decision / revoke response row
// (keeps a `binding` / `boundChange` the response omitted; pure).
import { mergeConsentRow } from "@/lib/iep/consentBindingView";
// D01 §3 (A08) — the exact change (from → to) of a bound amendment, read from
// the consent row's own `boundChange.patches` by the SAME pure rule the web
// `AmendmentChangeCard` prints; never re-derived here.
import { FamilyNoticeReceipt } from "@mobile/components/FamilyNoticeReceipt";
import { patchChangeRows } from "@/lib/iep/patchChangeRows";
// The ONE permission-denied policy (pure), shared with the web consent page:
// `CONSENT_DECISION_DENIED`, `SVC_403`, `FORBIDDEN`, or the canonical 403 ref.
import { isPermissionDenied } from "@/components/family-iep/decide/shared";
import { Card, Pill } from "@mobile/components/ui";
import { EmptyState, OfflineBanner, StaleChip, Loading, ErrorState } from "@mobile/components/StateKit";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import {
  listConsents,
  decideConsent,
  revokeConsent,
  createAgentSession,
  createAgentTurn,
  isReleasedFamilyNotice,
  type CanonicalFamilyOverview,
  type ConsentWire,
  type IepPlanStatus,
} from "@mobile/lib/api/iepCanonical";
import type { AgentTurnResponse } from "@aivo/iep-contracts";
import {
  CONSENT_STATE_META,
  DELIVERY_STATE_META,
  CONSENT_KIND_LABEL,
  AGENT_STATE_META,
  MISSING_META,
  CONFLICTING_META,
  visualText,
  provenanceVisual,
} from "@mobile/lib/iepCanonicalTokens";
import { DirArrow } from "@mobile/components/DirArrow";
import { LessonPracticeCard } from "@mobile/components/iep/LessonPracticeCard";

/** Announce a state change ONCE (no token-by-token narration — 03-agent-spec.md). */
function useAnnounceOnce(message: string | null) {
  React.useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}

/** Client-generated idempotency key — RN/Hermes has no global crypto.randomUUID(). */
function requestKey(): string {
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Native canonical-plane family (parent/guardian) IEP experience —
 * design_handoff_iep_agent parity row "Parent consent ✓ equal-weight
 * buttons on every platform" and "Parent agent (plain language) ✓". Mirrors
 * apps/web/src/components/iep-canonical/FamilyIepCanonical.tsx: renders
 * EXACTLY what GET /api/iep/family/:learnerId/overview returns — internal
 * notes, drafts, and clinical documentation are excluded by iep-svc's read
 * model itself, never hidden here client-side.
 */
export function ParentIepReviewCanonical(props: CanonicalProps | Record<string, never> = {}) {
  return props.overview ? <ParentIepReviewCanonicalContent {...props as CanonicalProps} /> : (
    <CanonicalIepRoute audience="family" render={(data) => <ParentIepReviewCanonicalContent {...data} overview={data.overview as CanonicalFamilyOverview} />} />
  );
}

type CanonicalProps = {
  learnerId: string;
  overview: CanonicalFamilyOverview;
  offline?: boolean;
  dataAsOfMs?: number;
  expiresAtMs?: number;
  reload: () => void;
};

function resolveFamilyPlanStatus(overview: CanonicalFamilyOverview): IepPlanStatus {
  if (overview.planStatus) return overview.planStatus;
  if (overview.version) return "in_force";
  if (overview.scheduledVersion) return "scheduled_only";
  return "no_plan";
}

function filterReleasedNotices(notices: CanonicalFamilyOverview["notices"]): CanonicalFamilyOverview["notices"] {
  const check =
    typeof isReleasedFamilyNotice === "function"
      ? isReleasedFamilyNotice
      : (n: { deliveryState: string; issuedAt: string | null }) =>
          Boolean(n.issuedAt) && n.deliveryState !== "draft";
  return notices.filter((n) => check(n));
}

function ParentIepReviewCanonicalContent({
  learnerId,
  overview,
  offline = false,
  dataAsOfMs,
  reload,
}: {
  learnerId: string;
  overview: CanonicalFamilyOverview;
  offline?: boolean;
  dataAsOfMs?: number;
  expiresAtMs?: number;
  reload: () => void;
}) {
  const t = useTranslations("iep.parentReviewCanonical");
  const ti = useTranslations("mobileAccessAndIep");
  const staleMinutes = offline && dataAsOfMs ? Math.max(0, Math.round((Date.now() - dataAsOfMs) / 60000)) : null;
  const planStatus = resolveFamilyPlanStatus(overview);
  const scheduled = overview.scheduledVersion ?? null;
  const releasedNotices = filterReleasedNotices(overview.notices);

  return (
    <View>
      <View style={s.headRow}>
        <Text style={s.h1}>{t("heading")}</Text>
      </View>

      {offline ? (
        <View style={{ gap: 8, marginBottom: 14 }}>
          <OfflineBanner />
          {staleMinutes != null ? <StaleChip minutes={staleMinutes} onRefresh={reload} /> : null}
        </View>
      ) : null}

      {planStatus === "lapsed" && overview.version ? (
        <View style={s.lapsedBanner} accessibilityRole="text" testID="parent-iep-plan-lapsed">
          <View style={s.rowBetween}>
            <Text style={s.lapsedTitle}>
              {ti("parentLapsedTitle", { version: overview.version.versionNumber })}
            </Text>
            <Pill label={ti("parentLapsedBadge")} color={C.warnInk} bg={C.warnWash} />
          </View>
          <Text style={s.lapsedBody}>
            {overview.version.effectiveEnd
              ? ti("parentLapsedEnded", { version: overview.version.versionNumber, date: overview.version.effectiveEnd })
              : ti("parentLapsed", { version: overview.version.versionNumber })}
          </Text>
        </View>
      ) : planStatus === "in_force" && overview.version ? (
        <View style={s.versionRow} accessibilityRole="text" testID="parent-iep-plan-in-force">
          <View style={s.rowBetween}>
            <Text style={s.versionRowText}>
              {overview.version.effectiveStart
                ? t("versionInEffect", { number: overview.version.versionNumber, date: overview.version.effectiveStart })
                : t("versionOnly", { number: overview.version.versionNumber })}
            </Text>
            <Pill label={ti("parentInForceBadge")} color={C.successInkDeep} bg={C.successWash} />
          </View>
          {overview.version.effectiveEnd ? (
            <Text style={s.mutedNote}>{ti("effectiveThrough", { date: overview.version.effectiveEnd })}</Text>
          ) : null}
        </View>
      ) : planStatus === "scheduled_only" ? (
        <View style={s.versionRow} accessibilityRole="text" testID="parent-iep-plan-scheduled-only">
          <Text style={s.versionRowText}>{ti("parentNoneInForce")}</Text>
          <Text style={s.mutedNote}>{ti("parentScheduledBelow")}</Text>
        </View>
      ) : (
        <EmptyState title={t("noActivePlanTitle")} body={t("noActivePlanBody")} />
      )}

      {scheduled ? (
        <View style={s.scheduledBanner} accessibilityRole="text" testID="parent-iep-scheduled-version">
          <View style={s.rowBetween}>
            <Text style={s.scheduledTitle}>
              {scheduled.effectiveStart
                ? ti("parentUpcomingEffective", { version: scheduled.versionNumber, date: scheduled.effectiveStart })
                : ti("upcomingVersion", { version: scheduled.versionNumber })}
            </Text>
            <Pill label={ti("parentUpcomingBadge")} color={C.infoInkSky} bg={C.infoWashSky} />
          </View>
          <Text style={s.mutedNote}>{ti("parentScheduledNote")}</Text>
        </View>
      ) : null}

      <Card style={{ marginBottom: 14 }} testID="parent-iep-next-step-card">
        <Text style={s.cardHead}>{t("nextStepHeading")}</Text>
        <Text style={s.body}>
          {overview.consentsPending.length > 0
            ? t("nextStepPendingConsent")
            : planStatus === "no_plan"
              ? t("nextStepNoPlan")
              : t("nextStepDefault")}
        </Text>
      </Card>

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("goalsHeading")}</Text>
        {overview.goals.length > 0 ? (
          overview.goals.map((g) => (
            <View key={g.id} style={s.item}>
              <View testID={`parent-goal-measured-${g.id}`}>
                <Text style={s.itemEyebrow}>{g.domain}</Text>
                <Text style={s.itemTitle}>{g.statement}</Text>
                <Text style={s.body}>{g.progress && g.progress.trim() ? g.progress : ti("noReleasedProgress")}</Text>
                {g.snapshotAsOf === null ? (
                  <Text style={s.mutedNote} testID={`goal-no-released-progress-${g.id}`}>
                    {ti("noReleasedProgress")}
                  </Text>
                ) : null}
                {g.snapshotAsOf ? (
                  <Text style={s.mutedNote} testID={`goal-snapshot-as-of-${g.id}`}>
                    {ti("snapshotAsOf", { date: g.snapshotAsOf })}
                  </Text>
                ) : null}
                {g.latestObservationAt ? (
                  <Text style={s.mutedNote} testID={`goal-latest-observation-${g.id}`}>
                    {ti("latestObservation", { date: g.latestObservationAt })}
                  </Text>
                ) : null}
                {g.snapshotStale === true ? (
                  <View style={s.staleSnapshotBox} testID={`goal-snapshot-stale-${g.id}`} accessibilityRole="text">
                    <Text style={s.staleSnapshotText}>
                      {ti("releasedSnapshotStale")}
                    </Text>
                  </View>
                ) : null}
              </View>
              {planStatus === "in_force" && !offline ? (
                <LessonPracticeCard goalId={g.id} style={s.lessonPracticeCard} />
              ) : null}
            </View>
          ))
        ) : (
          <Text style={s.mutedNote}>{t("goalsEmpty")}</Text>
        )}
      </Card>

      <ConsentCenter learnerId={learnerId} offline={offline} />

      <FamilySignatureCard versionId={overview.version?.id ?? null} offline={offline} />
      <FamilyRequestsCard learnerId={learnerId} versionId={overview.version?.id ?? null} offline={offline} />
      <FamilyReportsCard learnerId={learnerId} offline={offline} />

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("noticesHeading")}</Text>
        {releasedNotices.length > 0 ? (
          releasedNotices.map((n) => {
            const meta = DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.issued;
            return (
              <View key={n.id} style={s.noticeItem} testID={`family-notice-${n.id}`}>
                <View style={s.noticeRow}>
                  <Text style={s.bodyStrong} numberOfLines={2}>{n.noticeType.replace(/_/g, " ")}</Text>
                  <Pill label={visualText(meta)} color={meta.text} bg={meta.bg} />
                </View>
                <FamilyNoticeReceipt key={`${learnerId}:${n.id}`} learnerId={learnerId} notice={n} offline={offline} reload={reload} />
                {n.deliveryState === "delivery_failed" ? (
                  <Text style={s.noticeFailedNote} testID={`notice-delivery-failed-${n.id}`}>
                    {ti("noticeDeliveryFailed")}
                  </Text>
                ) : null}
              </View>
            );
          })
        ) : (
          <Text style={s.mutedNote}>{t("noticesEmpty")}</Text>
        )}
      </Card>

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("meetingsHeading")}</Text>
        {overview.meetings.length > 0 ? (
          overview.meetings.map((m) => (
            <Text key={m.id} style={s.body}>
              {m.meetingType.replace(/_/g, " ")} — {m.status}
              {m.agreedTime ? ` — ${m.agreedTime}` : ""}
            </Text>
          ))
        ) : (
          <Text style={s.mutedNote}>{t("meetingsEmpty")}</Text>
        )}
      </Card>

      <AskAgentCard learnerId={learnerId} baseVersionId={overview.version?.id ?? null} offline={offline} />
    </View>
  );
}

/* ------------------------------ consent center ----------------------------- */

function ConsentCenter({ learnerId, offline }: { learnerId: string; offline: boolean }) {
  const t = useTranslations("iep.parentReviewCanonical");
  const ti = useTranslations("mobileAccessAndIep");
  const app = useApp();
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const blocked = offline || authorityUnverified;
  // The list is TAGGED with the learner it was read for, inside the fetcher
  // (D01 fix round 4, verify-3 F1, the same rule as both web pages): the
  // parent screen re-renders `<Loading />` on a learner change today, but
  // the child boundary is not left to that — `rows` renders only a list
  // whose tag IS the learner being rendered, never the previous child's
  // consent text, change or decision buttons. A `reload()` of the same
  // learner keeps the tag, so the rows stay mounted and a half-written
  // revoke reason survives the refresh.
  const r = useData<LearnerConsents<ConsentWire>>(
    () =>
      blocked
        ? present<LearnerConsents<ConsentWire>>({ learnerId, rows: [] })
        : Promise.resolve(listConsents(learnerId)).then((res) => tagConsentsWithLearner(learnerId, res)),
    [learnerId, blocked],
    { learnerId, rows: [] },
  );
  const [consents, setConsents] = React.useState<LearnerConsents<ConsentWire> | null>(null);
  // Synced on the READ's own rows + tag (not the envelope object, which every
  // tagged read re-creates): a re-read that answers the same list keeps a
  // decision response already merged over a row, exactly as before.
  const readRows = r.status === "success" ? r.data?.rows : undefined;
  const readFor = r.status === "success" ? r.data?.learnerId : undefined;
  React.useEffect(() => {
    if (readFor !== undefined && readRows !== undefined) setConsents({ learnerId: readFor, rows: readRows });
  }, [readFor, readRows]);
  const rows: ConsentWire[] | null = consents !== null && consents.learnerId === learnerId ? consents.rows : null;

  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.cardHead}>{t("consentHeading")}</Text>
      {offline ? (
        <Text style={s.mutedNote}>{t("consentOffline")}</Text>
      ) : authorityUnverified ? (
        <Text style={s.mutedNote} testID="consent-authority-unverified">
          {ti("consentAuthority")}
        </Text>
      ) : (
        <>
          {r.status === "loading" ? <Loading /> : null}
          {r.status === "error" ? <ErrorState onRetry={r.reload} /> : null}
          {rows && rows.length === 0 ? (
            <Text style={s.mutedNote}>{t("consentEmpty")}</Text>
          ) : null}
          {(rows ?? []).map((c) => (
            <ConsentRow
              key={c.id}
              consent={c}
              // A decision renders as made ONLY from the server's response row,
              // merged over the row on screen (`mergeConsentRow`: a `binding` /
              // `boundChange` the response omits keeps the verdict the row was
              // read with), and the list is then re-read — mirroring the web
              // pages' `settle()` — so the server's post-decision verdict is
              // what the row ends up showing, never an inference.
              onDecided={(next) => {
                // Only the list read for THIS learner takes the response row.
                setConsents((prev) =>
                  prev && prev.learnerId === learnerId
                    ? { ...prev, rows: prev.rows.map((x) => (x.id === c.id ? mergeConsentRow(x, next) : x)) }
                    : prev,
                );
                r.reload();
              }}
              // The safe return on this screen IS the current record: re-read
              // the consent list (rows stay mounted — the list renders from
              // `consents` state, not from the loading branch — so a
              // half-written revoke reason survives the refresh).
              onRefresh={r.reload}
            />
          ))}
        </>
      )}
    </Card>
  );
}

/** A refused decision / revoke: the reviewed copy for the server's code, the code itself, and the support ref when the service sent one. */
interface ConsentRefusal {
  code: string;
  message: string;
  ref?: string;
}

function ConsentRow({
  consent,
  onDecided,
  onRefresh,
}: {
  consent: ConsentWire;
  onDecided: (next: ConsentWire) => void;
  onRefresh: () => void;
}) {
  const t = useTranslations("iep.parentReviewCanonical");
  // Family consent copy shared with the web page (`familyIep.decide.consent`).
  const tc = useTranslations("familyIep.decide.consent");
  const tf = useTranslations("mobileFoundation");
  const errorText = useErrorText();
  const [busy, setBusy] = React.useState(false);
  // In-flight lock (D01 fix round 2): a ref checked and set SYNCHRONOUSLY
  // before the await, so a second press landing before `busy` re-renders the
  // disabled buttons still makes one request. `busy` stays the rendered state.
  const inFlight = React.useRef(false);
  const [revoking, setRevoking] = React.useState(false);
  const [revokeReason, setRevokeReason] = React.useState("");
  const [refusal, setRefusal] = React.useState<ConsentRefusal | null>(null);
  // The state WORD comes from the same catalog key the web `ConsentControl`
  // renders (`control.state.*`, D01 fix round 3); the glyph + colours stay
  // the token's. A state without reviewed copy renders as an UNKNOWN state
  // (neutral glyph + colours), never as its raw wire value.
  const knownState = CONSENT_STATES_WITH_LABEL.has(consent.state);
  const meta = knownState ? CONSENT_STATE_META[consent.state] : { glyph: "◌", label: "", text: C.ink2, bg: C.border };
  const stateLabel = `${meta.glyph} ${knownState ? tc(`control.state.${consent.state}`) : tc("control.state.unknown")}`;
  const kindLabel = CONSENT_KIND_LABEL[consent.kind] ?? consent.kind.replace(/_/g, " ");
  // C07 `binding` — the server's verdict on the bound plan version.
  const binding = consentBindingView(consent);
  // Whether the row still awaits a decision: the unreadable body is the
  // correction / decidable sentence only then; a row already decided gets
  // the state-neutral one (fix round 4).
  const awaitingDecision = consent.state === "pending";
  // A08 `boundChange` — the bound recommendation as the consent row itself
  // carries it (title, its own patches' from → to, rationale, impact,
  // evidence count), serialized by the server only when it is this learner's.
  // `undefined` (older service) and `null` (unbound / foreign) read the same:
  // not readable here.
  const boundChange = consent.boundChange ?? null;
  useAnnounceOnce(refusal ? `${refusal.message} ${refusal.code}` : null);

  // A refusal is the server's answer, shown as such (message for its code +
  // the code) — never softened into a recorded decision. A refusal that says
  // the row's standing changed (plan moved, reference quarantined, another
  // decision landed) re-reads the list so the row shows the current verdict.
  const refuse = (res: { status: string; error?: { code?: string; ref?: string } }, fallback: string) => {
    const code = (res.status === "error" && res.error?.code) || "error";
    const ref = res.status === "error" ? res.error?.ref : undefined;
    setRefusal({ code, ref, message: errorText(res.status === "error" ? res.error : undefined, fallback) });
    if (refusalWarrantsReread(code)) onRefresh();
  };

  // NEVER optimistic: the pill and every downstream affordance only change
  // once the server's success envelope comes back — a decision recorded
  // locally-only, ahead of the server, is exactly the dishonest state this
  // screen must never show for a legal consent record.
  const decide = async (decision: "granted" | "declined") => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefusal(null);
    setBusy(true);
    let res: Awaited<ReturnType<typeof decideConsent>>;
    try {
      res = await decideConsent(consent.id, decision);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (res.status === "success" && res.data) onDecided(res.data);
    else refuse(res, tc("decisionFailed"));
  };
  const confirmRevoke = async () => {
    if (inFlight.current || !revokeReason.trim()) return;
    inFlight.current = true;
    setRefusal(null);
    setBusy(true);
    let res: Awaited<ReturnType<typeof revokeConsent>>;
    try {
      res = await revokeConsent(consent.id, revokeReason.trim());
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (res.status === "success" && res.data) {
      onDecided(res.data);
      setRevoking(false);
      setRevokeReason("");
    } else {
      refuse(res, tc("decisionFailed"));
    }
  };

  return (
    <View style={s.consentCard} testID={`parent-iep-consent-${consent.id}-${consent.state}`}>
      <View style={s.rowBetween}>
        <Text style={s.bodyStrong}>{kindLabel}</Text>
        <Pill label={stateLabel} color={meta.text} bg={meta.bg} />
      </View>

      {/* Base version + where the plan stands — from `binding` only; a
          reference the server did not resolve shows no number at all. */}
      {binding.kind === "waiting" ? (
        <View style={s.bindingRow}>
          {binding.baseVersionNumber !== null ? (
            <Pill label={tc("binding.basePill", { version: binding.baseVersionNumber })} color={C.primary} bg={C.primaryWash} />
          ) : null}
          {consent.state === "pending" ? <Pill label={`◑ ${tc("binding.waitingPill")}`} color={C.warnInk} bg={C.warnWash} /> : null}
        </View>
      ) : null}
      {binding.kind === "stale" ? (
        <>
          <View style={s.bindingRow}>
            {binding.baseVersionNumber !== null ? (
              <Text style={s.bindingSuperseded}>{tc("binding.basePill", { version: binding.baseVersionNumber })}</Text>
            ) : null}
            <Pill
              label={`◷ ${
                binding.activeVersionNumber !== null
                  ? tc("binding.movedPill", { version: binding.activeVersionNumber })
                  : tc("binding.movedPillUnnumbered")
              }`}
              color={C.warnInk}
              bg={C.warnWash}
            />
          </View>
          {/* Explained before the decision, with a safe return: re-read the
              current record. Never a silent apply — a grant against a stale
              version is refused by the server (CONSENT_BINDING_STALE). */}
          <View style={s.staleNotice}>
            {/* One accessibility element for the explanation (so it is exposed
                as a polite live region); the return button is a SIBLING, not
                a child, so it stays individually focusable under VoiceOver /
                TalkBack — an `accessible` container would swallow it. */}
            <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" testID="consent-stale-notice">
              <Text style={s.staleTitle}>◷ {tc("binding.staleTitle")}</Text>
              <Text style={s.staleBody}>{tc("binding.staleBody")}</Text>
            </View>
            <Pressable onPress={onRefresh} accessibilityRole="button" accessibilityLabel={tc("binding.staleRefresh")} style={s.staleReturnBtn}>
              <Text style={s.staleReturnText}>{tc("binding.staleRefresh")}{" "}<DirArrow dir="forward" /></Text>
            </Pressable>
          </View>
        </>
      ) : null}
      {binding.kind === "unreadable" ? (
        <View style={s.unreadableNotice} accessibilityRole="text" testID={`consent-unreadable-${binding.reference}`}>
          <Text style={s.unreadableTitle}>{tc("binding.unreadableTitle")}</Text>
          {/* D01 fix round 3 (verify-2 F3): on a PENDING row the body follows
              the server's own classification. A plan / version the server
              could not resolve (`reference: "invalid"`) is refused for BOTH
              outcomes (409 `CONSENT_REFERENCE_INVALID`) until the team
              corrects it, so the notice says so instead of promising a
              decision; only a row that binds nothing (`"none"`) is decidable
              on its verbatim text. Fix round 4 (verify-3 F2): a row ALREADY
              decided gets the state-neutral body — its decision stands as
              recorded, and a written revoke is never blocked by the binding. */}
          <Text style={s.mutedNote} testID={`consent-unreadable-${awaitingDecision ? "pending" : "decided"}`}>
            {!awaitingDecision
              ? tc("binding.unreadableDecidedBody")
              : binding.reference === "invalid"
                ? tc("binding.unreadableCorrectionBody")
                : tc("binding.unreadableBody")}
          </Text>
        </View>
      ) : null}

      {/* D01 §3 / A08 — for an amendment consent the EXACT change comes ABOVE
          the verbatim text, from the row's own `boundChange`: the title and
          each patch's own from → to under its canonical field label (the same
          rows the web card prints, via the shared `patchChangeRows`). The prior
          value is struck through AND the arrow is literal text, so the meaning
          never rests on colour alone; the accessibility label reads the same
          "{from} → {to}" sentence. A linked row whose change the server did not
          serialize states that plainly (`unreadable` already carries its own
          notice above) — the consent text below is what governs either way. */}
      {consent.linkedRecommendationId ? (
        boundChange ? (
          <View style={s.changeBlock} testID="consent-bound-change">
            <View style={s.changeHeaderRow}>
              <Text style={s.changeEyebrow}>{tc("change.proposedChange")}</Text>
              {boundChange.origin === "iep_agent" || boundChange.origin === "brain_engine" ? (
                <Text style={s.aiOriginPill} testID="consent-change-ai-origin" accessibilityRole="text">
                  {tf("aiProposalLabel")}
                </Text>
              ) : null}
            </View>
            <Text style={s.changeTitle}>{boundChange.title}</Text>
            {boundChange.patches.length > 0 ? (
              boundChange.patches.flatMap((patch, i) =>
                patchChangeRows(patch).map((row, j) =>
                  row.from === null ? (
                    <Text key={`${i}-${j}`} style={s.changeRow}>
                      <Text style={s.changeLabel}>{row.label}: </Text>
                      {tc("change.changeNew", { to: row.to })}
                    </Text>
                  ) : (
                    <Text
                      key={`${i}-${j}`}
                      style={s.changeRow}
                      accessibilityLabel={`${row.label}: ${tc("change.changeValue", { from: row.from, to: row.to })}`}
                      testID="consent-change-row"
                    >
                      <Text style={s.changeLabel}>{row.label}: </Text>
                      <Text style={s.changeFrom} testID="consent-change-from">{row.from}</Text>
                      <Text>{" "}<DirArrow dir="forward" />{" "}</Text>
                      <Text style={s.changeTo}>{row.to}</Text>
                    </Text>
                  ),
                ),
              )
            ) : (
              <Text style={s.mutedNote}>{tc("change.changeNone")}</Text>
            )}
            <Text style={s.changeSubhead}>{tc("change.rationale")}</Text>
            <Text style={s.body}>{boundChange.rationale}</Text>
            <Text style={s.changeSubhead}>{tc("change.impact")}</Text>
            <Text style={s.body}>{boundChange.impact}</Text>
            <Text style={s.changeSubhead}>{tc("change.evidence")}</Text>
            <Text style={s.body}>
              {boundChange.evidenceCount > 0 ? tc("change.evidenceCount", { count: boundChange.evidenceCount }) : tc("change.evidenceNone")}
            </Text>
            <Text style={s.changeFooter}>{tc("change.fromRecord")}</Text>
          </View>
        ) : binding.kind !== "unreadable" ? (
          <View style={s.unreadableNotice} accessibilityRole="text" testID="consent-change-not-readable">
            <Text style={s.mutedNote}>{tc("change.notReadable")}</Text>
            <Text style={s.mutedNote}>{tc("change.askTeam")}</Text>
          </View>
        ) : null
      ) : null}

      <Text style={s.mutedNote} testID="consent-text">{consent.consentText}</Text>

      {refusal ? (
        // `accessible` makes the panel an accessibility ELEMENT, so the
        // `alert` role is actually exposed (VoiceOver / TalkBack, RNTL
        // getByRole); the assertive live region re-announces on Android, and
        // `useAnnounceOnce` above carries it on iOS, which has no live regions.
        <View style={s.refusalPanel} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <Text style={s.refusalPanelText}>{refusal.message}</Text>
          <Text style={s.refusalPanelCode}>{refusal.code}</Text>
          {isPermissionDenied(refusal) ? <Text style={s.refusalPanelHint}>{tc("decisionDeniedHint")}</Text> : null}
        </View>
      ) : null}

      {consent.state === "pending" ? (
        <View style={s.decisionRow} accessibilityRole="none">
          <Pressable
            onPress={() => decide("granted")}
            testID={`parent-iep-grant-consent-${consent.id}`}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t("grantConsentA11y", { kind: kindLabel })}
            style={[s.decisionBtn, { borderColor: C.teal }, busy && s.decisionBtnDisabled]}
          >
            <Text style={[s.decisionBtnText, { color: C.teal }]}>{t("grantConsent")}</Text>
          </Pressable>
          <Pressable
            onPress={() => decide("declined")}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t("declineA11y", { kind: kindLabel })}
            style={[s.decisionBtn, { borderColor: C.muted }, busy && s.decisionBtnDisabled]}
          >
            <Text style={[s.decisionBtnText, { color: C.ink2 }]}>{t("decline")}</Text>
          </Pressable>
        </View>
      ) : null}

      {consent.state === "granted" ? (
        !revoking ? (
          <Pressable onPress={() => setRevoking(true)} accessibilityRole="button" accessibilityLabel={t("revokeA11y", { kind: kindLabel })} style={{ marginTop: 10 }}>
            <Text style={s.linkText}>{t("revokeThisConsent")}</Text>
          </Pressable>
        ) : (
          <View style={{ marginTop: 10 }}>
            <Text style={s.smallLabel}>{t("revokeReasonLabel")}</Text>
            <TextInput
              value={revokeReason}
              onChangeText={setRevokeReason}
              multiline
              editable={!busy}
              accessibilityLabel={t("revokeReasonA11y")}
              style={s.input}
            />
            <View style={s.decisionRow}>
              <Pressable
                onPress={confirmRevoke}
                disabled={busy || !revokeReason.trim()}
                accessibilityRole="button"
                accessibilityLabel={t("confirmRevoke")}
                style={[s.decisionBtn, { borderColor: C.dangerInk }, (busy || !revokeReason.trim()) && s.decisionBtnDisabled]}
              >
                <Text style={[s.decisionBtnText, { color: C.dangerInk }]}>{t("confirmRevoke")}</Text>
              </Pressable>
              <Pressable onPress={() => { setRevoking(false); setRevokeReason(""); }} accessibilityRole="button" accessibilityLabel={t("cancel")} style={[s.decisionBtn, { borderColor: C.border }]}>
                <Text style={[s.decisionBtnText, { color: C.muted }]}>{t("cancel")}</Text>
              </Pressable>
            </View>
          </View>
        )
      ) : null}
    </View>
  );
}

/* -------------------------------- ask agent -------------------------------- */

type PendingPhase = "preparing" | "retrieving_evidence" | null;

function AskAgentCard({ learnerId, baseVersionId, offline }: { learnerId: string; baseVersionId: string | null; offline: boolean }) {
  // Reuses the app's existing generic-error copy (translated in all 10
  // locales already) as the fallback when the server error carries no
  // message — the canonical agent chrome itself is new, English-only
  // vocabulary (see lib/iepCanonicalTokens.ts header comment), but a raw
  // network failure should still speak the user's language.
  const tc = useTranslations("mobile");
  const errorText = useErrorText();
  const t = useTranslations("iep.parentReviewCanonical");
  const [open, setOpen] = React.useState(false);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [pendingPhase, setPendingPhase] = React.useState<PendingPhase>(null);
  const [response, setResponse] = React.useState<AgentTurnResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const liveText = pendingPhase
    ? pendingPhase === "preparing" ? t("announcePreparing") : t("announceRetrieving")
    : response
      ? t("announceResponseReady", { state: AGENT_STATE_META[response.state]?.label ?? response.state })
      : null;
  useAnnounceOnce(liveText);

  const ensureSession = async (): Promise<string | null> => {
    if (sessionId) return sessionId;
    const created = await createAgentSession(learnerId, { mode: "parent_explanation" });
    if (created.status !== "success" || !created.data) {
      setError(errorText(created.error, tc("errors.generic")));
      return null;
    }
    setSessionId(created.data.id);
    return created.data.id;
  };

  const send = async () => {
    const input = text.trim();
    if (!input || pendingPhase) return;
    if (!baseVersionId) {
      setError(t("needsActiveVersion"));
      return;
    }
    setError(null);
    setText("");
    setPendingPhase("preparing");
    const sid = await ensureSession();
    if (!sid) { setPendingPhase(null); return; }
    setPendingPhase("retrieving_evidence");
    const result = await createAgentTurn(sid, {
      input,
      requestKey: requestKey(),
      baseVersionId,
      mode: "parent_explanation",
    });
    setPendingPhase(null);
    if (result.status === "success" && result.data) setResponse(result.data);
    else setError(errorText(result.error, tc("errors.generic")));
  };

  if (offline) {
    return (
      <View style={s.agentOfflineCard}>
        <Text style={s.cardHead}>{t("askAboutPlan")}</Text>
        <Text style={s.mutedNote}>{t("askOffline")}</Text>
      </View>
    );
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t("askAboutPlan")} style={s.askOpenBtn}>
        <Text style={s.askOpenBtnText}>{t("askAboutPlan")}</Text>
      </Pressable>
    );
  }

  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.cardHead}>{t("askAboutPlan")}</Text>
      <Text style={s.mutedNote}>{t("askIntro")}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        editable={!pendingPhase}
        accessibilityLabel={t("yourQuestion")}
        placeholder={t("questionPlaceholder")}
        placeholderTextColor={C.muted}
        style={[s.input, { marginTop: 8 }]}
      />
      {error ? <Text style={s.errorText} accessibilityLiveRegion="polite">{error}</Text> : null}
      <Pressable
        onPress={send}
        disabled={!text.trim() || !!pendingPhase}
        accessibilityRole="button"
        accessibilityLabel={t("send")}
        style={[s.askSendBtn, (!text.trim() || !!pendingPhase) && s.decisionBtnDisabled]}
      >
        <Text style={s.askSendBtnText}>{pendingPhase ? t("sendBusy") : t("send")}</Text>
      </Pressable>

      {pendingPhase || response ? (
        <View style={{ marginTop: 14 }}>
          <View style={s.responseHeader}>
            <Text style={s.responseHeaderText}>{t("audienceLabel")} <Text style={s.responseHeaderVal}>{t("audienceParentGuardian")}</Text></Text>
            <Text style={s.responseHeaderText}>{t("baseVersionLabel")} <Text style={s.responseHeaderVal}>{baseVersionId ? t("baseVersionCurrent") : t("baseVersionUnavailable")}</Text></Text>
            <Text style={s.responseHeaderText}>{t("dataAsOfLabel")} <Text style={s.responseHeaderVal}>{response?.envelope.dataFreshAsOf ?? t("dataAsOfUnavailable")}</Text></Text>
            <Pill
              label={response && !response.deterministicFallback ? t("agentAvailable") : t("agentUnavailable")}
              color={response && !response.deterministicFallback ? C.successInkDeep : C.ink2}
              bg={response && !response.deterministicFallback ? C.successWash : C.border}
            />
          </View>

          {pendingPhase ? (
            <View style={s.pendingCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Loading />
              <Text style={s.mutedNote}>{pendingPhase === "preparing" ? t("preparingRequest") : t("retrievingEvidence")}</Text>
            </View>
          ) : null}

          {!pendingPhase && response ? <ResolvedAgentResponse response={response} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

function ResolvedAgentResponse({ response }: { response: AgentTurnResponse }) {
  const t = useTranslations("iep.parentReviewCanonical");
  const stateMeta = AGENT_STATE_META[response.state] ?? AGENT_STATE_META.done;
  return (
    <View style={{ gap: 10 }}>
      <Pill label={visualText(stateMeta)} color={stateMeta.text} bg={stateMeta.bg} />

      {response.deterministicFallback ? (
        <View style={s.deterministicBanner}>
          <Text style={s.deterministicBannerText}>{t("templateNote")}</Text>
        </View>
      ) : null}

      {response.refusal ? (
        <View style={s.refusalCard} accessibilityRole="alert">
          <Text style={s.refusalTitle}>{t("refusalTitle", { code: response.refusal.code })}</Text>
          <Text style={s.refusalBody}>{response.refusal.message}</Text>
          <Text style={s.refusalMeta}>{t("decidedByLabel")} {response.refusal.decidingBody}</Text>
          <Text style={s.refusalMeta}>{t("legitimatePathLabel")} {response.refusal.legitimatePath}</Text>
        </View>
      ) : null}

      {response.answer.length > 0 ? (
        <Card>
          {response.answer.map((seg, i) => {
            const pv = provenanceVisual(seg.label, seg.cites.length, seg.material);
            return (
              <View key={i} style={i > 0 ? { marginTop: 12 } : undefined}>
                <Text style={s.answerText}>{seg.text}</Text>
                <View style={{ marginTop: 6 }}>
                  <Pill label={`${visualText(pv)}${seg.cites.length > 0 ? ` · ${seg.cites.length} cite${seg.cites.length === 1 ? "" : "s"}` : ""}`} color={pv.text} bg={pv.bg} />
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

      {response.sufficiency ? <Text style={s.mutedNote}>{response.sufficiency}</Text> : null}

      {response.missing.length > 0 ? (
        <View style={[s.notePanel, { borderColor: MISSING_META.text, backgroundColor: MISSING_META.bg }]} accessibilityRole="text">
          <Text style={[s.notePanelHead, { color: MISSING_META.text }]}>{t("missingEvidenceHeading")}</Text>
          {response.missing.map((m, i) => <Text key={i} style={[s.notePanelItem, { color: MISSING_META.text }]}>• {m}</Text>)}
        </View>
      ) : null}

      {response.conflicts.length > 0 ? (
        <View style={[s.notePanel, { borderColor: CONFLICTING_META.text, backgroundColor: CONFLICTING_META.bg }]} accessibilityRole="text">
          <Text style={[s.notePanelHead, { color: CONFLICTING_META.text }]}>{t("conflictingEvidenceHeading")}</Text>
          {response.conflicts.map((c, i) => <Text key={i} style={[s.notePanelItem, { color: CONFLICTING_META.text }]}>• {c}</Text>)}
        </View>
      ) : null}

      {response.proposal ? (
        <View style={s.proposalCard}>
          <Text style={s.proposalTitle}>{response.proposal.title}</Text>
          <Text style={s.proposalKv}>{t("currentLabel")} <Text style={s.proposalStrike}>{response.proposal.current}</Text></Text>
          <Text style={s.proposalKv}>{t("proposedLabel")} <Text style={s.proposalStrong}>{response.proposal.proposed}</Text></Text>
          <Text style={s.mutedNote}>{response.proposal.impact}</Text>
          <Text style={s.proposalFooter}>{t("nothingApplied")}</Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  headRow: { marginBottom: 12 },
  h1: { fontFamily: FONT.heading, fontSize: 20, color: C.ink },
  versionRow: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14, gap: 4 },
  versionRowText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink2, flexShrink: 1 },
  lapsedBanner: { borderWidth: 1, borderColor: C.warnInk, backgroundColor: C.warnWash, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14, gap: 6 },
  lapsedTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.warnInk, flexShrink: 1 },
  lapsedBody: { fontFamily: FONT.adultRegular, fontSize: 12.5, lineHeight: 18, color: C.ink2 },
  scheduledBanner: { borderWidth: 1, borderColor: C.infoInkSky, backgroundColor: C.infoWashSky, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14, gap: 4 },
  scheduledTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.infoInkSky, flexShrink: 1 },
  staleSnapshotBox: { marginTop: 6, borderWidth: 1, borderColor: C.warnBorder, backgroundColor: C.warnWashCream, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 8 },
  staleSnapshotText: { fontFamily: FONT.adult, fontSize: 12, lineHeight: 17, color: C.warnInkDeep },
  cardHead: { fontFamily: FONT.heading, fontSize: 15, color: C.ink, marginBottom: 8 },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 21, color: C.ink2, marginTop: 2 },
  bodyStrong: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  mutedNote: { fontFamily: FONT.adultRegular, fontSize: 12.5, color: C.muted, lineHeight: 18 },
  item: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  lessonPracticeCard: { marginTop: 10 },
  itemEyebrow: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  itemTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, marginTop: 2 },
  rowBetween: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  noticeItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.divider, gap: 4 },
  noticeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  noticeFailedNote: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 17, color: C.ink2 },
  consentCard: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12, marginTop: 12 },
  decisionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  decisionBtn: { flexGrow: 1, minHeight: 44, borderWidth: 2, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, backgroundColor: C.card },
  decisionBtnDisabled: { opacity: 0.6 },
  decisionBtnText: { fontFamily: FONT.adultBold, fontSize: 13.5 },
  linkText: { color: C.primary, fontFamily: FONT.adultBold, fontSize: 12.5 },
  smallLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2, marginBottom: 4 },
  input: { minHeight: 64, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, color: C.ink, fontFamily: FONT.adultRegular, fontSize: 14, textAlignVertical: "top" },
  errorText: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 12.5, marginTop: 6 },
  agentOfflineCard: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.lg, padding: 14, marginBottom: 14 },
  askOpenBtn: { alignSelf: "flex-start", backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 16, minHeight: 44, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  askOpenBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 13.5 },
  askSendBtn: { alignSelf: "flex-start", backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, minHeight: 40, alignItems: "center", justifyContent: "center", marginTop: 10 },
  askSendBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 13 },
  responseHeader: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, padding: 10, gap: 4 },
  responseHeaderText: { fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  responseHeaderVal: { fontFamily: FONT.adultBold, color: C.ink2 },
  pendingCard: { marginTop: 10, alignItems: "center", gap: 6 },
  deterministicBanner: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10 },
  deterministicBannerText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink2 },
  refusalCard: { borderWidth: 1, borderColor: C.dangerInkDeep, backgroundColor: C.dangerWashWarm, borderRadius: RADIUS.md, padding: 12 },
  refusalTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.dangerInkDeep },
  refusalBody: { fontFamily: FONT.adult, fontSize: 13, color: C.dangerInkDeep, marginTop: 6 },
  refusalMeta: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.dangerInkDeep, marginTop: 4 },
  answerText: { fontFamily: FONT.adultRegular, fontSize: 13.5, lineHeight: 20, color: C.ink },
  notePanel: { borderWidth: 1, borderRadius: RADIUS.md, padding: 10 },
  notePanelHead: { fontFamily: FONT.adultBold, fontSize: 12.5, marginBottom: 4 },
  notePanelItem: { fontFamily: FONT.adult, fontSize: 12.5, lineHeight: 18 },
  proposalCard: { borderWidth: 1.5, borderStyle: "dashed", borderColor: C.primaryBorderLight, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 12, gap: 4 },
  proposalTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.primary },
  proposalKv: { fontFamily: FONT.adult, fontSize: 12.5, color: C.ink2 },
  proposalStrike: { textDecorationLine: "line-through", fontFamily: FONT.adultBold, color: C.ink },
  proposalStrong: { fontFamily: FONT.adultBold, color: C.ink },
  proposalFooter: { fontFamily: FONT.adultBold, fontSize: 11.5, color: C.primary, marginTop: 4 },
  // D01 §3 — consent binding states (C07 `binding`).
  bindingRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 6, marginBottom: 6 },
  bindingSuperseded: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, textDecorationLine: "line-through" },
  staleNotice: { borderWidth: 1, borderColor: C.warnWashAmber, backgroundColor: C.warnWashCream, borderRadius: RADIUS.md, padding: 12, marginBottom: 8 },
  staleTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.warnInkDeep },
  staleBody: { fontFamily: FONT.adultRegular, fontSize: 12.5, lineHeight: 18, color: C.warnInkDeepest, marginTop: 4 },
  staleReturnBtn: { alignSelf: "flex-start", minHeight: 44, borderWidth: 1, borderColor: C.warnWashAmber, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", marginTop: 8 },
  staleReturnText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.warnInkDeep },
  unreadableNotice: { borderWidth: 1, borderColor: C.border, backgroundColor: C.border, borderRadius: RADIUS.md, padding: 12, marginBottom: 8, gap: 4 },
  unreadableTitle: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
  // D01 §3 / A08 — the exact change (from → to) above the verbatim consent text.
  changeBlock: { borderWidth: 1, borderColor: C.primaryBorderLight, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 12, marginBottom: 8, gap: 2 },
  changeHeaderRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  changeEyebrow: { fontFamily: FONT.adultBold, fontSize: 10.5, color: C.primaryDark, textTransform: "uppercase", letterSpacing: 0.4 },
  aiOriginPill: { fontFamily: FONT.adultBold, fontSize: 11, color: C.warnInkDeep, backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  changeTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.ink, marginBottom: 4 },
  changeRow: { fontFamily: FONT.adult, fontSize: 12.5, lineHeight: 18, color: C.ink2 },
  changeLabel: { fontFamily: FONT.adultBold },
  changeFrom: { textDecorationLine: "line-through", fontFamily: FONT.adultRegular, color: C.muted },
  changeTo: { fontFamily: FONT.adultBold, color: C.ink },
  changeSubhead: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4, marginTop: 8 },
  changeFooter: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, marginTop: 8, lineHeight: 17 },
  refusalPanel: { borderWidth: 1, borderColor: C.dangerInkDeep, backgroundColor: C.dangerWashWarm, borderRadius: RADIUS.md, padding: 12, marginTop: 10 },
  refusalPanelText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.dangerInkDeep },
  refusalPanelCode: { fontSize: 11, color: C.dangerInkDeepest, marginTop: 2, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  refusalPanelHint: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 17, color: C.dangerInkDeepest, marginTop: 4 },
});
