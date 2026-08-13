import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet, AccessibilityInfo } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Card, Pill } from "@mobile/components/ui";
import { EmptyState, OfflineBanner, StaleChip, Loading, ErrorState } from "@mobile/components/StateKit";
import { useData, present } from "@mobile/useData";
import {
  listConsents,
  decideConsent,
  revokeConsent,
  createAgentSession,
  createAgentTurn,
  type CanonicalFamilyOverview,
  type ConsentWire,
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
export function ParentIepReviewCanonical({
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
  reload: () => void;
}) {
  const staleMinutes = offline && dataAsOfMs ? Math.max(0, Math.round((Date.now() - dataAsOfMs) / 60000)) : null;

  return (
    <View>
      <View style={s.headRow}>
        <Text style={s.h1}>Your child&apos;s IEP</Text>
      </View>

      {offline ? (
        <View style={{ gap: 8, marginBottom: 14 }}>
          <OfflineBanner />
          {staleMinutes != null ? <StaleChip minutes={staleMinutes} onRefresh={reload} /> : null}
        </View>
      ) : null}

      {overview.version ? (
        <View style={s.versionRow} accessibilityRole="text">
          <Text style={s.versionRowText}>
            Version {overview.version.versionNumber}
            {overview.version.effectiveStart ? ` — in effect since ${overview.version.effectiveStart}` : ""}
          </Text>
        </View>
      ) : (
        <EmptyState title="No active plan yet" body="Your child's IEP will appear here once the team activates a version." />
      )}

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>What this plan works on</Text>
        {overview.goals.length > 0 ? (
          overview.goals.map((g) => (
            <View key={g.id} style={s.item}>
              <Text style={s.itemEyebrow}>{g.domain}</Text>
              <Text style={s.itemTitle}>{g.statement}</Text>
              <Text style={s.body}>{g.progress}</Text>
            </View>
          ))
        ) : (
          <Text style={s.mutedNote}>Goals will appear here in plain language once the team records them.</Text>
        )}
      </Card>

      <ConsentCenter learnerId={learnerId} offline={offline} />

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>Notices</Text>
        {overview.notices.length > 0 ? (
          overview.notices.map((n) => {
            const meta = DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft;
            return (
              <View key={n.id} style={s.noticeRow}>
                <Text style={s.bodyStrong} numberOfLines={2}>{n.noticeType.replace(/_/g, " ")}</Text>
                <Pill label={visualText(meta)} color={meta.text} bg={meta.bg} />
              </View>
            );
          })
        ) : (
          <Text style={s.mutedNote}>Notices sent to you will be listed here with their delivery status.</Text>
        )}
      </Card>

      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>Meetings</Text>
        {overview.meetings.length > 0 ? (
          overview.meetings.map((m) => (
            <Text key={m.id} style={s.body}>
              {m.meetingType.replace(/_/g, " ")} — {m.status}
              {m.agreedTime ? ` — ${m.agreedTime}` : ""}
            </Text>
          ))
        ) : (
          <Text style={s.mutedNote}>Upcoming and past meetings will be listed here.</Text>
        )}
      </Card>

      <AskAgentCard learnerId={learnerId} baseVersionId={overview.version?.id ?? null} offline={offline} />
    </View>
  );
}

/* ------------------------------ consent center ----------------------------- */

function ConsentCenter({ learnerId, offline }: { learnerId: string; offline: boolean }) {
  const r = useData<ConsentWire[]>(
    () => (offline ? present<ConsentWire[]>([]) : listConsents(learnerId)),
    [learnerId, offline],
    [],
  );
  const [consents, setConsents] = React.useState<ConsentWire[] | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setConsents(r.data ?? []);
  }, [r.status, r.data]);

  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.cardHead}>Consent center</Text>
      {offline ? (
        <Text style={s.mutedNote}>
          Consent decisions require a connection to the server — this is never decided from a cached page. Reconnect to review and decide.
        </Text>
      ) : (
        <>
          {r.status === "loading" ? <Loading /> : null}
          {r.status === "error" ? <ErrorState onRetry={r.reload} /> : null}
          {consents && consents.length === 0 ? (
            <Text style={s.mutedNote}>Any consent request from the team will appear here for your decision.</Text>
          ) : null}
          {(consents ?? []).map((c) => (
            <ConsentRow
              key={c.id}
              consent={c}
              onDecided={(next) => setConsents((prev) => (prev ? prev.map((x) => (x.id === c.id ? next : x)) : prev))}
            />
          ))}
        </>
      )}
    </Card>
  );
}

function ConsentRow({ consent, onDecided }: { consent: ConsentWire; onDecided: (next: ConsentWire) => void }) {
  const [busy, setBusy] = React.useState(false);
  const [revoking, setRevoking] = React.useState(false);
  const [revokeReason, setRevokeReason] = React.useState("");
  const meta = CONSENT_STATE_META[consent.state] ?? CONSENT_STATE_META.pending;
  const kindLabel = CONSENT_KIND_LABEL[consent.kind] ?? consent.kind.replace(/_/g, " ");

  // NEVER optimistic: the pill and every downstream affordance only change
  // once the server's success envelope comes back — a decision recorded
  // locally-only, ahead of the server, is exactly the dishonest state this
  // screen must never show for a legal consent record.
  const decide = async (decision: "granted" | "declined") => {
    if (busy) return;
    setBusy(true);
    const res = await decideConsent(consent.id, decision);
    setBusy(false);
    if (res.status === "success" && res.data) onDecided(res.data);
  };
  const confirmRevoke = async () => {
    if (busy || !revokeReason.trim()) return;
    setBusy(true);
    const res = await revokeConsent(consent.id, revokeReason.trim());
    setBusy(false);
    if (res.status === "success" && res.data) {
      onDecided(res.data);
      setRevoking(false);
      setRevokeReason("");
    }
  };

  return (
    <View style={s.consentCard}>
      <View style={s.rowBetween}>
        <Text style={s.bodyStrong}>{kindLabel}</Text>
        <Pill label={visualText(meta)} color={meta.text} bg={meta.bg} />
      </View>
      <Text style={s.mutedNote}>{consent.consentText}</Text>

      {consent.state === "pending" ? (
        <View style={s.decisionRow} accessibilityRole="none">
          <Pressable
            onPress={() => decide("granted")}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Grant consent: ${kindLabel}`}
            style={[s.decisionBtn, { borderColor: C.teal }, busy && s.decisionBtnDisabled]}
          >
            <Text style={[s.decisionBtnText, { color: C.teal }]}>Grant consent</Text>
          </Pressable>
          <Pressable
            onPress={() => decide("declined")}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Decline: ${kindLabel}`}
            style={[s.decisionBtn, { borderColor: C.slateMuted }, busy && s.decisionBtnDisabled]}
          >
            <Text style={[s.decisionBtnText, { color: C.slateInk2 }]}>Decline</Text>
          </Pressable>
        </View>
      ) : null}

      {consent.state === "granted" ? (
        !revoking ? (
          <Pressable onPress={() => setRevoking(true)} accessibilityRole="button" accessibilityLabel={`Revoke consent: ${kindLabel}`} style={{ marginTop: 10 }}>
            <Text style={s.linkText}>Revoke this consent</Text>
          </Pressable>
        ) : (
          <View style={{ marginTop: 10 }}>
            <Text style={s.smallLabel}>Reason for revoking (required)</Text>
            <TextInput
              value={revokeReason}
              onChangeText={setRevokeReason}
              multiline
              editable={!busy}
              accessibilityLabel="Reason for revoking"
              style={s.input}
            />
            <View style={s.decisionRow}>
              <Pressable
                onPress={confirmRevoke}
                disabled={busy || !revokeReason.trim()}
                accessibilityRole="button"
                accessibilityLabel="Confirm revoke"
                style={[s.decisionBtn, { borderColor: C.dangerInk }, (busy || !revokeReason.trim()) && s.decisionBtnDisabled]}
              >
                <Text style={[s.decisionBtnText, { color: C.dangerInk }]}>Confirm revoke</Text>
              </Pressable>
              <Pressable onPress={() => { setRevoking(false); setRevokeReason(""); }} accessibilityRole="button" accessibilityLabel="Cancel" style={[s.decisionBtn, { borderColor: C.border }]}>
                <Text style={[s.decisionBtnText, { color: C.muted }]}>Cancel</Text>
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
  const [open, setOpen] = React.useState(false);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [pendingPhase, setPendingPhase] = React.useState<PendingPhase>(null);
  const [response, setResponse] = React.useState<AgentTurnResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const liveText = pendingPhase
    ? pendingPhase === "preparing" ? "Preparing your request." : "Retrieving evidence."
    : response
      ? `Response ready: ${AGENT_STATE_META[response.state]?.label ?? response.state}.`
      : null;
  useAnnounceOnce(liveText);

  const ensureSession = async (): Promise<string | null> => {
    if (sessionId) return sessionId;
    const created = await createAgentSession(learnerId, { mode: "parent_explanation" });
    if (created.status !== "success" || !created.data) {
      setError(created.error?.message ?? tc("errors.generic"));
      return null;
    }
    setSessionId(created.data.id);
    return created.data.id;
  };

  const send = async () => {
    const input = text.trim();
    if (!input || pendingPhase) return;
    if (!baseVersionId) {
      setError("The agent needs an active plan version to answer from, and this plan doesn't have one yet.");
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
    else setError(result.error?.message ?? tc("errors.generic"));
  };

  if (offline) {
    return (
      <View style={s.agentOfflineCard}>
        <Text style={s.cardHead}>Ask about this plan</Text>
        <Text style={s.mutedNote}>
          Asking the agent needs a live connection — offline, this screen only shows the plan as it was last read. Reconnect to ask a question.
        </Text>
      </View>
    );
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Ask about this plan" style={s.askOpenBtn}>
        <Text style={s.askOpenBtnText}>Ask about this plan</Text>
      </Pressable>
    );
  }

  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.cardHead}>Ask about this plan</Text>
      <Text style={s.mutedNote}>
        The agent explains what&apos;s in the plan in plain language. It never decides anything on its own — the IEP team decides, and it will never pressure you toward a consent decision.
      </Text>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        editable={!pendingPhase}
        accessibilityLabel="Your question"
        placeholder="e.g. What does supported mean for the reading goal?"
        placeholderTextColor={C.muted}
        style={[s.input, { marginTop: 8 }]}
      />
      {error ? <Text style={s.errorText} accessibilityLiveRegion="polite">{error}</Text> : null}
      <Pressable
        onPress={send}
        disabled={!text.trim() || !!pendingPhase}
        accessibilityRole="button"
        accessibilityLabel="Send"
        style={[s.askSendBtn, (!text.trim() || !!pendingPhase) && s.decisionBtnDisabled]}
      >
        <Text style={s.askSendBtnText}>{pendingPhase ? "…" : "Send"}</Text>
      </Pressable>

      {pendingPhase || response ? (
        <View style={{ marginTop: 14 }}>
          <View style={s.responseHeader}>
            <Text style={s.responseHeaderText}>Audience: <Text style={s.responseHeaderVal}>Parent / guardian</Text></Text>
            <Text style={s.responseHeaderText}>Base version: <Text style={s.responseHeaderVal}>{baseVersionId ? "current active version" : "unavailable"}</Text></Text>
            <Text style={s.responseHeaderText}>Data as of: <Text style={s.responseHeaderVal}>{response?.envelope.dataFreshAsOf ?? "unavailable"}</Text></Text>
            <Pill
              label={response && !response.deterministicFallback ? "● Agent available" : "▤ Agent unavailable — deterministic mode"}
              color={response && !response.deterministicFallback ? "#047857" : "#475569"}
              bg={response && !response.deterministicFallback ? "#ECFDF5" : "#F1F5F9"}
            />
          </View>

          {pendingPhase ? (
            <View style={s.pendingCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Loading />
              <Text style={s.mutedNote}>{pendingPhase === "preparing" ? "Preparing your request…" : "Retrieving evidence…"}</Text>
            </View>
          ) : null}

          {!pendingPhase && response ? <ResolvedAgentResponse response={response} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

function ResolvedAgentResponse({ response }: { response: AgentTurnResponse }) {
  const stateMeta = AGENT_STATE_META[response.state] ?? AGENT_STATE_META.done;
  return (
    <View style={{ gap: 10 }}>
      <Pill label={visualText(stateMeta)} color={stateMeta.text} bg={stateMeta.bg} />

      {response.deterministicFallback ? (
        <View style={s.deterministicBanner}>
          <Text style={s.deterministicBannerText}>▤ Template from structured data — no AI generation for this response.</Text>
        </View>
      ) : null}

      {response.refusal ? (
        <View style={s.refusalCard} accessibilityRole="alert">
          <Text style={s.refusalTitle}>⛔ Policy refusal — {response.refusal.code}</Text>
          <Text style={s.refusalBody}>{response.refusal.message}</Text>
          <Text style={s.refusalMeta}>Decided by: {response.refusal.decidingBody}</Text>
          <Text style={s.refusalMeta}>Legitimate path: {response.refusal.legitimatePath}</Text>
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
          <Text style={[s.notePanelHead, { color: MISSING_META.text }]}>◌ Missing evidence</Text>
          {response.missing.map((m, i) => <Text key={i} style={[s.notePanelItem, { color: MISSING_META.text }]}>• {m}</Text>)}
        </View>
      ) : null}

      {response.conflicts.length > 0 ? (
        <View style={[s.notePanel, { borderColor: CONFLICTING_META.text, backgroundColor: CONFLICTING_META.bg }]} accessibilityRole="text">
          <Text style={[s.notePanelHead, { color: CONFLICTING_META.text }]}>⚡ Conflicting evidence — the team resolves this, never averaged automatically</Text>
          {response.conflicts.map((c, i) => <Text key={i} style={[s.notePanelItem, { color: CONFLICTING_META.text }]}>• {c}</Text>)}
        </View>
      ) : null}

      {response.proposal ? (
        <View style={s.proposalCard}>
          <Text style={s.proposalTitle}>{response.proposal.title}</Text>
          <Text style={s.proposalKv}>Current: <Text style={s.proposalStrike}>{response.proposal.current}</Text></Text>
          <Text style={s.proposalKv}>Proposed: <Text style={s.proposalStrong}>{response.proposal.proposed}</Text></Text>
          <Text style={s.mutedNote}>{response.proposal.impact}</Text>
          <Text style={s.proposalFooter}>Nothing is applied — this is a proposal for the team to decide.</Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  headRow: { marginBottom: 12 },
  h1: { fontFamily: FONT.heading, fontSize: 20, fontWeight: "700", color: C.slateInk },
  versionRow: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  versionRowText: { fontSize: 13, fontWeight: "700", color: C.slateInk2 },
  cardHead: { fontFamily: FONT.heading, fontSize: 15, fontWeight: "700", color: C.slateInk, marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 21, color: C.slateInk2, marginTop: 2 },
  bodyStrong: { fontSize: 14, fontWeight: "800", color: C.slateInk, flexShrink: 1 },
  mutedNote: { fontSize: 12.5, color: C.slateMuted, lineHeight: 18 },
  item: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  itemEyebrow: { fontSize: 10.5, fontWeight: "800", color: C.slateMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  itemTitle: { fontSize: 14, fontWeight: "800", color: C.slateInk, marginTop: 2 },
  rowBetween: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  noticeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.divider },
  consentCard: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12, marginTop: 12 },
  decisionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  decisionBtn: { flexGrow: 1, minHeight: 44, borderWidth: 2, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, backgroundColor: "#fff" },
  decisionBtnDisabled: { opacity: 0.6 },
  decisionBtnText: { fontWeight: "800", fontSize: 13.5 },
  linkText: { color: C.primary, fontWeight: "800", fontSize: 12.5 },
  smallLabel: { fontSize: 12, fontWeight: "700", color: C.slateInk2, marginBottom: 4 },
  input: { minHeight: 64, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, color: C.slateInk, fontSize: 14, textAlignVertical: "top" },
  errorText: { color: C.dangerInk, fontWeight: "700", fontSize: 12.5, marginTop: 6 },
  agentOfflineCard: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.lg, padding: 14, marginBottom: 14 },
  askOpenBtn: { alignSelf: "flex-start", backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 16, minHeight: 44, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  askOpenBtnText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
  askSendBtn: { alignSelf: "flex-start", backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, minHeight: 40, alignItems: "center", justifyContent: "center", marginTop: 10 },
  askSendBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  responseHeader: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, padding: 10, gap: 4 },
  responseHeaderText: { fontSize: 11.5, fontWeight: "700", color: C.slateMuted },
  responseHeaderVal: { color: C.slateInk2, fontWeight: "800" },
  pendingCard: { marginTop: 10, alignItems: "center", gap: 6 },
  deterministicBanner: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10 },
  deterministicBannerText: { fontSize: 12.5, fontWeight: "800", color: C.slateInk2 },
  refusalCard: { borderWidth: 1, borderColor: "#B91C1C", backgroundColor: "#FEECEB", borderRadius: RADIUS.md, padding: 12 },
  refusalTitle: { fontSize: 13, fontWeight: "800", color: "#B91C1C" },
  refusalBody: { fontSize: 13, fontWeight: "600", color: "#B91C1C", marginTop: 6 },
  refusalMeta: { fontSize: 12.5, fontWeight: "700", color: "#B91C1C", marginTop: 4 },
  answerText: { fontSize: 13.5, lineHeight: 20, color: C.slateInk },
  notePanel: { borderWidth: 1, borderRadius: RADIUS.md, padding: 10 },
  notePanelHead: { fontSize: 12.5, fontWeight: "800", marginBottom: 4 },
  notePanelItem: { fontSize: 12.5, fontWeight: "600", lineHeight: 18 },
  proposalCard: { borderWidth: 1.5, borderStyle: "dashed", borderColor: "#DDD6FE", backgroundColor: "#F3EEFE", borderRadius: RADIUS.md, padding: 12, gap: 4 },
  proposalTitle: { fontSize: 13.5, fontWeight: "800", color: "#7C3AED" },
  proposalKv: { fontSize: 12.5, color: C.slateInk2, fontWeight: "600" },
  proposalStrike: { textDecorationLine: "line-through", fontWeight: "700", color: C.slateInk },
  proposalStrong: { fontWeight: "800", color: C.slateInk },
  proposalFooter: { fontSize: 11.5, fontWeight: "800", color: "#7C3AED", marginTop: 4 },
});
